import { skillXpForLevel } from '../sdk/production';
import { airEssenceForTraining, airStaff, camelotDemand, castCost, lawBatch, lawLevel, lawTalisman, nextMagicStep,
    strikesLeft, staffPrice, magicTrainingRules } from '../sdk/magic-training';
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

function requirements(data, rules) {
    const seen = new Set(), children = [];
    for (const rule of rules) {
        const key = rule.type === 'quest' ? rule.task : rule.skill + rule.level;
        if (seen.has(key)) continue;
        seen.add(key);
        if (rule.type === 'quest') children.push(questRow(data, rule.task));
        if (rule.type === 'level') children.push(skillGoal(data.observed, rule.skill, rule.level));
    }
    return children;
}

// Authored steps retain their own finish editor. Their children are observations, never editable steps.
export function queueChildren(data, step, meta, lines) {
    const result = requirements(data, [...meta?.requirements || [], ...step.requirements || []]);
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

// No commands or plan mutations. These projections use snapshot quantities and are discarded
// on refresh. A missing pack, bank or equipment reading cannot prove a shortage.
export function magicStages(data, bank, pack, worn, magicRules = magicTrainingRules()) {
    const { plan, observed } = data;
    const target = magicTarget(plan.steps[plan.index]);
    const magic = observed?.levels?.Magic, rc = observed?.levels?.Runecraft;
    const xp = observed?.experience?.Magic;
    if (!target || !known(magic) || magic < 1 || !known(xp) || magic >= target || plan.work?.inserted) return [];
    const levels = observed.levels;
    const skills = Object.keys(levels).map(name => ({ name, level:levels[name], baseLevel:levels[name],
        experience:observed.experience[name] }));
    const state = { skills, magicRules, questJournal:observed.quests, bank:{ isOpen:true, items:bank?.items },
        inventory:pack?.items, equipment:worn?.items };
    const stockKnown = Array.isArray(bank?.items) && pack?.availability === 'live' && Array.isArray(pack.items)
        && worn?.availability === 'live' && Array.isArray(worn.items);
    const owns = id => stockKnown ? itemCount(state.bank.items, id) + itemCount(state.inventory, id) : undefined;
    const stages = [];
    function add(key, row, children) {
        stages.push({ key, ...row, children });
    }
    const { members } = magicRules;
    const camelot = teleportById('camelot');
    const unlock = camelot.magicLevel;
    const canPlan = stockKnown && known(rc) && rc > 0 && known(observed.experience.Runecraft);
    if (!canPlan) return [];
    const next = nextMagicStep(state, target);
    if (next.kind === 'quest') {
        const child = questRow(data, 'rune-mysteries');
        add('quest', icon('Unlock rune essence', 'Quests', child.title), [child]);
    }
    if (next.kind === 'drops') {
        const rune = next.target === 'air-talisman' ? 'air' : 'mind';
        const id = strikeRunes[rune].talisman;
        add('talisman', goal('Get the ' + rune + ' talisman', id, owns(id), 1, 'owned'),
            [icon('Runecraft', 'Runecraft', 'Required for ' + rune + ' runes')]);
    }
    if (next.kind === 'mine') {
        add('mine', goal('Mine rune essence', runeEssence, owns(runeEssence), next.target, 'essence'),
            [icon('Bank', 'bank', fmt(itemCount(bank.items, runeEssence)) + ' banked'),
                icon('Backpack', 'inventory', fmt(itemCount(pack.items, runeEssence)) + ' carried')]);
    }
    if (next.kind === 'craft') {
        const id = strikeRunes[next.rune].rune;
        add('craft', icon('Craft ' + next.rune + ' runes', id, fmt(next.essence) + ' essence this trip'),
            [icon('Rune essence', runeEssence, fmt(owns(runeEssence)) + ' available'),
                icon('Runecraft', 'Runecraft', 'Level ' + rc)]);
    }
    if (next.kind === 'teleport' && next.spell !== 'camelot') {
        const spell = teleportById(next.spell);
        const costs = castCost(state, spell.id);
        const ready = Math.min(...costs.map(r => Math.floor(owns(r.obj) / r.count)));
        add(spell.id, icon(spell.label, 'Magic', fmt(ready) + ' casts available'), costs.map(r =>
            icon('Rune cost', r.obj, r.count + ' per cast · ' + fmt(owns(r.obj)) + ' available')));
    }
    // Project the long goal from the Camelot unlock, never charge pre-unlock XP to Camelot.
    const start = Math.max(xp, skillXpForLevel(unlock));
    const projected = { ...state, skills:skills.map(s => s.name === 'Magic' ? { ...s, experience:start } : s) };
    const demand = members && target > unlock ? camelotDemand(projected, target) : undefined;
    const laws = owns(RUNE.law);
    const needsLaws = demand?.laws.inputs > 0;
    const longGoal = needsLaws && (demand.casts >= lawBatch || demand.canCraft ||
        rc >= lawLevel && observed.quests?.[191] === 'complete');
    const camelotPlanned = demand && (longGoal || laws || demand.canCraft);
    const firstGoal = camelotPlanned ? unlock : target;
    if (magic < firstGoal && next.kind !== 'teleport') {
        const end = firstGoal;
        const casts = [];
        let from = magic, previous = 0;
        const milestones = ['varrock', 'lumbridge', 'falador'].map(id => teleportById(id).magicLevel);
        for (const level of [...milestones, end]) {
            if (level <= from || level > end) continue;
            const total = strikesLeft(state, level);
            casts.push(icon('Magic ' + from + ' → ' + level, RUNE.air, '≈' + fmt(total - previous) + ' Wind Strikes'));
            previous = total;
            from = level;
        }
        add('strike', goal('Cast Wind Strike to Magic ' + end, RUNE.air, xp, skillXpForLevel(end), 'XP'), casts);
    }
    if (next.kind === 'ready' && magic >= firstGoal) {
        const pairs = Math.min(owns(RUNE.air), owns(RUNE.mind));
        add('strike', icon('Cast Wind Strike', RUNE.air, fmt(pairs) + ' casts available'),
            [goal('Air runes', RUNE.air, owns(RUNE.air), pairs, 'Air runes'),
                goal('Mind runes', RUNE.mind, owns(RUNE.mind), pairs, 'Mind runes')]);
    }
    if (!camelotPlanned) return stages;

    if (longGoal && !owns(lawTalisman)) {
        const quests = ['death-plateau','troll-stronghold'].map(task => questRow(data, task));
        if (quests[1].status === 'Complete') {
            add('reclaim', goal('Reclaim Law talisman', lawTalisman, 0, 1, 'owned'), [quests[1]]);
        } else {
            const knownJournal = quests.every(q => q.status !== 'No reading');
            const count = knownJournal ? quests.filter(q => q.status === 'Complete').length : undefined;
            const pending = quests.find(q => q.status === 'Pending');
            const agility = data.catalog.find(a => a.id === 'troll-stronghold')?.requirements?.find(r => r.skill === 'Agility');
            const needsAgility = agility && !(levels.Agility >= agility.level);
            if (knownJournal && pending && (!needsAgility || pending === quests[0]) &&
                !quests.some(q => q.status === 'In progress')) pending.status = 'Up next';
            if (needsAgility) quests.splice(1, 0, skillGoal(observed, agility.skill, agility.level));
            add('law-quests', goal('Unlock Law runes', lawTalisman, count, 2, 'quests complete'), quests);
        }
    }
    if (longGoal && rc < lawLevel) {
        add('runecraft', { ...skillGoal(observed, 'Runecraft', lawLevel), title:'Train Runecraft to ' + lawLevel },
            [goal('Mine rune essence', runeEssence, owns(runeEssence), airEssenceForTraining(state), 'essence'),
                icon('Craft Air runes', RUNE.air, 'Runecraft ' + rc + ' → ' + lawLevel)]);
    }
    if (demand.buy) {
        add('staff', goal('Buy a staff of air', airStaff, 0, 1, 'staff purchased'),
            [goal('Coins available', 995, owns(995), staffPrice, 'coins'), { title:'Purchase staff', image:airStaff, status:'Pending' }]);
    }
    if (longGoal) {
        add('laws', goal('Craft and bank Law runes', RUNE.law, laws, demand.casts, 'Law runes'),
            [goal('Rune essence', runeEssence, owns(runeEssence), demand.laws.inputs, 'essence'),
                icon('Visit the Law altar', RUNE.law, fmt(demand.laws.trips) + ' trips remaining')]);
    }
    const children = [];
    if (magic < unlock) children.push(skillGoal(observed, 'Magic', unlock));
    children.push(goal('Stock Law runes', RUNE.law, laws, demand.casts, 'Law runes'));
    if (demand.worn || demand.staff || demand.buy)
        children.push({ title:'Equip air staff', image:demand.staff || airStaff, status:demand.worn ? 'Complete' : 'Pending' });
    else children.push(goal('Stock Air runes', RUNE.air, owns(RUNE.air), demand.casts * 5, 'Air runes'));
    children.push(icon('Camelot Teleport', 'Magic', '≈' + fmt(demand.casts) + ' casts'));
    add('camelot', goal('Cast Camelot Teleport to Magic ' + target, 'Magic', xp, skillXpForLevel(target), 'XP'), children);
    return stages;
}
