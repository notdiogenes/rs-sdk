import { miningPickaxes } from '../sdk/mining-tools';
import { miningResources } from '../sdk/mining-resources';
import { airStaff, windStrikeDemand, lawLevel, airEssenceForTraining } from '../sdk/magic-training';
import { strikeRunes, runeEssence } from '../sdk/strike-runes';
import { cycleLabel } from './dashboard-progress';

const fmt = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
const joined = (...parts) => parts.filter(Boolean).join(' · ');
const active = r => ['Running','Paused','Blocked'].includes(r.state || r.status);
const last = (events,name) => events.findLast(e => e.data.name === name);
const time = e => e && { at:e.at, event:e.id, run:e.run };
const toolName = id => miningPickaxes.find(p => p.id === id)?.name;
const work = (key,title,image,status,detail,why,event) =>
    ({key,title,image,status,detail,why,...time(event)});

// The desk can be opened halfway through a batch. Prefer the actual order over
// a new estimate that might reflect XP from only part of that order.
function trainingRows(data, reading, events, stages, current) {
    const {plan,observed} = data, {bank,pack,gear,rules} = reading;
    const goal = plan.steps[plan.index].finish;
    const skills = ['Magic','Runecraft'].map(name => ({name,level:observed?.levels?.[name],
        baseLevel:observed?.levels?.[name],experience:observed?.experience?.[name]}));
    const stock = bank?.items && pack?.availability === 'live' && gear?.availability === 'live' &&
        pack.items && gear.items && skills.every(s => s.level && Number.isFinite(s.experience)) ?
        {bank:{isOpen:true,items:bank.items},inventory:pack.items,equipment:gear.items,
            skills,magicRules:rules,questJournal:observed.quests} : null;
    const strike = stages.find(s => s.key === 'strike') || stages.at(-1);
    const rc = stages.find(s => s.key === 'runecraft');
    const final = stages.at(-1);
    if (rc && !['Completed','No longer required'].includes(rc.state)) {
        const needed = stock && airEssenceForTraining(stock);
        rc.children.push(work('train-air','Craft air runes',556,'Planned',
            needed ? fmt(needed) + ' essence estimated at current XP' : 'Reach Runecraft ' + lawLevel,
            'Law runes require Runecraft 54. The trainer checks XP and stock again at the bank.'));
    }
    if (strike !== final && rules?.members) {
        const law = last(events,'camelot-demand');
        const cast = last(events,'magic-training-teleport');
        final.children.push(work('laws','Supply law runes',563,'Planned',
            Number.isFinite(law?.data.laws?.inputs) ? fmt(law.data.laws.inputs) + ' more at last check' : 'Use banked runes first',
            'Recheck the deficit before mining and crafting each batch.',law),
        work('cast-camelot','Cast Camelot Teleport','Magic',cast?.data.spell === 'camelot' && active(final) ? final.state : 'Planned',
            Number.isFinite(law?.data.casts) ? fmt(law.data.casts) + ' casts estimated' : 'Preferred from Magic 45',
            'Use the available teleport runes and verify Magic XP after casting.',law));
    }
    if (strike !== current || goal.type !== 'level' || plan.work?.inserted ||
        (rules?.members && skills[0].level >= 45)) return;
    const order = last(events,'wind-strike-demand');
    const d = order?.data || (stock && windStrikeDemand(stock,goal.level));
    if (!d) return;
    const selection = last(events,'strike-rune-source')?.data.plan;
    const stateFor = kind => selection?.kind === kind ? current.state : 'Planned';
    const rows = current.children;
    if (d.buy && !rows.some(r => r.image === airStaff))
        rows.push(work('staff','Buy a staff of air',airStaff,stateFor('buy-staff'),'1,500 gp',
            'Buying the staff scored ' + d.purchaseCost + ' against ' + d.craftCost + ' for crafting air runes.',order));
    if (d.staff && !d.worn) rows.push(work('equip','Equip the air staff',d.staff,stateFor('equip-staff'),
        'Supply air for Wind Strike','An equipped staff replaces air runes for casting.',order));
    if (d.target && !rows.some(r => r.key === 'mine-order') && stock) {
        const banked = bank.items.find(i => i.id === runeEssence)?.count || 0;
        if (banked < d.target && !['craft','ready','drops'].includes(selection?.kind))
            rows.push(work('mine-estimate','Mine and bank rune essence',runeEssence,stateFor('mine'),
                fmt(banked) + ' / ' + fmt(d.target) + ' banked','Combined air and mind supply order.',order));
    }
    const batch = last(events,'runecraft-batch-confirmed');
    for (const [kind,amount] of [['air',d.airInputs],['mind',d.mind?.inputs]]) {
        if (!amount) continue;
        const rune = strikeRunes[kind];
        const missing = stock && ![...bank.items,...pack.items].some(i => i.id === rune.talisman && i.count);
        const drops = selection?.target === kind+'-talisman';
        if (missing || drops) rows.push(work('talisman-'+kind,'Get a '+kind+' talisman',rune.talisman,
            drops ? stateFor('drops') : 'Planned',kind === 'mind' ? 'Wizard drops can reduce the rune deficit' : 'Obtain from goblins',
            'Needed to enter the altar if the rune shortfall still requires crafting.',order));
        const trips = Math.ceil(amount / d[kind]?.load);
        const crafting = selection?.rune === kind && selection?.kind === 'craft';
        const confirmed = batch?.id > order?.id && batch.data.rune?.toLowerCase() === kind;
        const bootstrap = kind === 'air' && d.bootstrap && amount === d.bootstrap;
        rows.push(work('craft-'+kind,'Craft '+kind+' runes',rune.rune,crafting && !confirmed ? current.state : 'Planned',
            bootstrap ? fmt(amount)+' essence to reach Runecraft 2' :
                fmt(amount)+' essence · '+fmt(trips)+' estimated altar '+(trips === 1 ? 'trip' : 'trips'),
            bootstrap ? 'Mind runes require Runecraft 2 even with a staff equipped.' :
                'This forecast credits existing stock and the current rune yield. It can change at the next bank check.',order));
    }
    rows.push(work('strike-casts','Cast Wind Strike on chickens','Magic',stateFor('ready'),
        fmt(d.casts)+' casts estimated','The estimate excludes damage XP. Stocked teleports can replace casts as levels unlock.',order));
}

