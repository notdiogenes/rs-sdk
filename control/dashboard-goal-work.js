import { RUNE } from '../sdk/navgrid/teleports';
import { journalEvidence } from './quest-progress';
import { miningPickaxes } from '../sdk/mining-tools';
import { miningResources } from '../sdk/mining-resources';
import { airStaff } from '../sdk/magic-training';
import { strikeRunes } from '../sdk/strike-runes';
import { cycleLabel } from './dashboard-progress';

const known = Number.isFinite;
const fmt = n => known(n) ? n.toLocaleString('en-US') : '';
const joined = (...parts) => parts.filter(Boolean).join(' · ');
const active = r => ['Running','Paused','Blocked'].includes(r.status || r.state);
const last = (events,name) => events.findLast(e => e.data.name === name);
const time = e => e && { at:e.at, event:e.id, run:e.run };
const toolName = id => miningPickaxes.find(p => p.id === id)?.name;
const work = (key,title,image,status,detail,why,event) => ({key,title,image,status,detail,why,...time(event)});
const clean = value => String(value ?? '').trim().toLowerCase().replace(/[.,]+$/,'');
const words = key => key.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('-',' ').replace(/^./,s=>s.toUpperCase());
const scalar = v => known(v) ? fmt(v) : typeof v === 'boolean' ? (v?'Yes':'No') :
    typeof v === 'string' ? v.trim().slice(0,320) : '';
const fields = (obj,labels) => Object.entries(labels).map(([k,name])=>[name,scalar(obj?.[k])]).filter(([,v])=>v);

// A receipt, a parent title or a timestamp alone never earns a disclosure.
export function detailFacts(row) {
    const visible = [row.title,row.status,row.state,row.label || row.detail || row.stageSummary,
        'Complete','Completed','Planned','Running','Paused','No reading'].filter(Boolean);
    const seen = new Set(visible.flatMap(v=>String(v).split(' · ').map(clean)));
    const out = [];
    for (const [label,value] of [['',row.why],['',row.label && row.detail],...(row.facts || [])]) {
        if (!value || typeof value !== 'string') continue;
        const text = value.split(' · ').filter(v=>!seen.has(clean(v))).join(' · ').trim();
        if (!text || seen.has(clean(label+' '+text)) || seen.has(clean(value))) continue;
        if (!label) text.split(' · ').forEach(v=>seen.add(clean(v)));
        seen.add(clean(label+' '+text));
        out.push([label,text]);
    }
    return out;
}

function quoteDetails(q) {
    return fields(q,{remaining:'Order remaining',future:'Future demand',travel:'Route tiles',saving:'Points saved',
        purchaseCost:'Purchase score',craftCost:'Crafting score'});
}
function options(q) {
    return Array.isArray(q?.options) ? q.options.filter(o=>o && typeof o.name==='string' &&
        [o.id,o.price,o.work,o.score].every(known)) : [];
}
function purchases(events, parent, current, prior = false) {
    const skip = last(events,'mining-upgrade-skipped');
    const upgrade = last(events,'mining-upgrade');
    for (const event of events.filter(e=>e.data.name==='supply-shop-purchase' && e.data.acquired>0)) {
        const {itemId,source,coinsSpent,message,acquired}=event.data;
        const tool=toolName(itemId), staff=itemId===airStaff;
        if (prior && !tool && !staff) continue;
        const demand=events.findLast(e=>e.id<event.id && ['wind-strike-demand','camelot-demand'].includes(e.data.name));
        const target=(staff || tool && demand?.data.name==='wind-strike-demand') && parent || current;
        const q=event.decision || (tool && events.findLast(e=>e.id<event.id && e.data.name==='mining-upgrade' && e.data.id===itemId)?.data);
        const title=tool?'Buy a '+tool.toLowerCase():staff?'Buy a staff of air':message || 'Shop purchase';
        target.children.push({...work('purchase-'+event.id,title,itemId,'Complete',
            joined(source,known(coinsSpent)&&fmt(coinsSpent)+' gp',acquired>1 && '× '+fmt(acquired)),q?.reason,event),
            facts:quoteDetails(q),comparison:options(q),selected:itemId});
    }
    if (!prior && skip && (!upgrade || skip.id>upgrade.id)) {
        const q=skip.data;
        current.children.push({...work('kept','Mining upgrade skipped','Mining','Complete',
            q.reason || toolName(q.id),undefined,skip),facts:quoteDetails(q),comparison:options(q),selected:q.id});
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
        const batch=kind==='law'?d.laws:d[kind];
        const facts=fields(batch,{load:'Per trip',trips:'Trips',owned:'On hand',yield:'Yield'});
        if (kind==='air') facts.push(...fields(d,{rc:'Runecraft level',bootstrap:'Starter essence',worn:'Air supplied by gear'}));
        if (crafting) facts.push(...fields(choice,{essence:'Current load'}));
        group.children.push({...work('craft-'+kind,'Craft '+words(kind)+' runes',rune,
            crafting?group.state:'Planned',fmt(quantity)+' essence ordered',d.reason,crafting?selection:demand),facts});
    }
    if (choice?.kind==='drops' && choice.target) {
        group.children.push(work('drops','Collect '+choice.target.replaceAll('-',' '),'inventory',
            group.state,selection.data.reason,choice.reason,selection));
    }
    if (known(d.casts) && d.casts>0) group.children.push({...work('casts',words(d.name), 'Magic',
        choice?.kind==='ready'?group.state:'Planned',fmt(d.casts)+' casts estimated',d.reason,demand),
        facts:fields(d,{target:'Essence target',essence:'Essence held',planned:'Planned casts',rc:'Runecraft level'})});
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
    const d=last(before,'wind-strike-demand')?.data;
    const facts=fields(last(before,'mining-site-selected')?.data,{site:'Mining site',reason:'Selection'});
    if (resource==='essence' && d?.target===target && owner.key==='strike') {
        facts.push(...fields(d,{airInputs:'For air runes'}),...fields(d.mind,{inputs:'For mind runes'}));
    }
    owner.children.push({...work('mine-order','Mine and bank '+meta.label.toLowerCase(),meta.items[0],
        banked>=target?'Complete':'Last check',undefined,undefined,event),facts,
        label:fmt(banked)+' / '+fmt(target)+' banked',value:Math.min(target,banked),max:target,
        percent:(100*Math.min(1,banked/target)).toFixed(1)+'%'});
}

