import { skillXpForLevel } from '../sdk/production';
import { airEssenceForTraining, airStaff, camelotDemand, castCost, lawBatch, lawLevel, lawTalisman, nextMagicStep,
    strikesLeft, windStrikeCosts, staffPrice, magicTrainingRules } from '../sdk/magic-training';
import { runeEssence, strikeRunes } from '../sdk/strike-runes';
import { RUNE, teleportById } from '../sdk/navgrid/teleports';
import { itemCount } from '../sdk/item-requirements';

const fmt = n => n.toLocaleString('en-US');
const known = Number.isFinite;
const icon = (title, image, detail) => ({ title, image, detail });

function goal(title, image, value, max, unit) {
    if (!known(value) || !known(max) || max <= 0) return icon(title, image, 'No reading');
    const percent = (Math.min(1, value / max) * 100).toFixed(1) + '%';
    return { title, image, label: fmt(value) + ' / ' + fmt(max) + ' ' + unit, value, max, percent };
}

function skillGoal(observed, name, level) {
    const title = name + ' ' + level;
    return known(observed?.experience?.[name])
        ? goal(title, name, observed.experience[name], skillXpForLevel(level), 'XP')
        : goal(title, name, observed?.levels?.[name], level, 'levels');
}

function questRow(data, task) {
    const meta = data.catalog.find(entry => entry.id === task);
    const state = data.observed?.quests?.[meta?.journal];
    const status = { complete:'Complete', 'in-progress':'In progress', 'not-started':'Pending' }[state];
    return { title:meta?.label || task, image:'Quests', status:status || 'No reading' };
}

function requirementKey(rule) {
    if (rule?.type === 'quest') return 'quest:' + rule.task;
    if (rule?.type === 'level') return 'level:' + rule.skill + ':' + rule.level;
}

function stepRequirements(step, meta) {
    return [...meta?.requirements || [], ...step.requirements || []];
}

function requirements(data, rules, shared) {
    const seen = new Set(), children = [];
    for (const rule of rules) {
        const key = requirementKey(rule);
        if (seen.has(key) || shared.has(key)) continue;
        seen.add(key);
        if (rule.type === 'quest') children.push(questRow(data, rule.task));
        if (rule.type === 'level') children.push(skillGoal(data.observed, rule.skill, rule.level));
    }
    return children;
}

// Authored steps retain their own finish editor. Their children are observations, never editable steps.
export function queueChildren(data, step, meta, lines, shared = sharedPrerequisites(data)) {
    const result = requirements(data, stepRequirements(step, meta), shared);
    const image = meta?.bankStockIds?.[0] || meta?.trains?.[0] || meta?.category;
    if (meta?.category === 'Quests') result.push(questRow(data, step.task));
    const rules = [step.finish, ...step.finish.anyOf || []].flatMap(rule => rule.type === 'melee-levels'
        ? Object.entries(rule.levels).map(([skill, level]) => ({ type:'level', skill, level })) : [rule]);
    for (const [index, line] of lines.entries()) {
        const rule = rules[index];
        if (rule?.type === 'bank-stock' && known(line.value)) {
            const name = meta?.bankStockItem || meta?.stockTargetItem || 'items';
            result.push(goal('Bank ' + name, image, line.value, line.max, 'banked'));
            const skill = meta?.trains?.[0] || meta?.category;
            result.push(icon(skill || 'Remaining', skill || image, fmt(line.max - line.value) + ' remaining'));
        } else if (rule?.type === 'level') {
            result.push(skillGoal(data.observed, rule.skill, rule.level));
        } else if (meta?.category !== 'Quests') {
            result.push(icon('Finish condition', line.item || image, line.detail || line.label));
        }
    }
    return result;
}

export function magicTarget(step) {
    if (step?.task === 'train-magic' && step.finish.type === 'level' && step.finish.skill === 'Magic')
        return step.finish.level;
}

// Only a confirmed observation can complete a milestone. Supply projections stay inside their parent.
export function completed(title, image, label = 'Completed') {
    return { title, image, label, value:1, max:1, percent:'100%', state:'Completed' };
}

export function activeAction(history) {
    const row = history?.rows?.find(item => item.state === 'Running');
    return row && (activeAction({rows:row.children}) || row.title);
}