function purchases(events, parent, current, prior = false) {
    const demand = last(events,'wind-strike-demand')?.data;
    const upgrade = last(events,'mining-upgrade');
    const skip = last(events,'mining-upgrade-skipped');
    for (const event of events.filter(e => e.data.name === 'supply-shop-purchase' && e.data.acquired > 0)) {
        const {itemId,source,coinsSpent,message,acquired} = event.data;
        const tool = toolName(itemId), staff = itemId === airStaff;
        if (prior && !tool && !staff) continue;
        const target = (staff || tool && last(events,'wind-strike-demand') && !last(events,'camelot-demand')) && parent || current;
        const q = tool && (event.decision || upgrade?.id < event.id && upgrade.data.id === itemId && upgrade.data);
        const staffQuote = staff && event.decision;
        const explanation = q ? joined(Number.isFinite(q.remaining) && fmt(q.remaining)+' left in the order',
            Number.isFinite(q.future) && fmt(q.future)+' future units',
            Number.isFinite(q.travel) ? fmt(q.travel)+' route tiles including transitions' : 'Fixed trip estimate at purchase',
            Number.isFinite(q.saving) && fmt(q.saving)+' points saved over the owned tool') :
            staffQuote ? 'Supplies air for casting. Buying scored '+staffQuote.purchaseCost+' against '+staffQuote.craftCost+' for crafting.' :
            staff ? 'An equipped staff of air supplies air for casting.' :
            'The shop confirmed a purchase of '+fmt(acquired)+' for this run.';
        target.children.push({...work('purchase-'+event.id,tool ? 'Buy a '+tool.toLowerCase() :
            staff ? 'Buy a staff of air' : message || 'Buy supplies',itemId,'Complete',
            joined(source && source[0].toUpperCase()+source.slice(1),fmt(coinsSpent)+' gp',
                staff && !prior && demand?.worn && 'Equipped'),explanation,event),comparison:q?.options,selected:itemId,
                replay:event.id===31348238 && itemId===1273 && q?.remaining===131 && !q.options});
    }
    if (!prior && skip && (!upgrade || skip.id > upgrade.id)) {
        const q = skip.data;
        current.children.push({...work('kept','Keep '+(!q.reason && toolName(q.id)?.toLowerCase() || 'current pickaxe'),
            !q.reason && q.id || 'Mining','Complete',q.reason || 'No cheaper upgrade',
            q.reason || joined(fmt(q.remaining)+' left',fmt(q.future)+' future units',fmt(q.travel)+' route tiles including transitions'),skip),
            comparison:q.options,selected:q.id});
    }
}

