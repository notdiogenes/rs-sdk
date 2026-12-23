import { skillXpForLevel } from '../sdk/production';
import { dependencies, identity, measures, objectives, unlocks } from './progression-spec';
import { questMilestones, questStages } from './quest-progress';
import { progressLines } from './dashboard-progress';

const fmt = n => n.toLocaleString('en-US');
const known = Number.isFinite;
const icon = (title, image, detail) => ({ title, image, detail });
const running = state => ['Running','Paused','Blocked'].includes(state);
const statusOf = plan => ({running:'Running',paused:'Paused',blocked:'Blocked'})[plan.status] || 'Planned';
const flatten = rows => (rows || []).flatMap(row => [row,...flatten(row.children)]);

function goal(title, image, value, max, unit) {
    if (!known(value) || !known(max) || max <= 0) return icon(title, image, 'No reading');
    const percent = (Math.min(1, value / max) * 100).toFixed(1) + '%';
    return {title,image,label:fmt(value) + ' / ' + fmt(max) + ' ' + unit,value,max,percent};
}

function completed(title, image, label = 'Completed') {
    return {title,image,label,value:1,max:1,percent:'100%',state:'Completed'};
}

// Only the current action uses the execution tree. Completed batches and incidental
// item events remain available in history, but never define the progression tree.
export function activeAction(history) {
    const row = history?.rows?.find(item => item.state === 'Running');
    return row && (activeAction({rows:row.children}) || row.title);
}

export function sharedPrerequisites(data, rules) {
    const shared = new Map(), providers = new Set();
    for (const [index,step] of (data.plan?.steps || []).entries()) {
        for (const objective of objectives(step,data.catalog,rules)) {
            for (const rule of dependencies(objective.requires,data.catalog)) {
                const key = identity(rule);
                if (!shared.has(key)) shared.set(key,{key,rule,first:index,provided:providers.has(key),uses:0});
                shared.get(key).uses++;
            }
        }
        if (step.finish.type === 'complete') providers.add('quest:' + step.task);
        if (step.finish.type === 'level' && !step.finish.anyOf?.length) providers.add(identity(step.finish));
    }
    for (const [key,entry] of shared) if (entry.uses < 2) shared.delete(key);
    return shared;
}

// Resolve exactly one current requirement, from the innermost provider out.
// A route's saved parent describes the purpose of a batch even after the
// individual action has completed. Never infer that purpose from an XP gain.
function currentRequirement(plan,byId,recorded) {
    const work = plan.work?.inserted && plan.work;
    const provider = row => row?.target || (row?.task && byId.get(row.task)?.journal
        ? {type:'quest',task:row.task} : undefined);
    const nested = recorded.filter(row => row.state === 'Running').reverse().map(provider).find(Boolean);
    if (nested) return nested;
    return work?.finish?.type === 'level' ? work.finish : provider(work);
}

