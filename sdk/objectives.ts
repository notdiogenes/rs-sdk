import { itemCount, type ItemRequirement } from './item-requirements';
import { carriedMiningPickaxe } from './mining-tools';
import type { BotWorldState } from './types';

export type StockClaim = ItemRequirement & { use?: 'consume' | 'retain' | 'reserve' };
export type ObjectiveLeaf =
    | { type: 'level'; skill: string; level: number }
    | { type: 'quest'; journal: number; stage?: string }
    | { type: 'points'; points: number }
    | { type: 'item'; claim: StockClaim }
    | { type: 'tool'; tool: 'pickaxe' }
    | { type: 'travel'; x: number; z: number; plane: number; tolerance?: number }
    | { type: 'access' | 'partner'; key: string };
export type Objective = ObjectiveLeaf | { type: 'all' | 'any'; goals: readonly Objective[] };
export type ObjectiveObservations = {
    // Bespoke controllers supply the stage and access observations at legal checkpoints.
    stages?: Readonly<Record<number, string>>;
    access?: Readonly<Record<string, boolean>>;
    partner?: Readonly<Record<string, boolean>>;
};
export type ObjectiveResult = {
    status: 'satisfied' | 'missing' | 'unknown';
    unmet: ObjectiveLeaf[];
};

/** One reusable tool may be shared. Consumables and protected allocations
 * each need distinct units. Combine claims before selecting a provider. */
export function combineClaims(claims: readonly StockClaim[]): ItemRequirement[] {
    const groups = new Map<number, { location: ItemRequirement['location']; spent: number; kept: number }>();
    for (const { itemId, quantity, location, use = 'retain' } of claims) {
        if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(itemId) || itemId < 0) {
            throw new RangeError('Expected a valid item and a positive claim.');
        }
        const group = groups.get(itemId) ?? { location, spent: 0, kept: 0 };
        if (group.location !== location) throw new Error('Split storage claims for item ' + itemId + ' require separate handoffs.');
        if (use === 'retain') group.kept = Math.max(group.kept, quantity);
        else group.spent += quantity;
        if (!Number.isSafeInteger(group.kept + group.spent)) throw new RangeError('Combined quantity exceeds the safe range.');
        groups.set(itemId, group);
    }
    return [...groups].map(([itemId, g]) => ({ itemId, quantity: g.spent + g.kept, location: g.location }));
}

function observed(goal: ObjectiveLeaf, state: BotWorldState, facts: ObjectiveObservations): boolean | undefined {
    switch (goal.type) {
        case 'level': {
            const level = state.skills.find(s => s.name === goal.skill)?.baseLevel;
            return level && level > 0 ? level >= goal.level : undefined;
        }
        case 'quest': {
            const status = state.questJournal?.[goal.journal];
            if (status === 'complete') return true;
            if (!goal.stage || status === 'not-started') return status ? false : undefined;
            const stage = facts.stages?.[goal.journal];
            return stage === undefined ? undefined : stage === goal.stage;
        }
        case 'points': return state.questPoints === undefined ? undefined : state.questPoints >= goal.points;
        case 'tool': return !!carriedMiningPickaxe(state);
        case 'item': {
            const { itemId, quantity, location } = goal.claim;
            const carried = location === 'bank' ? 0 : itemCount(state.inventory, itemId);
            if (carried >= quantity) return true;
            if (location === 'inventory') return false;
            return state.bank?.isOpen ? carried + itemCount(state.bank.items, itemId) >= quantity : undefined;
        }
        case 'travel': {
            const player = state.player;
            return player ? player.level === goal.plane &&
                Math.max(Math.abs(player.worldX - goal.x), Math.abs(player.worldZ - goal.z)) <= (goal.tolerance ?? 0) : undefined;
        }
        case 'partner':
        case 'access': return facts[goal.type]?.[goal.key];
    }
}

// Keep alternatives independent while accounting for stock claimed by ancestors.
// Generate one combination at a time so a satisfied branch stops the search.
function* choices(goal: Objective): Generator<ObjectiveLeaf[]> {
    if (!('goals' in goal)) {
        yield [goal];
    } else if (goal.type === 'any') {
        if (!goal.goals.length) throw new Error('An alternative needs at least one branch.');
        for (const child of goal.goals) yield* choices(child);
    } else {
        yield* conjunction(goal.goals, 0, []);
    }
}

function* conjunction(goals: readonly Objective[], i: number, path: ObjectiveLeaf[]): Generator<ObjectiveLeaf[]> {
    if (i === goals.length) {
        yield path;
        return;
    }
    for (const branch of choices(goals[i]!)) yield* conjunction(goals, i + 1, [...path, ...branch]);
}

export function evaluateObjective(goal: Objective, state: BotWorldState, facts: ObjectiveObservations = {}): ObjectiveResult {
    let best: ObjectiveResult | undefined;
    for (const branch of choices(goal)) {
        const claims = combineClaims(branch.flatMap(child => child.type === 'item' ? [child.claim] : []));
        const goals: ObjectiveLeaf[] = branch.filter(child => child.type !== 'item');
        for (const claim of claims) goals.push({ type: 'item', claim });
        const result: ObjectiveResult = { status: 'missing', unmet: [] };
        for (const leaf of goals) {
            const value = observed(leaf, state, facts);
            if (value === undefined) result.status = 'unknown';
            if (!value) result.unmet.push(leaf);
        }
        if (!result.unmet.length) return { status: 'satisfied', unmet: [] };
        // Inspect unknown stock before committing to another branch. Return only
        // the chosen branch so a caller cannot acquire all alternatives.
        if (!best || (best.status === 'missing' && result.status === 'unknown') ||
            (best.status === result.status && result.unmet.length < best.unmet.length)) best = result;
    }
    return best!;
}
