import { RUNE } from '../sdk/navgrid/teleports';
import { journalEvidence } from './quest-progress';
import { miningPickaxes } from '../sdk/mining-tools';
import { miningResources } from '../sdk/mining-resources';
import { airStaff } from '../sdk/magic-training';
import { strikeRunes } from '../sdk/strike-runes';
import { fishRecipes } from '../sdk/fish-recipes';
import { explanationText, explanation } from './activity-explanation-contract';

const known = Number.isFinite;
const fmt = n => known(n) ? n.toLocaleString('en-US') : '';
const joined = (...parts) => parts.filter(Boolean).join(' · ');
const active = r => ['Running','Paused','Blocked'].includes(r.status || r.state);
const last = (events,name) => events.findLast(e => e.data.name === name);
const time = e => e && { at:e.at, event:e.id, run:e.run };
const toolName = id => miningPickaxes.find(p => p.id === id)?.name;
const work = (key,title,image,status,detail,reason,event) =>
    ({key,title,image,status,detail,explanation:reason,...time(event)});
const reported = event => event && (explanation(event.explanation) || explanation(event.data?.explanation));
const clean = value => String(value ?? '').trim().toLowerCase().replace(/[.,]+$/,'');
const words = key => key.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('-',' ').replace(/^./,s=>s.toUpperCase());
// Only the shared explanation contract can open a detail panel. Never
// enumerate fields from an audit payload, even if the payload is non-empty.
export function detailText(row) {
    const visible=[row.title,row.status,row.state,row.label,row.detail,row.stageSummary,row.context,
        'Complete','Completed','Planned','Running','Paused','Blocked','No reading'];
    const seen=new Set(visible.filter(Boolean).flatMap(v=>[clean(v),...String(v).split(' · ').map(clean)]));
    return explanationText(row.explanation).filter(sentence=>{
        if (seen.has(clean(sentence))) return false;
        seen.add(clean(sentence));
        return true;
    }).join(' ');
}

function purchases(events, parent, current, prior = false) {
    const skip = last(events,'mining-upgrade-skipped');
    const upgrade = last(events,'mining-upgrade');
    for (const event of events.filter(e=>e.data.name==='supply-shop-purchase' && e.data.acquired>0)) {
        const {itemId,coinsSpent,acquired}=event.data;
        const tool=toolName(itemId), staff=itemId===airStaff;
        if (prior && !tool && !staff) continue;
        const demand=events.findLast(e=>e.id<event.id && ['wind-strike-demand','camelot-demand'].includes(e.data.name));
        const target=(staff || tool && demand?.data.name==='wind-strike-demand') && parent || current;
        const title=tool?'Buy a '+tool.toLowerCase():staff?'Buy a staff of air':'Shop purchase';
        const detail=joined(known(coinsSpent)&&fmt(coinsSpent)+' gp',acquired>1 && '× '+fmt(acquired));
        const reason=reported(event);
        target.children.push(work('purchase-'+event.id,title,itemId,'Complete',detail,reason,event));
    }
    if (!prior && skip && (!upgrade || skip.id>upgrade.id) && reported(skip)) {
        current.children.push(work('kept','Keep the current pickaxe','Mining','Decision',undefined,reported(skip),skip));
    }
}

// Only use script orders, never regenerate an order from today's XP or bag.
function orders(events,owner,stages) {
    const demand=events.findLast(e=>['wind-strike-demand','camelot-demand'].includes(e.data.name));
    if (!demand) return;
    const d=demand.data, wind=d.name==='wind-strike-demand';
    const group=wind?stages.find(g=>g.key==='strike') || owner:stages.at(-1);
    if (group!==owner || !active(group)) return;
    const selection=events.findLast(e=>e.id>demand.id && e.data.name==='strike-rune-source');
    const choice=selection?.data.plan;
    for (const [kind,quantity] of [['air',d.airInputs],wind?['mind',d.mind?.inputs]:['law',d.laws?.inputs]]) {
        if (!(quantity>0)) continue;
        const rune=kind==='law'?RUNE.law:strikeRunes[kind].rune;
        if (events.some(e=>e.id>demand.id && e.data.name==='runecraft-batch-confirmed' &&
            e.data.rune?.toLowerCase()===kind)) continue;
        const crafting=choice?.kind==='craft' && choice.rune===kind;
        group.children.push(work('craft-'+kind,'Craft '+words(kind)+' runes',rune,
            crafting?group.state:'Planned',fmt(quantity)+' essence ordered',
            explanation(d.orders?.[kind]),demand));
    }
    if (choice?.kind==='drops' && typeof choice.target==='string') {
        group.children.push(work('drops','Collect '+choice.target.replaceAll('-',' '),'inventory',
            group.state,undefined,reported(selection),selection));
    }
    if (known(d.casts) && d.casts>0) group.children.push(work('casts',wind?'Cast Wind Strike':'Cast Camelot Teleport','Magic',
        choice?.kind==='ready'?group.state:'Planned',fmt(d.casts)+' casts estimated',reported(demand),demand));
}