// Only join milestones on an actual receipt (same launch, type, subject and time).
function activityRow(row,events,state) {
    const name=clean(row.title);
    const receipt=events.findLast(e=>{
        if (e.at!==row.at || row.run && e.run!==row.run || row.event && e.id!==row.event) return false;
        if (row.event && row.run) return true;
        const d=e.data;
        switch (d.name) {
            case 'runecraft-batch-confirmed': return name===clean('Craft '+d.rune+' runes');
            case 'mining-product-confirmed': return name===clean('Mine '+d.resource);
            case 'cooking-batch-completed': return row.unit==='processed';
            case 'air-staff-purchased': return row.image===airStaff;
            case 'requirement-source': case 'requirement-satisfied': case 'requirement-source-outcome':
                return [d.need,d.goal].some(s=>clean(s)===name);
            default: return false;
        }
    });
    const d=receipt?.data;
    const facts=fields(d,{quantity:'Last batch · quantity',essenceUsed:'Last batch · essence used',xpGained:'Last batch · XP gained',level:'Level after batch',
        source:'Source',attempt:'Attempt',remaining:'Remaining',reason:'Reason',goal:'Required for',
        cooked:'Cooked',burnt:'Burnt',coinsSpent:'Coins spent'});
    if (d?.name==='runecraft-batch-confirmed' && d.rune==='Air' && d.decision) {
        facts.push(...fields(d.decision,{rc:'Runecraft at order',bootstrap:'Starter essence',worn:'Air supplied by gear'}));
    }
    return {...work('record-'+row.title,row.title,row.image || 'inventory',
        row.state==='Running'?state:row.state || 'Complete',row.count?joined(fmt(row.count)+' '+(row.unit || 'confirmed')):'',undefined,receipt),
        at:row.at,facts,children:(row.children || []).map(r=>activityRow(r,events,state))};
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
        old.facts=[...old.facts || [],...child.facts || []];
        old.children=[...old.children || [],...child.children || []];
    }
    parent.children=rows;
    for (const row of rows) {
        row.context=parent.title;
        if (row.children?.length) reconcile(row);
    }
}

// A journal read can contain multiple milestones. Only quote a sentence
// that matches this specific component and checkpoint in the recorded text.
function journalFacts(rows,events) {
    for (const row of rows) {
        if (row.journal && row.state==='Completed') {
            for (const e of events.slice().reverse()) {
                const d=e.data;
                if (d.name!=='quest-journal-read' || d.component!==row.journal || d.outcome!=='complete' ||
                    typeof d.tail!=='string' || d.status==='not-started') continue;
                const sentence=d.tail.split(/[|\n]|(?<=[.!?])\s+/).find(line=>journalEvidence(d.component,line)
                    .some(id=>row.markers.includes(id) && (!d.checkpoints || d.checkpoints.includes(id))));
                if (!sentence) continue;
                Object.assign(row,time(e),{facts:[['Journal',sentence.trim()]]});
                break;
            }
        }
        if (row.children?.length) journalFacts(row.children,events);
    }
}