export function historyChildren(history, status, data) {
    const active = ({running:'Running',paused:'Paused',blocked:'Blocked'})[status];
    const render = row => {
        const meta = data?.catalog.find(m => m.journal && (row.task ? m.id === row.task : m.label === row.title));
        const journal = meta && questRow(data, meta.id).status;
        const details = row.children?.length ? {children:row.children.map(render)} : {};
        const saved = {parent:row.parent, ...details};
        if (!row.state || journal === 'Complete')
            return { ...completed(row.title, row.image, row.count ? fmt(row.count) + ' ' + row.unit : 'Completed'), ...saved };
        // Older plans closed the parent when a child started. Never treat that as a planner waiver.
        const current = row.state === 'Running' && active;
        const fallback = journal === 'In progress' || row.state === 'In progress' ? 'In progress' : 'Planned';
        return {title:row.title, image:row.image, ...saved, status:current || fallback};
    };
    return (history?.rows || []).map(render);
}

function usesLawProduction(target, rules) {
    const unlock = teleportById('camelot').magicLevel;
    return rules.members && target > unlock && Math.ceil((skillXpForLevel(target) - skillXpForLevel(unlock)) /
        Math.max(1, 55.5 * rules.rate)) >= lawBatch;
}

export function magicStages(data, bank, pack, worn, magicRules = magicTrainingRules()) {
    const { plan, observed } = data;
    const target = magicTarget(plan.steps[plan.index]);
    if (!target) return [];
    const history = plan.history?.[plan.index];
    const recorded = historyChildren(history, plan.status, data);
    const verified = title => recorded.some(r => r.title === title && r.state === 'Completed');
    const levels = observed?.levels || {};
    const magic = levels.Magic, rc = levels.Runecraft;
    const xp = observed?.experience?.Magic;
    const unlock = teleportById('camelot').magicLevel;
    const skills = Object.keys(levels).map(name => ({ name, level:levels[name], baseLevel:levels[name],
        experience:observed.experience?.[name] }));
    const state = { skills, magicRules, questJournal:observed?.quests, bank:{ isOpen:true, items:bank?.items },
        inventory:pack?.items, equipment:worn?.items };
    const knownStock = Array.isArray(bank?.items) && pack?.availability === 'live' && Array.isArray(pack.items)
        && worn?.availability === 'live' && Array.isArray(worn.items);
    const canPlan = knownStock && magic > 0 && known(xp) && rc > 0 && known(observed?.experience?.Runecraft);
    const owns = id => knownStock ? itemCount(bank.items, id) + itemCount(pack.items, id) : undefined;
    const next = canPlan && magic < target && !plan.work?.inserted ? nextMagicStep(state, target) : {};
    const potential = magicRules.members && target > unlock;
    const start = Math.max(xp, skillXpForLevel(unlock));
    const projected = { ...state, skills:skills.map(s => s.name === 'Magic' ? { ...s, experience:start } : s) };
    const demand = potential && canPlan ? camelotDemand(projected, target) : undefined;
    const laws = owns(RUNE.law);
    const longGoal = usesLawProduction(target, magicRules);
    const camelot = longGoal || potential && (laws || demand?.canCraft);
    const end = camelot ? unlock : target;
    const stages = [];
    const add = (key, row, children) => stages.push({key, ...row, children, state:row.state || 'Planned'});
    const supplies = [];
    if (next.kind === 'quest') supplies.push(questRow(data,'rune-mysteries'));
    if (next.kind === 'drops') {
        const rune = next.target === 'air-talisman' ? 'air' : 'mind';
        supplies.push(icon('Get the ' + rune + ' talisman', strikeRunes[rune].talisman, 'Planned'));
    }
    if (next.kind === 'mine') supplies.push(goal('Mine rune essence', runeEssence, owns(runeEssence), next.target, 'essence'));
    if (next.kind === 'craft') supplies.push(icon('Craft ' + next.rune + ' runes', strikeRunes[next.rune].rune,
        'Forecast · ' + fmt(next.essence) + ' essence for the next load'));
    if (next.kind === 'buy-staff') supplies.push(goal('Staff of air · coins available', airStaff, owns(995), staffPrice, 'coins'));
    if (next.kind === 'equip-staff') supplies.push(icon('Equip air staff', next.id, 'Planned'));
    if (next.kind === 'teleport' && next.spell !== 'camelot') {
        const spell = teleportById(next.spell);
        const ready = Math.min(...castCost(state, next.spell).map(r => Math.floor(owns(r.obj) / r.count)));
        supplies.push(icon(spell.label, 'Magic', fmt(ready) + ' casts available'));
    }
    if (next.kind === 'ready') {
        const costs = windStrikeCosts(state);
        supplies.push(icon('Wind Strike', RUNE.air, fmt(Math.min(...costs.map(r => owns(r.obj)))) + ' casts available'));
    }
    const casts = [];
    if (magic < end && known(xp)) {
        let from = magic, previous = 0;
        const milestones = ['varrock', 'lumbridge', 'falador'].map(id => teleportById(id).magicLevel);
        for (const level of [...milestones, end]) {
            if (level <= from || level > end) continue;
            const total = strikesLeft(state, level);
            casts.push(icon('Magic ' + from + ' → ' + level, RUNE.air, '≈' + fmt(total - previous) + ' Wind Strikes'));
            previous = total;
            from = level;
        }
    }
    const quests = ['death-plateau','troll-stronghold'].map(task => questRow(data,task));
    const questNames = quests.map(q => q.title);
    const first = [], access = [], training = [], stock = [], final = [];
    for (const row of recorded) {
        if (row.title === 'Magic ' + end || camelot && row.title === 'Runecraft ' + lawLevel) continue;
        if (longGoal && questNames.includes(row.title)) continue;
        if (camelot && row.title === 'Stock Law runes') continue;
        if (camelot && (row.title === 'Craft Law runes' || row.parent === 'laws')) stock.push(row);
        else if (longGoal && row.parent === 'runecraft') training.push(row);
        else if (longGoal && row.parent === 'law-quests') access.push(row);
        else first.push(row);
    }
    const runeQuest = questRow(data, 'rune-mysteries');
    if (runeQuest.status === 'Complete' && !verified(runeQuest.title)) first.unshift(completed(runeQuest.title,'Quests'));
    const reached = magic >= end || verified('Magic ' + end);
    const skill = (name, level, done) => done ? completed(name + ' ' + level, name) : skillGoal(observed, name, level);
    const lawWork = reached && camelot && next.kind !== 'ready';
    const preparing = lawWork ? (next.kind === 'law-quest' ? access :
        longGoal && rc < lawLevel && !laws ? training : stock) : first;
    for (const supply of supplies) {
        if (!recorded.some(r => r.status === 'Running' && r.title.toLowerCase() === supply.title.toLowerCase()))
            preparing.push(supply);
    }
    const firstRow = skill('Magic', end, reached);
    add('strike', { ...firstRow, title:'Train Magic to ' + end }, [...first, ...casts]);
    if (!camelot) return stages;
    if (longGoal) {
        const done = quests.map(q => q.status === 'Complete' || verified(q.title));
        const count = done.filter(Boolean).length;
        const journal = quests.every((q,i) => done[i] || q.status !== 'No reading');
        const agility = data.catalog.find(a => a.id === 'troll-stronghold')?.requirements?.find(r => r.skill === 'Agility');
        const needsAgility = agility && !done[1] && levels.Agility < agility.level;
        quests.forEach((q,i) => {
            if (i && needsAgility) access.push(skillGoal(observed, agility.skill, agility.level));
            const saved = recorded.find(row => row.title === q.title && ['Running','Paused','Blocked'].includes(row.status)) ||
                recorded.find(row => row.title === q.title && row.children?.length) ||
                recorded.find(row => row.title === q.title);
            access.push(done[i] ? { ...completed(q.title,q.image), children:saved?.children } :
                saved || { ...q, status:q.status === 'Pending' ? 'Planned' : q.status });
        });
        if (next.kind === 'reclaim-law') access.push(icon('Reclaim Law talisman',lawTalisman,'Planned'));
        const supplied = verified('Stock Law runes') || demand && !demand.laws.inputs;
        // Only waive prerequisites when the planner sees no production deficit or
        // confirms crafting access. An ongoing quest takes precedence over projections.
        const active = access.some(row => ['Running','Paused','Blocked'].includes(row.status));
        const skipQuests = !active && demand && (!demand.laws.inputs || demand.canCraft);
        const skipped = title => ({title,image:lawTalisman,state:'No longer required',detail:'Supplies available'});
        add('law-quests', count === 2 ? completed('Unlock Law runes',lawTalisman) :
            skipQuests ? skipped('Unlock Law runes') :
            goal('Unlock Law runes',lawTalisman,journal ? count : undefined,2,'quests complete'), access);
        const trained = rc >= lawLevel || verified('Runecraft ' + lawLevel);
        const title = 'Train Runecraft to ' + lawLevel;
        if (!trained && !supplied && canPlan) {
            if (!training.some(r => r.title === 'Mine rune essence'))
                training.push(goal('Rune essence available', runeEssence, owns(runeEssence), airEssenceForTraining(state), 'essence'));
            training.push(icon('Craft Air runes', RUNE.air, 'Forecast · Runecraft ' + rc + ' → ' + lawLevel));
        }
        add('runecraft', trained ? completed(title,'Runecraft') : demand && !demand.laws.inputs ? skipped(title) :
            { ...skillGoal(observed,'Runecraft',lawLevel), title }, training);
    }
    if (demand) {
        if (demand.laws.inputs) {
            stock.push(goal('Rune essence available',runeEssence,owns(runeEssence),demand.laws.inputs,'essence'));
            stock.push(icon('Visit the Law altar',RUNE.law,'Forecast · ' + fmt(demand.laws.trips) + ' trips remaining'));
        }
        final.push(goal('Law runes available', RUNE.law, laws, demand.casts, 'Law runes'));
        if (demand.worn || demand.staff || demand.buy)
            final.push({ title:'Equip air staff', image:demand.staff || airStaff, status:demand.worn ? 'Equipped' : 'Planned' });
        else final.push(goal('Air runes available',RUNE.air,owns(RUNE.air),demand.casts * 5,'Air runes'));
        final.push(icon('Camelot Teleport','Magic','≈' + fmt(demand.casts) + ' casts'));
    }
    const stocked = verified('Stock Law runes') || demand && !demand.laws.inputs;
    add('laws', stocked ? completed('Stock Law runes',RUNE.law) :
        goal('Stock Law runes',RUNE.law,laws,demand?.casts,'Law runes'),stock);
    add('camelot', { ...skill('Magic',target,magic >= target), title:'Cast Camelot Teleport to Magic ' + target },final);
    return stages;
}