function mining(events, current, stages) {
    const event = events.findLast(e => ['mining-bank-target-progress','mining-bank-target-confirmed'].includes(e.data.name));
    if (!event) return;
    const {resource,banked,target} = event.data;
    const meta = miningResources[resource];
    if (!meta || !Number.isSafeInteger(banked) || !(target > 0)) return;
    const site = last(events,'mining-site-selected')?.data.site;
    const order = events.findLast(e => e.id < event.id && e.data.name === 'strike-rune-source')?.data;
    const parent = resource === 'essence' && order?.plan?.kind === 'mine' ?
        stages.find(s => s.key === (order.objective?.skill === 'Runecraft' ? 'runecraft' : 'strike')) : null;
    const owner = order?.objective === 'finish' && resource === 'essence' ? stages.at(-1) : parent || current;
    const done = banked >= target;
    const superseded = last(events,'strike-rune-source')?.id > event.id || owner !== current;
    const d = last(events,'wind-strike-demand')?.data;
    const why = resource === 'essence' && d?.target === target && owner.key !== 'runecraft'
        ? 'Essence for air runes: '+fmt(d.airInputs)+'. Essence for mind runes: '+fmt(d.mind?.inputs)+'.'
        : 'The bank count includes previously stored stock. Carried items count after deposit.';
    owner.children.push({...work('mine-order','Mine and bank '+meta.label.toLowerCase(),meta.items[0],
        done ? 'Complete' : superseded ? 'Last check' : current.status || current.state,
        joined(fmt(Math.max(0,target-banked))+' remaining',site),why,event),
        label:fmt(banked)+' / '+fmt(target)+' banked',value:Math.min(target,banked),max:target,
        percent:(100*Math.min(1,banked/target)).toFixed(1)+'%'});
}

function activityRows(rows, events, state) {
    const source = last(events,'requirement-source');
    return rows.filter(row => !row.objective && !row.target && !row.task && !(
        row.image === airStaff && events.some(e => e.data.itemId === airStaff && e.data.acquired > 0)
    )).map(row => {
        const info = source && [source.data.need,source.data.goal].includes(row.title) ? source.data : null;
        const qty = row.count && fmt(row.count)+' '+(row.unit || 'confirmed');
        return {...work('record-'+row.title,row.title,row.image || 'inventory',
            row.state === 'Running' ? state : row.state || 'Complete',
            joined(qty,info?.source?.replaceAll('-',' ')),info ? joined(info.goal,'Attempt '+info.attempt,
                Number.isFinite(info.remaining) && fmt(info.remaining)+' needed at the start of the attempt') :
                row.count ? 'Confirmed quantity across recorded batches of this step.' : 'Recorded by the activity controller.'),
            at:row.at,children:activityRows(row.children || [],events,state)};
    });
}