function context(data,shared,phase) {
    const {plan,observed,catalog} = data;
    const byId = new Map(catalog.map(meta => [meta.id,meta]));
    const saved = Object.values(plan.history || {}).flatMap(h => flatten(h?.rows));
    // Older plans predate objective keys. Only migrate matching skill or quest
    // evidence, never an identically named inventory entry.
    const verified = new Set(saved.filter(row => !row.state).map(row =>
        row.objective || (row.task && byId.get(row.task)?.journal ? 'quest:' + row.task :
            (row.image || '') + ':' + row.title)));
    const history = plan.history?.[plan.index];
    const recorded = flatten(history?.rows);
    const work = plan.work?.inserted && plan.work;
    const provider = currentRequirement(plan,byId,recorded);
    const focus = identity(provider) ?? (work ? undefined : history?.objective);
    function requirement(rule, current) {
        const key = identity(rule);
        const quest = rule.type === 'quest';
        const meta = quest && byId.get(rule.task);
        const title = quest ? meta?.label || rule.task : rule.skill + ' ' + rule.level;
        const image = quest ? 'Quests' : rule.skill;
        const confirmed = verified.has(key) || verified.has(image + ':' + title) || verified.has(':' + title);
        const working = current && (focus ? focus === key :
            recorded.some(r => r.state === 'Running' && !r.task && r.title === title));
        const ownQuest = quest && current && !work && (!focus || focus === 'finish') && plan.steps[plan.index]?.task === rule.task;
        const status = (working || ownQuest) && statusOf(plan);
        if (!quest) {
            const xp = observed?.experience?.[rule.skill], level = observed?.levels?.[rule.skill];
            const target = skillXpForLevel(rule.level);
            const reached = level >= rule.level || !known(level) && target > 0 && xp >= target;
            const result = confirmed || reached ? completed(title,rule.skill) :
                known(xp) ? goal(title,rule.skill,xp,target,'XP') : goal(title,rule.skill,level,rule.level,'levels');
            return {key,...result,...(status && !result.state && {status})};
        }
        const journal = meta?.journal;
        const state = observed?.quests?.[journal];
        const done = confirmed || state === 'complete' || plan.questEvidence?.[journal]?.includes('complete');
        const route = questStages(journal,done ? 'complete' : state,plan.questEvidence);
        const children = route.rows.map(c => {
            const id = key + ':' + c.id;
            const currentStage = c.state === 'Current' ||
                c.id === 'started' && state === 'not-started' && running(status) && !route.current;
            const stage = c.state === 'Completed' ? completed(c.title,'Quests') : {
                title:c.title,image:'Quests',status:currentStage && running(status) ? status : c.state,
                detail:[c.detail,currentStage && status === 'Running' && phase !== c.title && phase]
                    .filter(Boolean).join(' · '),currentStage,
            };
            const parts = c.parts?.map(part => ({key:id + ':' + part.id,...(part.done ?
                completed(part.title,'Quests') : {title:part.title,image:'Quests',
                    status:c.state === 'Unconfirmed' ? 'Unconfirmed' : currentStage ? 'Pending' : 'Planned'})}));
            return {...stage,key:id,journal,markers:c.id.split('+'),children:parts,stageNumber:c.number,stageCount:route.total};
        });
        const underway = route.current || saved.some(row => row.task === rule.task && row.state === 'In progress');
        const fallback = underway ? 'In progress' : state === 'not-started' ? 'Planned' : 'No reading';
        return {key,children,...(done ? completed(title,'Quests') : {title,image:'Quests',status:status || fallback,
            stageSummary:children[0]?.currentStage ? 'Stage 1 of ' + route.total + ' · Start the quest' : route.summary,
            stageCount:route.total})};
    }
    function childrenFor(spec,current) {
        return dependencies(spec.requires,catalog).filter(rule => !shared.has(identity(rule)))
            .map(rule => requirement(rule,current));
    }
    return {byId,requirement,childrenFor,recorded,focus,provider};
}

function promote(row,key,title,image,children,waived) {
    const { status,...rest } = row;
    const state = row.state || (running(status) ? status : waived ? 'No longer required' : status === 'In progress' ? status : 'Planned');
    const detail = state === 'No longer required' ? 'Supplies available' :
        row.detail || (status && status !== state ? status : undefined);
    return {...rest,key,title,image,children,state,detail:status === 'No reading' ? status : row.stageSummary || detail};
}

function intermediate(spec,ctx,current) {
    const children = ctx.childrenFor(spec,current);
    if (spec.type === 'level') {
        const {skill,level} = spec.target;
        const target = ctx.requirement(spec.target,current);
        if (spec.waived && ctx.focus === identity(spec.target) && !ctx.provider) delete target.status;
        return promote(target,spec.key,'Train ' + skill + ' to ' + level,
            skill,children,spec.waived);
    }
    const quests = spec.requires.filter(r => r.type === 'quest').map(r => ctx.requirement(r,current));
    const done = quests.filter(q => q.state === 'Completed').length;
    const total = quests.length;
    const value = quests.some(q => q.status === 'No reading') ? undefined : done;
    const row = total && done === total ? completed(spec.title,spec.image) :
        goal(spec.title,spec.image,value,total,'quests complete');
    row.status = [...quests,...children].find(c => running(c.status))?.status ||
        (quests.some(q => q.status === 'In progress') ? 'In progress' : undefined);
    const quest = quests.find(q => running(q.status) && q.stageSummary) ||
        quests.find(q => q.status === 'In progress' && q.stageSummary);
    if (quest && (!spec.waived || running(quest.status))) row.detail = quest.title + ' · ' + quest.stageSummary;
    return promote(row,spec.key,spec.title,spec.image,children,spec.waived);
}

