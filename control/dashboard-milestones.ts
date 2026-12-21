import type { BotWorldState } from '../sdk/types';
import type { Plan, PlanFinishRecord } from './dashboard-plan-runner';
import { activity, isActivity } from './dashboard-task-catalog';
import { camelotCasts, lawLevel, magicTrainingRules } from '../sdk/magic-training';
import { RUNE } from '../sdk/navgrid/teleports';
import { itemCount } from '../sdk/item-requirements';
import { runeMysteriesJournal } from '../sdk/strike-runes';

type Parent = 'strike' | 'runecraft' | 'laws' | 'law-quests';
type Row = { parent?: Parent; title: string; image?: string | number; count?: number; unit?: string; at: number; state?: 'Running' | 'No longer required' };
export type StepHistory = {
    rows: Row[];
    finish?: PlanFinishRecord;
    completions?: number;
    parent?: Parent;
    cursor?: { run: string; id: number };
};
export type HistoryReader = {
    previous(bot: string, task: string): string | undefined;
    events(run: string, after: number): { id: number; at: number; data: string }[];
};

export function historyFor(plan: Plan) {
    return (plan.history ??= {})[plan.index] ??= { rows: [] };
}

function put(history: StepHistory, row: Row) {
    const existing = history.rows.find(item => item.title === row.title && item.state === row.state && item.parent === row.parent);
    if (existing) {
        if (!row.count) return false;
        existing.count = (existing.count ?? 0) + row.count;
        existing.at = row.at;
    } else history.rows.push(row);
    return true;
}

export function observeMilestones(plan: Plan, state: BotWorldState) {
    const step = plan.steps[plan.index];
    if (!step || !state.inGame || !state.player || state.player.isDead) return false;
    let changed = false;
    const goals = [...activity(step.task)?.requirements ?? [], ...step.requirements ?? []];
    if (step.task === 'train-magic' && step.finish.type === 'level') {
        if (state.questJournal?.[runeMysteriesJournal] === 'complete') goals.push({ type:'quest', task:'rune-mysteries' });
        if (step.finish.level > 45) goals.push({ type:'level', skill:'Magic', level:45 },
            { type:'quest', task:'death-plateau' }, { type:'quest', task:'troll-stronghold' },
            { type:'level', skill:'Runecraft', level:lawLevel });
        const magic = state.skills?.find(s => s.name === 'Magic');
        if (magic && magic.baseLevel >= 45 && magic.baseLevel < step.finish.level && magicTrainingRules().members &&
            Number.isFinite(magic.experience) && state.bank?.isOpen && state.bank.items && state.inventory &&
            itemCount(state.bank.items, RUNE.law) + itemCount(state.inventory,RUNE.law) >= camelotCasts(state,step.finish.level))
            changed = put(historyFor(plan), { title:'Stock Law runes', image:RUNE.law, at:Date.now() });
    }
    for (const goal of goals) {
        if (goal.type === 'quest' && isActivity(goal.task)) {
            const meta = activity(goal.task);
            if (meta.journal && state.questJournal?.[meta.journal] === 'complete') {
                const history = historyFor(plan);
                const pending = history.rows.find(row => row.title === meta.label && row.state);
                if (pending) {
                    delete pending.state;
                    pending.at = Date.now();
                    changed = true;
                }
                if (!history.rows.some(row => row.title === meta.label && !row.state))
                    changed = put(history, { title:meta.label, image:'Quests', at:Date.now() }) || changed;
            }
        } else if (goal.type === 'level' && state.skills?.some(s => s.name === goal.skill && s.baseLevel >= goal.level)) {
            changed = put(historyFor(plan), { title:goal.skill + ' ' + goal.level, image:goal.skill, at:Date.now() }) || changed;
        }
    }
    return changed;
}

export function finishRequirement(plan: Plan, task: string, at: number) {
    if (!isActivity(task)) return;
    const meta = activity(task);
    put(historyFor(plan), { title:meta.label, image:meta.trains?.[0] ?? meta.category, at });
}