// Count distinct consumers across the whole saved plan, including its finished prefix.
// A repeated declaration on a single step is still just one consumer.
export function sharedPrerequisites(data, rules = magicTrainingRules()) {
    const shared = new Map();
    const providers = new Set();
    for (const [index, step] of (data.plan?.steps || []).entries()) {
        const meta = data.catalog.find(entry => entry.id === step.task);
        function need(rule, objective) {
            const key = requirementKey(rule);
            if (!key) return;
            if (!shared.has(key)) shared.set(key, {key, rule, first:index, consumers:new Set(), indexes:new Set(),
                provided:providers.has(key)});
            const entry = shared.get(key);
            entry.consumers.add(index + ':' + objective);
            entry.indexes.add(index);
        }
        for (const rule of stepRequirements(step, meta)) need(rule, 'activity');
        const target = magicTarget(step);
        if (target) {
            // The same mining unlock supplies strike runes, Runecraft training and Law batches.
            const essence = {type:'quest',task:'rune-mysteries'};
            need(essence, 'activity');
            if (usesLawProduction(target, rules)) {
                need(essence, 'runecraft');
                need(essence, 'laws');
            }
        }
        if (meta?.category === 'Quests' && step.finish.type === 'complete') providers.add('quest:' + step.task);
        if (step.finish.type === 'level' && !step.finish.anyOf?.length) providers.add(requirementKey(step.finish));
    }
    for (const [key, entry] of shared) {
        if (entry.consumers.size < 2) shared.delete(key);
    }
    return shared;
}