// One measurement contract for authored steps, alternate finishes and queued steps.
function finishChildren(data,step,meta,lines,ctx,current) {
    if (meta?.journal) return ctx.requirement({type:'quest',task:step.task},current).children;
    const conditions = [step.finish,...step.finish.anyOf || []].flatMap(rule => measures[rule.type] === 'skills'
        ? Object.entries(rule.levels).map(([skill,level]) => ({type:'level',skill,level})) : [rule]);
    const image = meta?.bankStockIds?.[0] || meta?.trains?.[0] || meta?.category;
    const result = [];
    for (const [i,line] of lines.entries()) {
        const rule = conditions[i];
        const measure = measures[rule?.type];
        if (!current && measure==='depletion' && lines.length===1) continue;
        if (measure === 'stock' && known(line.value)) {
            const name = meta?.bankStockItem || meta?.stockTargetItem || 'items';
            result.push({...goal('Bank ' + name,image,line.value,line.max,'banked'),measure:'stock'});
            result.push({...icon(meta?.trains?.[0] || 'Remaining',meta?.trains?.[0] || image,fmt(line.max-line.value) + ' remaining'),measure:'remaining'});
        } else if (measure === 'skill') {
            result.push(ctx.requirement(rule,current));
        } else {
            const title = measure === 'time' ? 'Credited activity time' : measure === 'open' ? 'Until stopped' :
                measure === 'depletion' ? 'Remaining stock' : 'Finish condition';
            result.push({...line,title,image:line.item || image,detail:line.detail || line.label});
        }
    }
    return result;
}

function applyPrerequisites(data,step,children) {
    const projection = data.progression?.[data.plan.steps.indexOf(step)];
    if (projection?.task !== step.task) return;
    for (const child of children) {
        const reason = projection.reasons?.[child.key];
        if (reason && !child.state) child.explanation = reason;
    }
    const { finish } = step;
    if (finish.type !== 'level' || finish.anyOf?.length) return;
    const levels = data.observed?.levels || {};
    const route = projection.route;
    if (!route || route.skill !== finish.skill) return;
    const { skill, unlock, prep } = route;
    const parent = children.find(row => row.key === 'level:' + skill + ':' + unlock);
    if (parent && prep.length && !parent.state) {
        parent.children = structuredClone(prep);
        if (known(levels[skill])) parent.title = 'Train ' + skill + ' ' + levels[skill] + ' → ' + unlock;
    }
    return route;
}

function controllerChildren(data,step,ctx,children,current) {
    const route = applyPrerequisites(data,step,children);
    const projection = data.progression?.[data.plan.steps.indexOf(step)];
    if (projection?.task===step.task && projection.production)
        children.push(structuredClone(projection.production));
    if (!route) return;
    const {source,rows} = route;
    const levels = data.observed?.levels || {};
    if (source) {
        const rule = {type:'level',skill:'Woodcutting',level:source.level};
        const existing = children.find(row => row.key === identity(rule));
        const row = existing || ctx.requirement(rule,current);
        row.title = source.title;
        row.explanation = source.explanation;
        if (!row.state) {
            if (!existing && !row.status) row.status = 'Conditional';
            if (known(levels.Woodcutting)) row.label = 'Current level ' + levels.Woodcutting;
            row.children = structuredClone(source.children);
        }
        if (!existing) children.push(row);
    }
    children.push(...structuredClone(rows));
}

export function queueChildren(data,step,meta,lines,shared = sharedPrerequisites(data),rules) {
    const ctx = context(data,shared);
    const children = objectives(step,data.catalog,rules).flatMap(spec => spec.type === 'finish'
        ? [...ctx.childrenFor(spec,false),...finishChildren(data,step,meta,lines,ctx,false)]
        : [intermediate(spec,ctx,false)]);
    controllerChildren(data,step,ctx,children,false);
    return children;
}

