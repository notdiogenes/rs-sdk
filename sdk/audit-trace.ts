import { AsyncLocalStorage } from 'node:async_hooks';
import type { ActionResult, BotAction, BotWorldState } from './types';

export const auditEnabled = process.env.RS_ACTIVITY_AUDIT === '1';
export const auditPrefix = '[rs-activity-audit] ';
const operationScope = new AsyncLocalStorage<{ operationId: number; intent: string }>();
let nextOperationId = 0;

export function observeWorker(kind: string, value: number | string) {
    (globalThis as any)[Symbol.for('rs-sdk.profile')]?.(kind, value);
}

export function auditEvent(kind: string, name: string, data: object = {}) {
    if (kind === 'intent' || kind === 'result') observeWorker(kind, name);
    if (auditEnabled) {
        const start = performance.now();
        console.log(auditPrefix + JSON.stringify({ ...operationScope.getStore(), kind, name, ...data }));
        observeWorker('auditMs', performance.now() - start);
    }
}

type OperationOutcome = { outcome: string; [key: string]: unknown };

/** Tie script decisions, underlying SDK calls, and observed results together within one run. */
export async function auditOperation<T>(name: string, intent: string, parameters: object,
    state: () => BotWorldState | null | undefined, execute: () => Promise<T>, describe: (value: T) => OperationOutcome): Promise<T> {
    if (!auditEnabled) return execute();
    const parentOperationId = operationScope.getStore()?.operationId;
    return operationScope.run({ operationId: ++nextOperationId, intent }, async () => {
        const began = performance.now();
        auditEvent('intent', name, { parentOperationId, parameters, outcome: 'pending', before: auditFrame(state()) });
        try {
            const value = await execute();
            auditEvent('result', name, { ...describe(value), elapsedMs: Math.round(performance.now() - began), after: auditFrame(state()) });
            return value;
        } catch (error) {
            auditEvent('result', name, { outcome: 'error', message: error instanceof Error ? error.message : String(error),
                elapsedMs: Math.round(performance.now() - began), after: auditFrame(state()) });
            throw error;
        }
    });
}

// A published tick is immutable. Reuse its evidence across nested calls.
const frames = new WeakMap<BotWorldState, ReturnType<typeof makeFrame>>();
export function auditFrame(state: BotWorldState | null | undefined) {
    if (!state) return null;
    const frame = frames.get(state);
    if (frame && frame.tick === state.tick && frame.revision === state.revision) return frame;
    const next = makeFrame(state);
    frames.set(state, next);
    return next;
}
function makeFrame(state: BotWorldState | null | undefined) {
    const p = state?.player;
    if (!state) return null;
    return {
        tick: state.tick, revision: state.revision,
        player: p && { x: p.worldX, z: p.worldZ, plane: p.level, hp: p.hp, inCombat: p.combat?.inCombat },
        modal: state.modalInterface, dialog: state.dialog?.isOpen,
        rejected: state.opFeedback?.opRejectedCount,
        questPoints: state.questPoints,
    };
}

const traced = new Set([
    'walkTo', 'interactLoc', 'interactNpc', 'talkToNpc', 'pickupItem', 'useInventoryItem', 'useEquipmentItem',
    'useItemOnItem', 'useItemOnLoc', 'useItemOnNpc', 'clickDialogOption', 'clickComponent', 'clickComponentWithOption',
    'bankDeposit', 'bankWithdraw', 'shopBuy', 'closeModal', 'setCombatStyle', 'spellOnNpc', 'togglePrayer', 'woodcuttingSwing',
]);
const keys = ['x', 'z', 'locId', 'npcIndex', 'itemId', 'slot', 'itemSlot', 'sourceSlot', 'targetSlot', 'optionIndex',
    'componentId', 'spellComponent', 'amount', 'style', 'prayerIndex', 'running'] as const;

export function auditAction(action: BotAction, state: BotWorldState | null | undefined) {
    if (!auditEnabled || !traced.has(action.type)) return;
    const parameters = Object.fromEntries(keys.flatMap(key => {
        const value = (action as unknown as Record<string, unknown>)[key];
        return typeof value === 'number' || typeof value === 'boolean' ? [[key, value]] : [];
    }));
    const npc = state?.nearbyNpcs?.find(n => n.index === parameters.npcIndex);
    const loc = state?.nearbyLocs?.find(l => l.id === parameters.locId && l.x === parameters.x && l.z === parameters.z);
    const object = npc ?? loc;
    const item = state?.inventory?.find(i => i.slot === (parameters.itemSlot ?? parameters.slot ?? parameters.sourceSlot));
    const option = object?.optionsWithIndex?.find(o => o.opIndex === parameters.optionIndex)?.text;
    const dialogChoice = action.type === 'clickDialogOption'
        ? state?.dialog?.options?.find(o => o.index === parameters.optionIndex)?.text : undefined;
    return {
        parameters,
        target: object && { id: object.id, name: object.name, x: object.x, z: object.z, reachable: object.reachable },
        item: item && { id: item.id, name: item.name, count: item.count },
        option: option ?? dialogChoice,
        before: auditFrame(state),
    };
}

export function auditDispatch(action: BotAction, context: NonNullable<ReturnType<typeof auditAction>>,
    result: ActionResult | undefined, elapsedMs: number, state: BotWorldState | null | undefined) {
    auditEvent('action', action.type, {
        ...context, elapsedMs, after: auditFrame(state), outcome: result?.success ? 'dispatched' : 'failed',
        reason: result?.reason, resultPhase: result?.phase,
        ...(action.type === 'woodcuttingSwing' && { dispatchTick: result?.data?.dispatchTick }),
        message: result?.message,
    });
}

/** Include selected system feedback only. Player chat never enters the trace. */
export function auditFeedback(state: BotWorldState | null | undefined, tick: number) {
    return state?.gameMessages?.filter(message => message.type === 0 && !message.sender && message.tick >= tick &&
        /can.t reach|cannot reach|not enough|too (?:far|low)|door is locked|won.t open|climb|pull lever|you find|you unlock|stunned|caught|spotted|quest complete/i.test(message.text))
        .slice(-6).map(({ tick, text }) => ({ tick, text }));
}

export function auditState(state: BotWorldState) {
    return {
        ...auditFrame(state),
        skills: state.skills?.map(s => ({ name: s.name, xp: s.experience, level: s.baseLevel })),
        inventory: state.inventory?.map(i => ({ id: i.id, name: i.name, count: i.count })),
        equipment: state.equipment?.map(i => ({ id: i.id, name: i.name })),
        journal: state.questJournal && Object.entries(state.questJournal).filter(([, value]) => value !== 'not-started'),
    };
}