// Convert recorded decision fields to labels. Do not render arbitrary event
// payloads (world frames, chat, stacks, command parameters, etc.).
const labels={
    reason:'Reason',intent:'Intent',strategy:'Strategy',goal:'Goal',need:'Required',source:'Source',
    selected:'Selected',choice:'Choice',method:'Method',mode:'Mode',route:'Route',site:'Site',
    skill:'Skill',level:'Level',target:'Target',distance:'Distance',quantity:'Quantity',
    remaining:'Remaining',attempt:'Attempt',bank:'Bank',supply:'Supply',resource:'Resource',
    grove:'Grove',trees:'Trees',tree:'Tree',stumps:'Stumps',standing:'Standing',occupied:'Occupied',
    blockedTicks:'Blocked ticks',stock:'Stock',limit:'Limit',cost:'Cost',price:'Price',
    collected:'Collected',processed:'Processed',burnt:'Burnt',cooked:'Cooked',xpGained:'XP gained',
    durationMs:'Duration (ms)',waitTicks:'Wait (ticks)',count:'Count',item:'Item',itemId:'Item ID',
    banked:'Banked',needed:'Needed',held:'Held',action:'Action',outcome:'Outcome',destination:'Destination',
};
function scriptFacts(d) {
    const facts=fields(d,labels);
    for (const key of ['target','bank','destination','site','grove']) {
        const ref=d[key];
        if (!ref || typeof ref!=='object') continue;
        const value=joined(scalar(ref.name),known(ref.x)&&known(ref.z)&&[ref.x,ref.z].join(', '));
        if (value) facts.push([words(key),value]);
    }
    for (const key of ['groves','alternatives','candidates','path','supplies']) {
        if (!Array.isArray(d[key])) continue;
        d[key].slice(0,8).forEach((v,i)=>{
            const value=typeof v==='object' && v ? joined(scalar(v.grove?.name || v.name || v.need || v.source || v.label),
                known(v.trees)&&fmt(v.trees)+' trees',scalar(v.bank?.name),known(v.score)&&'Score '+fmt(v.score),
                known(v.quantity)&&'× '+fmt(v.quantity),scalar(v.reason)):scalar(v);
            if (value) facts.push([words(key).replace(/s$/,'')+' '+(i+1),value]);
        });
    }
    return facts;
}

function scriptRows(group,events,stages) {
    const represented=new Set();
    function mark(rows) {
        for (const r of rows) {
            if (r.event) represented.add(r.event);
            if (r.children) mark(r.children);
        }
    }
    mark(stages);
    const recent=new Map(), seen=new Set();
    for (const e of events.slice().reverse()) {
        const d=e.data;
        if (seen.has(d.name) || !['decision','milestone','setback','failure'].includes(d.kind)) continue;
        seen.add(d.name);
        if (represented.has(e.id)) continue;
        if (['supply-shop-purchase','mining-upgrade','mining-upgrade-skipped','mining-product-confirmed',
            'air-staff-purchased','mining-bank-target-progress','mining-bank-target-confirmed','runecraft-batch-confirmed',
            'wind-strike-demand','camelot-demand','cooking-batch-completed','requirement-satisfied'].includes(d.name)) continue;
        const facts=scriptFacts(d);
        if (!facts.length || facts.length===1 && facts[0][0]==='Outcome') continue;
        const [label,value]=facts.shift();
        const row=work('signal-'+d.name,words(d.name),group.image || group.meta?.category,
            words(d.kind),label+' · '+value,undefined,e);
        row.facts=facts;
        recent.set(d.name,row);
        if (recent.size===4) break;
    }
    group.children.push(...recent.values());
}

// A bank goal already owns the bank count. Fold the deficit into that same
// measurement, including for queued steps, without merging different targets.
export function compactGoals(groups) {
    for (const g of groups) {
        // A promoted requirement already has its measurement on the group.
        if (g.children?.length===1 && g.key && g.children[0].key===g.key) {
            const requirement=g.children[0];
            if (!detailFacts(requirement).length && !requirement.comparison?.length)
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
    function recorded(rows,parent) {
        for (const row of rows || []) {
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
    const why=plan.message || plan.evidenceWait || plan.work?.reason;
    const source=phase && label?.data.label===phase?label:undefined;
    const stats=fields(plan.progress,{produced:'Produced this run',xp:'XP gained this run'});
    if (known(plan.progress?.elapsed) && plan.progress.elapsed>0)
        stats.push(['Active time',fmt(Math.floor(plan.progress.elapsed/1000))+' s']);
    if (cycleLabel(data)) stats.push(['Schedule',cycleLabel(data)]);
    const live=current.children.find(c=>c.currentStage || active(c));
    const task=phase || meta?.label || step.task;
    if (live && (!phase || live.title===phase || live.detail?.includes(phase))) {
        live.why ||= why;
        live.facts=[...live.facts || [],...stats];
        if (source && !live.event) Object.assign(live,time(source));
    } else if (phase || why || stats.length) {
        const row=work('phase',task,meta?.trains?.[0] || meta?.category,state,why!==task?why:'',undefined,source);
        row.facts=stats;
        if (source) {
            const signal=events.findLast(e=>e.data.kind==='phase' && e.id<=source.id);
            if (signal) row.facts.push(...scriptFacts(signal.data));
        }
        if (clean(task)!==clean(current.title) || row.detail || row.facts.length) current.children.push(row);
    }
    scriptRows(current,events,stages);
    return compactGoals(stages);
}
