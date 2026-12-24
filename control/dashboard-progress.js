import { questMilestones, questStages } from './quest-progress';
import { skillXpForLevel } from '../sdk/production';
import { supplyFinishRules } from './dashboard-supply-finish';

const known = Number.isFinite;
const fmt = n => n.toLocaleString('en-US');
const time = ms => {
    const minutes = Math.floor(ms / 60000);
    return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' :
        minutes ? minutes + ' min' : Math.floor(ms / 1000) + 's';
};
const itemName = meta => meta?.bankStockItem ?? meta?.stockTargetItem;
const rules = step => [step.finish, ...step.finish.anyOf || []];
const stock = (bank, ids) => bank?.items && ids?.length ?
    bank.items.reduce((n, item) => n + (ids.includes(item.id) ? item.count : 0), 0) : undefined;

export function needsBank(step, meta) {
    return !!step.options?.finishOnEssenceExhausted || rules(step).some(r => r.type === 'essence-exhausted' || r.type === 'alch-supplies-exhausted' ||
        (meta?.bankStockIds?.length && ['bank-stock', 'forever'].includes(r.type)));
}

// Both views consume these same readings. Unknown observations never become zero.
export function progressLines(data, index, bank, conditionLabel) {
    const { plan, observed, sharkBank } = data;
    const step = plan.steps[index], current = index === plan.index;
    const catalog = new Map((data.catalog || []).map(row => [row.id, row]));
    const meta = catalog.get(step.task), name = itemName(meta), ids = meta?.bankStockIds;
    const count = stock(bank, ids);
    const run = current && plan.progress;
    const lines = [];
    const add = (label, compact, value, max, detail, item, at) => {
        const measurable = known(value) && known(max) && max > 0;
        const bounded = measurable ? Math.min(max, Math.max(0, value)) : undefined;
        lines.push({ label, compact: compact || label, value: bounded, max, detail, item, at,
            percent: measurable ? (bounded / max * 100).toFixed(1) + '%' : undefined });
    };

    function skillGoal(skill, target) {
        const level = observed?.levels?.[skill], xp = observed?.experience?.[skill];
        const goal = skillXpForLevel(target);
        if (known(xp) && goal > 0) {
            const text = skill + ' ' + (known(level) ? level + ' → ' : '') + target;
            add(text, text, xp, goal, fmt(xp) + ' / ' + fmt(goal) + ' XP', null, observed.at);
        } else if (known(level)) {
            add(level + ' / ' + target + ' ' + skill, skill + ' ' + level + '/' + target, level, target, 'Level progress');
        } else add(skill + ' ' + target + ' · No reading');
    }

    function supply(rule) {
        const { item, supply } = supplyFinishRules[rule.type];
        const low = rule.quantity ?? 0;
        const banked = item === 385 ? sharkBank?.count : stock(bank, [item]);
        const at = item === 385 ? sharkBank?.at : bank?.at;
        if (!current) return add(conditionLabel(rule), null, null, null, null, item);
        if (!known(banked)) return add(conditionLabel(rule) + ' · No reading', null, null, null, null, item);
        const pack = observed?.carried?.[item];
        const remaining = banked + (known(pack) ? pack : 0);
        const previous = plan.lastFinished;
        // The immediately preceding verified deposit is a better baseline than the requested amount.
        const verified = current && previous?.finish?.type === 'bank-stock' && previous.items?.includes(item)
            && known(previous.observed) ? previous.observed : undefined;
        const producer = plan.steps.slice(0, index).reverse().find(s =>
            catalog.get(s.task)?.bankStockIds?.includes(item) && s.finish.type === 'bank-stock');
        const start = verified ?? producer?.finish.quantity;
        const range = start > low ? start - low : undefined;
        const stockLabel = fmt(remaining) + ' ' + supply.toLowerCase() + (known(pack) ? ' left' : ' banked');
        // Future consumption starts after the preceding production step.
        // Today's stock belongs on the active step only.
        add(stockLabel, fmt(remaining) + ' ' + (item === 385 ? 'sharks' : 'essence') +
            (known(pack) ? '' : ' banked') + ' → ' + fmt(low), range && start - remaining, range, null, item, at);
        if (known(pack)) lines.at(-1).carriedAt = observed.at;
    }

    function quest() {
        const evidence = plan.questEvidence?.[meta.journal];
        const observedStatus = observed?.quests?.[meta.journal];
        const status = evidence?.includes('complete') ? 'complete' :
            observedStatus || (evidence?.length ? 'in-progress' : undefined);
        const completed = new Set(), required = new Set();
        for (const rule of [...meta.requirements || [], ...step.requirements || []]) {
            const id = rule.type === 'quest' ? rule.task : rule.skill + ' ' + rule.level;
            required.add(id);
            if (rule.type === 'quest' ? observed?.quests?.[catalog.get(rule.task)?.journal] === 'complete'
                : observed?.levels?.[rule.skill] >= rule.level) completed.add(id);
        }
        const label = { 'not-started':'Not started', 'in-progress':'In progress', complete:'Complete' }[status] || 'Awaiting journal';
        const milestones = questMilestones(meta.journal,status,plan.questEvidence).map(entry => entry.title);
        const route = questStages(meta.journal,status,plan.questEvidence);
        const detail = [required.size && observed && completed.size + '/' + required.size + ' prerequisites met',
            route.summary || milestones.length && 'Verified · ' + milestones.at(-1)].filter(Boolean).join(' · ');
        const text = route.summary ? '' : milestones.length ? milestones.length + ' milestone' + (milestones.length === 1 ? '' : 's') : '';
        add('Quest · ' + label, [label, text || detail].filter(Boolean).join(' · '), null, null,
            [text, detail].filter(Boolean).join(' · '));
        if (current) lines.at(-1).milestones = milestones;
    }

    for (const rule of rules(step)) {
        switch (rule.type) {
            case 'bank-stock': {
                const item = name || 'banked';
                const text = known(count) ? fmt(count) + ' / ' + fmt(rule.quantity) + ' ' + (current ? item : 'banked')
                    : conditionLabel(rule, name) + ' · No reading';
                add(text, known(count) ? fmt(count) + '/' + fmt(rule.quantity) + ' ' + item : text,
                    count, rule.quantity, null, current && ids?.[0], bank?.at);
                break;
            }
            case 'alch-supplies-exhausted': {
                for (const [item, label] of [[855, 'Yew longbows'], [561, 'Nature runes']]) {
                    const banked = current ? stock(bank, [item]) : undefined;
                    const pack = current ? observed?.carried?.[item] : undefined;
                    const total = known(banked) && known(pack) ? banked + pack : undefined;
                    const detail = known(total) ? fmt(total) + ' ' + label.toLowerCase() + ' left' :
                        known(banked) ? fmt(banked) + ' ' + label.toLowerCase() + ' banked' : label + ' · No reading';
                    add(detail, detail, null, null, null, current && item, bank?.at);
                }
                break;
            }
            case 'shark-stock-low':
            case 'essence-exhausted': supply(rule); break;
            case 'level': skillGoal(rule.skill, rule.level); break;
            case 'melee-levels':
                for (const [skill, level] of Object.entries(rule.levels)) skillGoal(skill, level);
                break;
            case 'minutes': {
                const elapsed = current ? plan.elapsedMs : undefined;
                const label = known(elapsed) ? time(elapsed) + ' / ' + fmt(rule.minutes) + ' min' : conditionLabel(rule);
                add(label, null, elapsed, rule.minutes * 60000);
                break;
            }
            case 'forever': {
                const bankLabel = known(count) ? (name ? name + ' · ' : '') + fmt(count) + ' banked' : '';
                const total = run?.produced ?? run?.xp;
                const unit = known(run?.produced) ? name || 'items' : 'XP';
                const rate = run?.elapsed >= 60000 && known(total) ? fmt(Math.round(total * 3600000 / run.elapsed)) + '/h' : '';
                const amount = known(total) ? '+' + fmt(total) + ' ' + unit : '';
                const summary = [amount, rate, run && time(run.elapsed)].filter(Boolean).join(' · ');
                add([bankLabel, 'Until stopped'].filter(Boolean).join(' · '), summary || bankLabel || 'Until stopped',
                    null, null, summary && 'This run · ' + summary, current && ids?.[0], bank?.at);
                break;
            }
            default:
                if (meta?.category === 'Quests') quest();
                else add(conditionLabel(rule, name));
        }
    }
    if (step.options?.finishOnEssenceExhausted && !rules(step).some(r => r.type === 'essence-exhausted'))
        supply({ type: 'essence-exhausted' });
    return lines;
}

export function cycleLabel(data) {
    const { repeat, cycles = 0, steps, index, repeatElapsedMs } = data.plan;
    if (!repeat || !steps[index]) return '';
    const last = repeat.type === 'cycles' && cycles + 1 >= repeat.cycles;
    const next = steps[index + 1] ?? (!last && steps[0]);
    const target = repeat.type === 'cycles' ? ' of ' + repeat.cycles :
        repeat.type === 'minutes' ? ' · ' + time(repeatElapsedMs ?? 0) + ' / ' + repeat.minutes + ' min' :
        repeat.type === 'level' ? ' · ' + repeat.skill + ' ' + repeat.level : '';
    const nextName = next && (data.catalog.find(a => a.id === next.task)?.label || next.task);
    return 'Cycle ' + (cycles + 1) + target + (nextName ? ' · Next · ' + nextName : ' · Final step');
}