export function planMilestones(data,reading = {},conditionLabel = rule => rule.type,
    shared = sharedPrerequisites(data,reading.rules)) {
    const {plan,catalog} = data;
    if (!plan) return [];
    const ctx = context(data,shared,reading.phase), rows = [];
    const status = statusOf(plan);
    for (const [index,step] of plan.steps.entries()) {
        const meta = ctx.byId.get(step.task);
        const title = meta?.label || step.task;
        const current = index === plan.index && plan.status !== 'complete';
        const history = plan.history?.[index];
        const proof = history?.finish || (plan.lastFinished?.stepIndex === index ? plan.lastFinished : undefined);
        const count = history?.completions || (index < plan.index ? 1 : 0);
        for (const {first,provided,rule,key} of shared.values()) {
            if (first !== index || provided) continue;
            const child = ctx.requirement(rule,true);
            applyPrerequisites(data,step,[child]);
            const unlock = unlocks[rule.task];
            const name = unlock?.title || (rule.type === 'quest' ? 'Complete ' + child.title :
                'Train ' + rule.skill + ' to ' + rule.level);
            // Keep the quest stage for journal updates. A promoted skill owns its recipes directly.
            const children = rule.type === 'level' ? child.children || [] : [child];
            rows.push(promote(child,key,name,unlock?.image || child.image,children,false));
        }
        if (!count && !current) continue;
        const specs = objectives(step,catalog,reading.rules,current ? {...reading,observed:data.observed} : {});
        const finish = specs.at(-1);
        const path = specs.slice(0,-1).map(spec => intermediate(spec,ctx,current));
        if (count) {
            const rule = proof?.finish || step.finish;
            const achieved = rule.type === 'bank-stock' && known(proof?.observed) ?
                fmt(proof.observed) + ' banked at completion' : conditionLabel(rule,meta?.bankStockItem);
            const label = plan.repeat ? fmt(count) + (count === 1 ? ' completion' : ' completions') : 'Completed';
            const children = [...ctx.childrenFor(finish,false),...path].filter(row => row.state === 'Completed');
            if (meta?.journal) {
                const verified = questMilestones(meta.journal,'complete',plan.questEvidence);
                children.push(...verified.map(c => completed(c.title,'Quests')));
            } else children.push(completed(achieved,meta?.bankStockIds?.[0] || meta?.category));
            rows.push({...completed(title,meta?.category,label),key:'done-' + index,meta,children});
        }
        if (!current) continue;
        rows.push(...path);
        const children = ctx.childrenFor(finish,true);
        // Inserted providers can expose real dependencies that the static catalog
        // cannot know until the planner has inspected the account.
        const work = plan.work?.inserted && plan.work;
        const shown = new Set(specs.flatMap(spec => dependencies(spec.requires,catalog).map(identity)));
        for (const spec of specs) if (spec.target) shown.add(identity(spec.target));
        function include(rule) {
            const key = identity(rule);
            if (!key || shown.has(key) || shared.has(key)) return;
            children.push(ctx.requirement(rule,true));
            shown.add(key);
        }
        for (const row of ctx.recorded) {
            if (row.task !== step.task && ctx.byId.get(row.task)?.journal) include({type:'quest',task:row.task});
            if (row.target) include(row.target);
        }
        if (work) {
            if (work.finish?.type === 'level') include(work.finish);
            else if (work.task !== step.task && ctx.byId.get(work.task)?.journal) include({type:'quest',task:work.task});
        }
        controllerChildren(data,step,ctx,children,true);
        // A quest's own journal stages describe the finish, not delegated work.
        const childActive = children.some(child => running(child.status));
        let delegated = childActive || rows.some(row => running(row.state));
        if (!delegated && !work && !ctx.focus) {
            const reported = specs.findIndex(spec => spec.target && spec.key === history?.parent);
            // Before the first report only a measured, shorter target for the
            // authored skill is safe to infer. Other skills need a route signal.
            const training = reported >= 0 ? reported : step.finish.type === 'level' ?
                specs.findIndex(spec => spec.target?.skill === step.finish.skill) : -1;
            const row = path[training];
            if (row?.state === 'Planned' && (reported >= 0 || known(row.value))) {
                row.state = status;
                delegated = running(status);
            }
        }
        const lines = progressLines(data,index,reading.bank,conditionLabel);
        const targets = finishChildren(data,step,meta,lines,ctx,true);
        if (meta?.journal || targets.length > 1) children.push(...targets);
        const objective = step.finish.anyOf?.length ? title :
            step.finish.type === 'bank-stock' ? 'Bank ' + fmt(step.finish.quantity) + ' ' + (meta?.bankStockItem || 'items') :
            step.finish.type === 'level' ? 'Train ' + step.finish.skill + ' to ' + step.finish.level :
            step.finish.type === 'complete' || step.finish.type === 'forever' ? title : conditionLabel(step.finish,meta?.bankStockItem);
        rows.push({key:'active-' + index,title:objective,meta,state:delegated ? 'Planned' : status,childActive,
            lines,children});
    }
    return rows;
}