function mining(events,current,stages) {
    const event=events.findLast(e=>['mining-bank-target-progress','mining-bank-target-confirmed'].includes(e.data.name));
    if (!event) return;
    const {resource,banked,target}=event.data, meta=miningResources[resource];
    if (!meta || !known(banked) || !known(target) || target<=0) return;
    const before=events.filter(e=>e.id<event.id);
    const order=last(before,'strike-rune-source')?.data;
    const group=resource==='essence' && order?.plan?.kind==='mine'
        ? stages.find(s=>s.key===(order.objective?.skill==='Runecraft'?'runecraft':'strike')) : null;
    const owner=order?.objective==='finish' && resource==='essence'?stages.at(-1):group || current;
    owner.children.push({...work('mine-order','Mine and bank '+meta.label.toLowerCase(),meta.items[0],
        banked>=target?'Complete':'Last check',undefined,reported(event),event),
        label:fmt(banked)+' / '+fmt(target)+' banked',value:Math.min(target,banked),max:target,
        percent:(100*Math.min(1,banked/target)).toFixed(1)+'%'});
}

// Fishing orders are authored by the executing resolver, not inferred from
// a task name. A saved receipt has the same exact run/event link as Magic.
function fishingOrder(history,events,state,group) {
    const newest=(saved,name) => {
        const event=last(events,name);
        return event && (!saved || event.at>saved.at || event.at===saved.at && event.id>=saved.id) ? event : saved;
    };
    const combat=newest(history?.combatFood,'combat-food-reserve-requested');
    // Older runs did not publish a title; do not turn an old raw signal
    // into a new authored progression.
    const request=combat?.data.title ? combat : undefined;
    let order=newest(history?.fishingProduction,'fishing-production-order');
    if (request && order && order.at<request.at) order=undefined;
    const returned=[history?.combatReturn,last(events,'combat-food-reserve-returning'),last(events,'combat-food-reserve-ready')]
        .filter(e=>e && request && e.at>=request.at).sort((a,b)=>b.at-a.at || b.id-a.id)[0];
    if (!order && !request) return null;
    const d=order?.data, r=request?.data;
    if (!d?.title && !r?.title) return null;
    // A script-authored order replaces the matching conditional controller
    // forecast. Keep the forecast for unrelated work, never duplicate it.
    const forecast=group.children.find(row=>row.key===(request?'fishing-order':'fish-production'));
    group.children=group.children.filter(row=>row!==forecast);
    const done=returned?.data.name==='combat-food-reserve-ready' || (!request && d?.action==='complete');
    const returning=returned?.data.name==='combat-food-reserve-returning';
    const target=r?.target ?? d?.target;
    const banked=returned?.data.banked ?? d?.banked ?? r?.banked;
    const product=d?.product ?? 385;
    const owner=work('fishing-order',r?.title ?? d.title,product,done?'Complete':state,
        known(target) && known(banked) ? fmt(banked)+' / '+fmt(target)+' '+(r?.stockLabel || d?.stockLabel || '')+' banked' : undefined,
        reported(request || order),request || order);
    const children=owner.children=(Array.isArray(d?.rows) ? d.rows :
        // While travelling to the first production checkpoint the controller
        // forecast still describes the skills/methods, not completed work.
        (forecast?.children || []).filter(row=>row.key.startsWith('fish-skill:') || row.key.startsWith('method:')))
        .filter(row=>typeof row.title==='string' && typeof row.key==='string')
        .map(row=>({...row,status:row.status==='Current'?state:row.status,
            explanation:explanation(row.explanation),...time(order)}));
    // A standalone bank/skill goal already shows the same measurement, so
    // give it the child steps without a second headline or bank counter.
    const tackle=children.find(row=>row.key==='tackle');
    const routes=[...(history?.fishingTackle || []),...events.filter(e=>e.data.name==='fishing-tackle-route')];
    if (tackle) {
        const bySource=new Map();
        for (const e of routes.sort((a,b)=>a.at-b.at)) {
            if (e.run===order.run && e.data.itemId===d.tool && typeof e.data.title==='string')
                bySource.set(e.data.source,e);
        }
        if (bySource.size) tackle.children=[...bySource.values()].map(e=>{
            const status=e.data.status;
            const label=status==='sold-out'?'Out of stock':status==='unavailable'?'Unavailable':
                status==='complete'?'Complete':state;
            return work('merchant-'+e.data.source,e.data.title,e.data.itemId,label,undefined,reported(e),e);
        });
        if (tackle.status!=='Complete' && tackle.children?.some(row=>row.status===state))
            tackle.status=state;
    }
    if (request) {
        if (typeof (returned?.data.title ?? r.returnTitle)==='string')
            children.push(work('return',returned?.data.title ?? r.returnTitle,'inventory',
                done?'Complete':returning?state:'Planned',undefined,reported(returned),returned || request));
        group.children.push(owner);
    } else {
        group.children.push(...children);
    }
    return {owner,done,request,active:!done};
}

