import { explainSignal, type ActivityExplanation } from './activity-explanation-contract';
import type { BotWorldState } from '../sdk/types';
import type { Plan, PlanFinishRecord } from './dashboard-plan-runner';
import { activity, isActivity, planCatalog, trainingSkills, type Finish, type Requirement } from './dashboard-task-catalog';
import { dependencies, identity, objectives } from './progression-spec';

type Parent = 'strike' | 'runecraft' | 'laws' | 'law-quests';
type Row = {
    run?: string; event?: number; reportedExplanation?: ActivityExplanation;
    target?: Requirement; objective?: string; task?: string; children?: Row[]; parent?: Parent;
    title: string; image?: string | number; count?: number; unit?: string; at: number;
    state?: 'Running' | 'In progress' | 'Planned' | 'No longer required';
};
type ProgressionReceipt = { run: string; id: number; at: number; data: Record<string, any> };
export type StepHistory = {
    rows: Row[];
    fishingProduction?: ProgressionReceipt;
    fishingTackle?: ProgressionReceipt[];
    combatFood?: ProgressionReceipt;
    combatReturn?: ProgressionReceipt;
    // An explicit route key survives individual batches and same-step relaunches.
    objective?: string;
    nested?: boolean;
    finish?: PlanFinishRecord;
    completions?: number;
    parent?: Parent;
    cursor?: { run: string; id: number };
};
export type HistoryReader = {
    quests?(bot:string): import('./quest-progress').QuestEvidence;
    runAt?(bot: string, at: number): string | undefined;
    previous(bot: string, task: string): string | undefined;
    events(run: string, after: number): { id: number; at: number; data: string }[];
};

export function historyFor(plan: Plan) {
    return (plan.history ??= {})[plan.index] ??= { rows: [], nested:true };
}

type Group = { rows: Row[] };

function put(history: Group, row: Row) {
    const existing = history.rows.find(item => item.title === row.title && item.parent === row.parent &&
        identity(item.target) === identity(row.target));
    if (!existing) {
        history.rows.push(row);
        return true;
    }
    // A fresh attempt can reuse a branch, but cannot erase previously verified progress.
    if (!row.state && (existing.state || row.count)) {
        if (row.count) row.count += existing.count ?? 0;
        delete existing.state;
        Object.assign(existing, row);
        return true;
    }
    if (row.state && existing.state && (existing.state !== row.state || row.task && !existing.task)) {
        Object.assign(existing, row);
        return true;
    }
    return false;
}

function descendants(rows: Row[]): Row[] {
    return rows.flatMap(row => [row, ...descendants(row.children ?? [])]);
}

function complete(row: Row, at: number) {
    if (!row.state) return false;
    delete row.state;
    row.at = at;
    if (row.children) closeAction({rows:row.children});
    return true;
}

// A handoff is not evidence that the old goal was waived or completed.
export function closeAction(group: Group) {
    for (const row of group.rows) {
        if (row.state === 'Running') row.state = row.task ? 'In progress' : 'Planned';
        if (row.children) closeAction({rows:row.children});
    }
}

function branch(history: StepHistory, stopAt?: string) {
    let rows = history.rows;
    while (true) {
        const active = rows.find(row => row.task && row.state === 'Running');
        if (!active || active.task === stopAt) return { rows, parent:rows === history.rows ? history.parent : undefined };
        rows = active.children ??= [];
    }
}

export function startActivity(history: StepHistory, task: string, at: number, finish?: Finish) {
    if (!isActivity(task)) return;
    const meta = activity(task);
    // Both planner-inserted work and in-script providers report the actual target.
    // The same trainer can service several different levels within one plan step.
    const target = finish?.type === 'level' && trainingSkills.includes(finish.skill) && positive(finish.level)
        ? {type:'level' as const,skill:finish.skill,level:finish.level} : undefined;
    const group = branch(history, task);
    if (group.rows.some(row => row.task === task && row.state === 'Running' &&
        identity(row.target) === identity(target))) return;
    closeAction(group);
    put(group, {parent:group.parent, task, title:meta.label, state:'Running', at, image:meta.category,
        ...(target && {target,objective:identity(target)})});
}