// All additions are descriptive. Never change a planner decision, journal
// state, finish measurement or queued editor from a transient audit event.
export function explainGoals(stages, data, reading) {
    const {plan,catalog} = data;
    const step = plan?.steps[plan.index];
    if (!step || !stages.length || plan.status === 'complete') return stages;
    const history = plan.history?.[plan.index];
    const evidence = reading.audit;
    const events = evidence?.run?.id && evidence.run.id === history?.cursor?.run ? evidence.evidence || [] : [];
    const meta = catalog.find(m => m.id === step.task);
    const owner = stages.find(active) || stages.find(s => s.childActive) || stages.at(-1);
    const provider = owner.children.find(c => active(c) && !c.stageNumber && c.children);
    const current = provider || owner;
    const status = ({running:'Running',paused:'Paused',blocked:'Blocked'})[plan.status] || 'Planned';
    const line = owner.lines?.[0];
    const finish = joined(line?.label,line?.detail);
    const strategy = meta?.plannerNote || meta?.selectors?.filter(s => s.value !== meta.label)
        .map(s => s.value).join(' · ');
    const why = plan.message || plan.evidenceWait || plan.work?.reason || strategy;
    const here = current.status || current.state || status;
    const strike = stages.find(s => s.key === 'strike');
    const prior = evidence?.run?.id && evidence.run.id === history?.cursor?.run ? evidence.prior || [] : [];
    const receipts = [];
    for (const source of prior) {
        const saved = source.evidence.map(e => ({...e,run:source.run}));
        const milestone = history.rows.find(r => r.at && saved.some(e => e.at === r.at &&
            (e.data.name === 'air-staff-purchased' || e.data.name === 'mining-product-confirmed')));
        const group = stages.find(s => s.key === milestone?.parent) || current;
        purchases(saved,strike,group,true);
        receipts.push(...saved);
        const banked = last(saved,'mining-bank-target-confirmed');
        if (banked && !events.some(e => e.data.name?.startsWith('mining-bank-target-')) &&
            !group.children.some(c => c.key === 'mine-order')) mining(saved,group,stages);
    }
    purchases(events, strike, current);
    mining(events,current,stages);
    function recorded(rows, parent) {
        for (const row of rows || []) {
            const group = stages.find(s => s.key === row.parent) || parent;
            if (row.task || row.target || row.objective) {
                const nested = group.children.find(child => child.title === row.title && child.children);
                recorded(row.children,nested || group);
                continue;
            }
            if (row.title.startsWith('Mine ') && group.children.some(c => c.key === 'mine-order')) continue;
            if (row.state === 'Running' && /^Craft (Mind|Air) runes$/.test(row.title) && group === strike &&
                last(events,'wind-strike-demand')) continue;
            const details = activityRows([row],[...receipts,...events],status);
            if (group === strike && row.title === 'Craft Air runes' && row.count === 1 && details.length &&
                (group.children.some(c=>c.image===airStaff && c.status==='Complete') || reading.gear?.items?.some(i=>i.id===airStaff))) {
                details[0].singleAir = true;
                details[0].why = 'Crafting one air rune unlocked Runecraft 2, the level needed for mind runes. The staff of air already supplies air for Wind Strike.';
            }
            group.children.push(...details);
        }
    }
    recorded(history?.rows,current);
    if (step.task === 'train-magic') trainingRows(data,reading,events,stages,current);
    if (!current.children.some(c => active(c) || c.currentStage) && active(current)) {
        const next = current.children.find(c => ['talisman-air','talisman-mind','craft-air','craft-mind','strike-casts'].includes(c.key)
            && c.status === 'Planned');
        if (next && here === 'Running') next.status = 'Next';
        const phase = here === 'Running' && reading.phase;
        const title = phase || (current !== stages.at(-1) ? current.title : meta?.label || step.task);
        const detail = phase ? (why || finish) : why || finish || current.detail || current.label;
        current.children.push(work('phase',title,current.image || meta?.trains?.[0] || meta?.category,
            here,detail === title ? '' : detail,joined(why,finish) || 'Current step in the saved plan.'));
    }
    const cycle = cycleLabel(data);
    function annotate(children,parent) {
        for (const c of children) {
            c.context = parent.title;
            c.why ||= c.stageNumber ? 'Journal stage '+c.stageNumber+' of '+c.stageCount+' for '+parent.title+'.' :
                c.key?.startsWith('quest:') || c.key?.startsWith('level:') ? 'Requirement for '+parent.title+'.' :
                parent === owner && why || parent.meta?.plannerNote || 'Progress toward '+parent.title+'.';
            if (parent === owner) {
                c.cycle = cycle;
                c.finish = finish;
            }
            if (c.children) annotate(c.children,c);
        }
    }
    for (const row of stages) annotate(row.children,row);
    return stages;
}