// Legacy fishing receipts remain in raw evidence, but a live production
// order replaces their duplicate flat rows. Match only the old registered
// goal names, not arbitrary item or quest titles.
const fishingLegacy = new Set(['combat food reserve','cooked sharks','banked fishing product','Cooking batch',
    'small fishing net','big fishing net','harpoon','lobster pot','harrys-fishing-shop','gerrant-fishing-shop',
    'fishing-shop-restock',...Object.values(fishRecipes).map(recipe=>recipe.name.toLowerCase())]);

// Only join milestones on an actual receipt (same launch and event ID).
function activityRow(row,events,state) {
    // Older saved rows could contain inferred prose. Only replay the
    // script field saved with an exact launch and event ID.
    const receipt=row.run && row.event && events.find(e=>e.run===row.run && e.id===row.event);
    const saved=row.run && row.event && explanation(row.reportedExplanation);
    return {...work('record-'+row.title,row.title,row.image || 'inventory',
        row.state==='Running'?state:row.state || 'Complete',row.count?joined(fmt(row.count)+' '+(row.unit || 'confirmed')):'',reported(receipt) || saved,receipt),
        children:(row.children || []).map(r=>activityRow(r,events,state))};
}

// Keep measured targets and their observed history in the same branch. Never
// combine two purchases, separate authored steps or alternative objectives.
function reconcile(parent) {
    const rows=[];
    for (const child of parent.children || []) {
        const key=child.key || '';
        const old=rows.find(r=>r.key && r.key===key && !key.startsWith('purchase-') ||
            (key.startsWith('record-') || r.key?.startsWith('record-')) &&
            clean(r.title)===clean(child.title) && (!child.image || !r.image ||
                child.image===r.image || child.image==='inventory' || r.image==='inventory') &&
            !(r.status==='Planned' && child.status==='Complete' && r.key?.startsWith('craft-')));
        if (!old) { rows.push(child); continue; }
        if (child.event && !old.event) Object.assign(old,{event:child.event,run:child.run,at:child.at});
        if (!old.detail && !old.label) old.detail=child.detail;
        if (!old.event || old.run===child.run && old.event===child.event)
            old.explanation ||= child.explanation;
        old.children=[...old.children || [],...child.children || []];
    }
    parent.children=rows;
    for (const row of rows) {
        row.context=parent.title;
        if (row.children?.length) reconcile(row);
    }
}