export function observeMilestones(plan: Plan, state: BotWorldState) {
    const step = plan.steps[plan.index];
    if (!step || !state.inGame || !state.player || state.player.isDead) return false;
    let changed = false;
    const goals = objectives(step,planCatalog).flatMap(spec => [
        ...dependencies(spec.requires,planCatalog), ...(spec.target ? [spec.target] : []),
    ]);
    if (activity(step.task)?.journal) goals.push({type:'quest',task:step.task});
    for (const row of descendants(plan.history?.[plan.index]?.rows ?? [])) {
        if (row.state && row.task && isActivity(row.task)) {
            const journal = activity(row.task).journal;
            if (journal && state.questJournal?.[journal] === 'complete') changed = complete(row, Date.now()) || changed;
        }
    }
    for (const goal of goals) {
        if (goal.type === 'quest' && isActivity(goal.task)) {
            const meta = activity(goal.task);
            if (meta.journal && state.questJournal?.[meta.journal] === 'complete') {
                const history = historyFor(plan);
                const saved = descendants(history.rows).filter(row => row.task === goal.task ||
                    row.image === 'Quests' && row.title === meta.label);
                for (const row of saved) changed = complete(row, Date.now()) || changed;
                if (!saved.length)
                    changed = put(history, { objective:identity(goal), task:goal.task, title:meta.label, image:'Quests', at:Date.now() }) || changed;
            }
        } else if (goal.type === 'level' && state.skills?.some(s => s.name === goal.skill && s.baseLevel >= goal.level)) {
            changed = put(historyFor(plan), { objective:identity(goal), title:goal.skill + ' ' + goal.level, image:goal.skill, at:Date.now() }) || changed;
        }
    }
    return changed;
}

export function finishRequirement(plan: Plan, task: string, at: number) {
    if (!isActivity(task)) return;
    const meta = activity(task);
    const history = historyFor(plan);
    const row = descendants(history.rows).find(r => r.task === task && r.state === 'Running');
    if (row) complete(row, at);
    else put(history, { task, title:meta.label, image:meta.trains?.[0] ?? meta.category, at });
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
        const detail = explainSignal(e);
        // Preserve only the latest authored order and one receipt per tool
        // source. This survives paused/blocked views and audit eviction.
        const receipt = {run:cursor.run,id,at,data:e};
        if (e.name === 'fishing-production-order' && Array.isArray(e.rows) && e.rows.length <= 16) {
            history.fishingProduction = receipt;
            continue;
        }
        if (e.name === 'fishing-tackle-route' && valid(e.source) && positive(e.itemId)) {
            const rows = history.fishingTackle ??= [];
            const previous = rows.findIndex(row => row.data.source === e.source && row.data.itemId === e.itemId);
            if (previous >= 0) rows[previous] = receipt;
            else if (rows.length < 12) rows.push(receipt);
            continue;
        }
        if (e.name === 'combat-food-reserve-requested' && valid(e.title) && positive(e.target)) {
            history.combatFood = receipt;
            history.combatReturn = undefined;
            // A new reserve begins at the current bank observation.
            history.fishingProduction = undefined;
            history.fishingTackle = [];
            continue;
        }
        if (['combat-food-reserve-returning','combat-food-reserve-ready'].includes(e.name) && valid(e.title)) {
            history.combatReturn = receipt;
            continue;
        }
        const confirmed = (title:string, image?:string | number, count?:number, unit?:string) => {
            const group = branch(history);
            const active = group.rows.find(r => r.title === title && r.state === 'Running');
            if (active) {
                complete(active, at);
                Object.assign(active,{run:cursor.run,event:id,reportedExplanation:detail});
            }
            put(group, { title, image, at, count, unit, parent:group.parent,run:cursor.run,event:id,reportedExplanation:detail });
        };
        if (e.kind === 'decision') {
            // Scripts may report a declared requirement on a decision, or send
            // activity-objective alone. A report never awards completion.
            if (e.objective === 'finish') history.objective = 'finish';
            else if ((e.objective?.type === 'level' && trainingSkills.includes(e.objective.skill) && positive(e.objective.level)) ||
                (e.objective?.type === 'quest' && isActivity(e.objective.task) && activity(e.objective.task).journal))
                history.objective = identity(e.objective);
            else if (e.name === 'strike-rune-source') delete history.objective;
            if (e.name === 'production-prerequisite') startActivity(history,e.work?.task,at,e.work?.finish);
            if (e.name === 'requirement-source' && valid(e.goal)) {
                const group = branch(history);
                closeAction(group);
                const path = Array.isArray(e.path) ? e.path.map((node:{need?:string;goal?:string}) => node?.need ?? node?.goal) : [];
                const names = [...new Set([e.goal, ...path.filter((need:unknown) => valid(need) && need !== e.goal), ...(valid(e.need) ? [e.need] : [])])];
                for (const title of names) {
                    put(group, { parent:group.parent, title, state:'Running', at, image:'inventory',run:cursor.run,event:id,reportedExplanation:detail });
                    const item = group.rows.find(row => row.title === title && row.parent === group.parent)!;
                    group.rows = item.children ??= [];
                    group.parent = undefined;
                }
            }
            if (e.name === 'wind-strike-demand') history.parent = 'strike';
            if (e.name === 'camelot-demand') history.parent = e.canCraft || e.laws?.inputs === 0 || e.planned < e.casts ? 'laws' : 'runecraft';
            if (e.name === 'strike-rune-source') {
                closeAction(history);
                const p = e.plan;
                if (p?.kind === 'law-quest') history.parent = 'law-quests';
                if (p?.kind === 'law-batch' || p?.kind === 'teleport' || p?.kind === 'reclaim-law') history.parent = 'laws';
                if (p?.kind === 'ready') history.parent = 'strike';
                const rune = p?.kind === 'law-batch' ? 'Law' : p?.rune === 'mind' ? 'Mind' : p?.rune === 'air' ? 'Air' : '';
                if (rune && (p.kind === 'craft' || p.kind === 'law-batch'))
                    put(history, { parent:history.parent, title:'Craft ' + rune + ' runes', image:runeItems.get(rune), state:'Running', at });
            }
            continue;
        }
        if (e.kind !== 'milestone') continue;
        if (e.name === 'requirement-source-outcome' && e.remaining === 0 && e.need !== e.goal && valid(e.need)) {
            const leaf = descendants(branch(history).rows).find(row => row.title === e.need && row.state === 'Running');
            if (leaf) {
                complete(leaf,at);
                Object.assign(leaf,{run:cursor.run,event:id,reportedExplanation:detail});
            }
        }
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
        if (e.name === 'production-prerequisite-confirmed' && isActivity(e.task)) {
            const active = descendants(history.rows).find(row => row.task === e.task && row.state === 'Running');
            if (active) complete(active,at);
            else confirmed(activity(e.task).label, activity(e.task).category);
        }
    }
    return events.length > 0;
}