function prerequisiteRow(data, entry, status, verified) {
    const { plan, observed } = data;
    const { rule, key, indexes } = entry;
    const quest = rule.type === 'quest';
    const child = quest ? questRow(data,rule.task) : skillGoal(observed,rule.skill,rule.level);
    const mining = rule.task === 'rune-mysteries';
    const title = mining ? 'Unlock rune essence mining' : quest ? 'Complete ' + child.title :
        'Train ' + rule.skill + ' to ' + rule.level;
    const image = mining ? runeEssence : child.image;
    const done = verified.has(child.title) ||
        (quest ? child.status === 'Complete' : observed?.levels?.[rule.skill] >= rule.level || child.value >= child.max);
    if (done) return {key, ...completed(title,image), children:[completed(child.title,child.image)]};
    const work = plan.work;
    const running = indexes.has(plan.index) && (work?.inserted &&
        (quest ? work.task === rule.task : requirementKey(work.finish) === key) ||
        plan.history?.[plan.index]?.rows?.some(r => r.state === 'Running' && r.title === child.title));
    const state = running ? status : 'Planned';
    if (quest && running) child.status = status;
    if (child.status === 'Pending') child.status = 'Planned';
    const progress = quest ? {detail:child.status === state ? undefined : child.status} : child;
    return {key, ...progress, title, image, state, children:[child]};
}