// The journal verifies the checkpoint. Its text is evidence, never the explanation.
function journalFacts(rows,events) {
    for (const row of rows) {
        if (row.journal && row.state==='Completed') {
            for (const e of events.slice().reverse()) {
                const d=e.data;
                if (d.name!=='quest-journal-read' || d.component!==row.journal || d.outcome!=='complete' ||
                    typeof d.tail!=='string' || d.status==='not-started') continue;
                const sentence=d.tail.split(/[|\n]|(?<=[.!?])\s+/).find(line=>journalEvidence(d.component,line)
                    .some(id=>row.markers.includes(id) && (!d.checkpoints || d.checkpoints.includes(id))));
                if (!sentence || !reported(e)) continue;
                Object.assign(row,time(e),{explanation:reported(e)});
                break;
            }
        }
        if (row.children?.length) journalFacts(row.children,events);
    }
}

// Standalone decisions require an authored title and an explanation.
// Operational events, including raw setbacks, remain in View evidence.
function scriptRows(group,events,stages) {
    const represented=new Set();
    function mark(rows) {
        for (const row of rows) {
            if (row.event) represented.add(row.event);
            if (row.children) mark(row.children);
        }
    }
    mark(stages);
    const seen=new Set();
    for (const e of events.slice().reverse()) {
        const d=e.data;
        if (seen.has(d.name) || represented.has(e.id) || !['decision','milestone'].includes(d.kind)) continue;
        if (typeof d.title!=='string' || !d.title.trim() || d.title.length>100 || !reported(e)) continue;
        if (group.children.some(r=>clean(r.title)===clean(d.title))) continue;
        const row=work('signal-'+d.name,d.title,group.image || group.meta?.category,
            d.kind==='decision'?'Decision':'Complete',undefined,reported(e),e);
        if (!detailText(row)) continue;
        seen.add(d.name);
        group.children.push(row);
        if (seen.size>=3) break;
    }
}

// A bank goal already owns the bank count. Fold the deficit into that same
// measurement, including for queued steps, without merging different targets.
export function compactGoals(groups) {
    for (const g of groups) {
        // A promoted requirement already has its measurement on the group.
        if (g.children?.length===1 && g.key && g.children[0].key===g.key) {
            const requirement=g.children[0];
            if (!detailText(requirement) || detailText(requirement) === detailText(g))
                g.children=requirement.children || [];
        }
        const line=g.lines?.length===1 && g.lines[0];
        if (line && known(line.value) && known(line.max)) {
            const index=g.children.findIndex(c=>c.measure==='stock' && c.value===line.value && c.max===line.max);
            if (index>=0) {
                const [stock]=g.children.splice(index,1);
                if (g.children[index]?.measure==='remaining') g.children.splice(index,1);
                g.summary=joined(line.label,fmt(Math.max(0,stock.max-stock.value))+' remaining');
            }
        }
        reconcile(g);
    }
    return groups;
}