// Restore parent links from the original audit decisions. Only move saved evidence
// with an exact timestamp and title match. Never add replayed counts to saved totals.
export function upgradeHistory(history: StepHistory, reader: HistoryReader, bot: string) {
    if (history.nested) return false;
    const {cursor} = history;
    const runs = new Map<string, StepHistory>();
    function replay(run: string) {
        if (!runs.has(run)) {
            const result: StepHistory = {rows:[],cursor:{run,id:0}};
            collectEvents(result, {previous:reader.previous, events:(id,after) =>
                reader.events(id,after).filter(event => cursor?.run !== id || event.id <= cursor.id)});
            runs.set(run,result);
        }
        return runs.get(run)!;
    }
    // A resume replaces the cursor while earlier confirmed supplies remain in the plan.
    const current = cursor && replay(cursor.run);
    for (const row of [...history.rows]) {
        if (row.children || row.image === 'Quests') continue;
        const run = reader.runAt?.(bot,row.at) ?? cursor?.run;
        if (!run) continue;
        for (const root of replay(run).rows) {
            if (!root.task || root.parent !== row.parent) continue;
            const evidence = root.children?.find(r => r.title === row.title && r.at === row.at && !!r.state === !!row.state);
            if (!evidence) continue;
            const parent = history.rows.find(r => r.title === root.title && r.parent === root.parent);
            if (!parent) continue;
            parent.task = root.task;
            const children = parent.children ??= [];
            children.push({...row,parent:undefined,children:evidence.children,
                state:row.state && run === cursor?.run ? evidence.state : row.state});
            history.rows.splice(history.rows.indexOf(row),1);
            break;
        }
    }
    for (const root of current?.rows ?? []) {
        if (!root.task) continue;
        const matches = history.rows.filter(row => row.title === root.title && row.parent === root.parent);
        if (!matches.length) continue;
        const saved = matches.find(row => !row.state) ?? matches[0]!;
        saved.task = root.task;
        if (saved.state) saved.state = root.state;
        const children = matches.flatMap(row => row.children ?? []);
        if (children.length) saved.children = children;
        history.rows = history.rows.filter(row => row === saved || !matches.includes(row));
    }
    for (const row of history.rows) {
        if (row.state === 'No longer required') row.state = 'Planned';
    }
    history.nested = true;
    return true;
}