export function closeAction(history: StepHistory) {
    const active = history.rows.find(row => row.state === 'Running');
    if (!active) return;
    history.rows.splice(history.rows.indexOf(active), 1);
    put(history, { ...active, state:'No longer required' });
}

const valid = (s: unknown): s is string => typeof s === 'string' && /^[\p{L}\p{N} ×.,'’()\/-]{1,96}$/u.test(s);
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const runeItems = new Map([['Mind',558], ['Air',556], ['Law',563], ['Body',559]]);

// Only read events belonging to this launch. The cursor and results are saved in the same plan write.
export function collectEvents(history: StepHistory, reader: HistoryReader) {
    const cursor = history.cursor;
    if (!cursor) return false;
    const events = reader.events(cursor.run, cursor.id);
    for (const { id, at, data } of events) {
        const e = JSON.parse(data);
        cursor.id = id;
        if (e.truncated) continue;
        const confirmed = (title:string, image?:string | number, count?:number, unit?:string) => {
            history.rows = history.rows.filter(row => row.title !== title || !row.state);
            if (count || !history.rows.some(row => row.title === title && !row.state))
                put(history, { title, image, at, count, unit, parent:history.parent });
        };
        if (e.kind === 'decision') {
            if (e.name === 'production-prerequisite' && isActivity(e.work?.task)) {
                const meta = activity(e.work.task);
                closeAction(history);
                put(history, { parent:history.parent, title:meta.label, state:'Running', at, image:meta.category });
            }
            if (e.name === 'requirement-source' && valid(e.goal)) {
                if (history.rows.some(r => r.title === e.goal && r.state === 'Running')) continue;
                closeAction(history);
                put(history, { parent:history.parent, title:e.goal, state:'Running', at, image:'inventory' });
            }
            if (e.name === 'wind-strike-demand') history.parent = 'strike';
            if (e.name === 'camelot-demand') history.parent = e.canCraft || e.planned < e.casts ? 'laws' : 'runecraft';
            if (e.name === 'strike-rune-source') {
                closeAction(history);
                const p = e.plan;
                if (p?.kind === 'law-quest') history.parent = 'law-quests';
                if (p?.kind === 'law-batch') history.parent = 'laws';
                if (p?.kind === 'ready') history.parent = 'strike';
                const rune = p?.kind === 'law-batch' ? 'Law' : p?.rune === 'mind' ? 'Mind' : p?.rune === 'air' ? 'Air' : '';
                if (rune && (p.kind === 'craft' || p.kind === 'law-batch'))
                    put(history, { parent:history.parent, title:'Craft ' + rune + ' runes', image:runeItems.get(rune), state:'Running', at });
            }
            continue;
        }
        if (e.kind !== 'milestone') continue;
        if (e.name === 'air-staff-purchased') confirmed('Buy a staff of air', 1381);
        if (e.name === 'runecraft-batch-confirmed' && valid(e.rune) && positive(e.runesCrafted) && positive(e.essenceUsed))
            confirmed('Craft ' + e.rune + ' runes', runeItems.get(e.rune) ?? 'Runecraft', e.runesCrafted, 'crafted');
        if (e.name === 'requirement-satisfied' && valid(e.goal)) confirmed(e.goal, 'inventory');
        if (e.name === 'mining-product-confirmed' && valid(e.resource) && positive(e.quantity))
            confirmed('Mine ' + e.resource, 'Mining', e.quantity, 'mined');
        if (e.name === 'cooking-batch-completed' && positive(e.processed))
            confirmed('Cooking batch', 'Cooking', e.processed, 'processed');
        if (e.name === 'quest-ground-item-picked' && valid(e.item)) confirmed('Collect ' + e.item, 'inventory');
        if (e.name === 'dragon-slayer-maze-door-passed' && valid(e.target)) confirmed('Pass ' + e.target, 'Quests');
        if (e.name === 'heroes-accepted') confirmed('Quest accepted', 'Quests');
        if (e.name === 'production-prerequisite-confirmed' && isActivity(e.task))
            confirmed(activity(e.task).label, activity(e.task).category);
    }
    return events.length > 0;
}