export function explainGoals(stages,data,reading) {
    const {plan,catalog}=data;
    const step=plan?.steps[plan.index];
    if (!step || !stages.length || plan.status==='complete') return compactGoals(stages);
    const history=plan.history?.[plan.index];
    const run=history?.cursor?.run;
    const report=run && reading.audit?.run?.id===run ? reading.audit : undefined;
    const evidence=(rows,id)=>(rows || []).filter(e=>e?.data?.name && !e.data.truncated).map(e=>({...e,run:id}));
    const events=evidence(report?.evidence,run);
    const owner=stages.find(active) || stages.find(s=>s.childActive) || stages.at(-1);
    const current=owner.children.find(c=>active(c) && !c.stageNumber && c.children) || owner;
    const state=({running:'Running',paused:'Paused',blocked:'Blocked'})[plan.status] || 'Planned';
    const strike=stages.find(s=>s.key==='strike');
    const receipts=[];
    for (const source of report?.prior || []) {
        const saved=evidence(source.evidence,source.run);
        const milestone=history.rows?.find(r=>r.at && saved.some(e=>e.at===r.at &&
            ['air-staff-purchased','mining-product-confirmed'].includes(e.data.name)));
        if (!milestone) continue;
        const group=stages.find(s=>s.key===milestone.parent) || current;
        purchases(saved,strike,group,true);
        receipts.push(...saved);
        if (!events.some(e=>e.data.name.startsWith('mining-bank-target-')) &&
            !group.children.some(c=>c.key==='mine-order')) mining(saved,group,stages);
    }
    purchases(events,strike,current);
    mining(events,current,stages);
    const fishing=fishingOrder(history,events,state,current);
    // A prior launch's flat fishing receipts are not current work after this
    // launch has verified its combat trip food. They remain in the audit;
    // never turn that withdrawal into proof of a completed shark reserve.
    const tripReceipt=run && history?.rows?.findLast(row=>row.title==='combat food' &&
        row.run===run && row.event && !row.state);
    const tripReady=Boolean(tripReceipt);
    const tripForecast=!fishing && current.children.find(row=>row.key==='fishing-order')?.children?.find(row=>row.key==='trip-load');
    if (tripForecast && tripReceipt) {
        const proof=events.find(e=>e.id===tripReceipt.event && e.data.name==='requirement-satisfied' &&
            e.data.goal==='combat food' && e.data.kind==='milestone');
        const d=proof?.data;
        // A completed trip is historical confirmation, not proof of the
        // reserve target or the number of items currently carried.
        Object.assign(tripForecast,{title:'Last combat food withdrawal',status:'Complete',
            detail:known(d?.target)&&known(d?.carried)?fmt(d.carried)+' / '+fmt(d.target)+' food at withdrawal':undefined,
            explanation:reported(proof)||explanation(tripReceipt.reportedExplanation),
            run:tripReceipt.run,event:tripReceipt.event,at:tripReceipt.at});
    }
    function recorded(rows,parent) {
        for (const row of rows || []) {
            if (tripForecast && row===tripReceipt) continue;
            if ((fishing || tripReady && row.run && row.run!==run) && fishingLegacy.has(row.title)) continue;
            const group=stages.find(s=>s.key===row.parent) || parent;
            if (row.task || row.target || row.objective) {
                const nested=group.children.find(c=>c.title===row.title && c.children);
                recorded(row.children,nested || group);
                continue;
            }
            if (row.image===airStaff && group.children.some(c=>c.image===airStaff && c.event)) continue;
            if (row.unit==='mined' && group.children.some(c=>c.key==='mine-order')) continue;
            const item=activityRow(row,[...receipts,...events],state);
            const match=group.children.find(c=>c.key?.startsWith('level:') && clean(c.title)===clean(item.title));
            if (match && !row.count) continue;
            group.children.push(item);
        }
    }
    recorded(history?.rows,current);
    orders(events,owner,stages);
    journalFacts(stages,events);
    const meta=catalog.find(m=>m.id===(plan.work?.task || step.task));
    const label=last(events,'fleet-activity');
    const phase=state==='Running' && (reading.phase || label?.data.label);
    const source=phase && label?.data.label===phase?label:undefined;
    const decision=reported(source);
    const proof=decision ? source : undefined;
    const context=explanation(plan.explanation);
    const reason=decision || (!phase ? context : undefined);
    const live=current.children.find(c=>c.currentStage || active(c));
    const task=phase || meta?.label || step.task;
    const notice=plan.evidenceWait || (plan.status==='blocked' || plan.status==='paused' ? plan.message : '');
    const training = plan.work?.inserted && plan.work.finish;
    const batch = phase && current.children.find(c => c.title === phase && c.key?.startsWith('cut-'));
    if (fishing?.active) {
        // The authored production order owns the current action. Do not add a
        // second generic phase/failure row alongside it.
    } else if (batch) {
        batch.status = state;
        batch.explanation = decision;
        if (proof) Object.assign(batch,time(proof));
    } else if (!phase && training?.type === 'level' && current.key === 'level:'+training.skill+':'+training.level &&
        (current.explanation || reason) && (!notice || /exited with code/.test(notice))) {
        current.explanation = explanation({...reason,...current.explanation});
    } else if (live && (!phase || live.title===phase || live.detail?.includes(phase))) {
        if (proof && !live.event) Object.assign(live,time(proof),{explanation:decision});
        else if (!phase) live.explanation ||= reason;
    } else if (phase || notice || reason) {
        const row=work('phase',task,meta?.trains?.[0] || meta?.category,state,
            notice && !/exited with code|\bat .*\.ts:\d+/.test(notice) && notice!==task?notice:'',reason,proof);
        if (clean(task)!==clean(current.title) || row.detail || detailText(row)) current.children.push(row);
    }
    if (!fishing?.active) scriptRows(current,events,stages);
    return compactGoals(stages);
}