// Keep saved step indexes for editing. Only the runner's advanced prefix or recorded
// finish is proof of a completed activity, even when current inventory has changed.
export function planMilestones(data, stages, conditionLabel, shared = sharedPrerequisites(data)) {
    const { plan } = data;
    if (!plan) return [];
    const status = ({running:'Running',paused:'Paused',blocked:'Blocked'})[plan.status] || 'Planned';
    const rows = [], promoted = new Map();
    const histories = plan.steps.map((_, i) => historyChildren(plan.history?.[i], i === plan.index ? plan.status : 'complete', data));
    const saved = histories.flat();
    const verified = new Set(saved.filter(row => row.state === 'Completed').map(row => row.title));
    for (const entry of shared.values()) {
        const row = prerequisiteRow(data,entry,status,verified);
        const child = row.children[0];
        const nested = saved.filter(item => item.title === child.title).flatMap(item => item.children || []);
        if (nested.length) child.children = nested;
        promoted.set(entry.key,row);
    }
    for (const [index,step] of plan.steps.entries()) {
        const meta = data.catalog.find(a => a.id === step.task);
        const title = meta?.label || step.task;
        const history = plan.history?.[index];
        const current = index === plan.index;
        const moved = new Set();
        for (const entry of shared.values()) {
            const row = promoted.get(entry.key);
            if (entry.first === index && !entry.provided) rows.push(row);
            if (entry.indexes.has(index)) moved.add(row.children[0].title);
        }
        const local = row => !moved.has(row.title);
        const children = histories[index].filter(local);
        const proof = history?.finish || (plan.lastFinished?.stepIndex === index ? plan.lastFinished : undefined);
        const past = index < plan.index;
        const count = history?.completions || (past ? 1 : 0);
        if (past || count) {
            const finish = proof?.finish || step.finish;
            const detail = conditionLabel(finish, meta?.bankStockItem);
            const achieved = finish.type === 'bank-stock' && known(proof?.observed) ?
                fmt(proof.observed) + ' banked at completion' : detail;
            const label = plan.repeat ? fmt(count) + (count === 1 ? ' completion' : ' completions') : 'Completed';
            rows.push({ ...completed(title,meta?.category,label), key:'done-' + index, meta,
                children:[completed(achieved,meta?.bankStockIds?.[0] || meta?.category), ...children.filter(r => r.status !== 'Running')] });
        }
        if (!current || plan.status === 'complete') continue;
        const inserted = plan.work?.inserted && data.catalog.find(a => a.id === plan.work.task);
        const promotedWork = plan.work?.inserted && ['quest:' + plan.work.task, requirementKey(plan.work.finish)]
            .some(key => shared.get(key)?.indexes.has(index) && !shared.get(key).provided);
        const live = inserted && !promotedWork && !children.some(r => r.title === inserted.label) && { title:inserted.label, image:inserted.trains?.[0] || inserted.category, status };
        if (stages.length) {
            stages = stages.map(stage => ({...stage, children:stage.children.filter(local)}));
            if (live) (stages.find(s => s.state === 'Planned') || stages[0]).children.unshift(live);
            for (const stage of stages) {
                if (stage.state !== 'Completed' && status !== 'Planned' && stage.children.some(c => c.status === status)) stage.state = status;
            }
            rows.push(...stages);
        } else {
            const required = requirements(data, stepRequirements(step, meta), shared);
            for (const child of required) {
                if (children.some(r => r.title === child.title) || child.title === live?.title) continue;
                children.push(child.status === 'Complete' ? completed(child.title,child.image) : child);
            }
            if (live) children.unshift(live);
            if (!children.length) children.push(icon('Finish condition', meta?.category, conditionLabel(step.finish,meta?.bankStockItem)));
            const objective = step.finish.type === 'bank-stock' ? 'Bank ' + fmt(step.finish.quantity) + ' ' + (meta?.bankStockItem || 'items') :
                step.finish.type === 'level' ? 'Train ' + step.finish.skill + ' to ' + step.finish.level :
                step.finish.type === 'complete' ? title : conditionLabel(step.finish, meta?.bankStockItem);
            rows.push({ key:'active-' + index, title:objective, meta, state:promotedWork ? 'Planned' : status,
                detail:promotedWork ? undefined : plan.work?.reason, children });
        }
    }
    return rows;
}
