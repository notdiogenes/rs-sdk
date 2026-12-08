import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_PREP_BANK_FAULT;
const bucket = 1925;
const carried = (state: BotWorldState | null | undefined) =>
    state?.inventory.reduce((sum, item) => sum + (item.id === bucket ? item.count : 0), 0) ?? 0;
const observe = (effect: string, evidence: object) =>
    auditEvent('check', 'merlins-crystal-preparation-stimulus', { scenario, effect, ...evidence });

type Hooks = {
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
    handleMessage(this: BotSDK, data: string): void;
};

if (scenario) {
    const hooks = BotSDK.prototype as unknown as Hooks;
    const send = hooks.sendAction;
    let boothAttempts = 0;
    let bucketAttempts = 0;
    let beforeHold = false;
    let pendingBucketCount: number | undefined;
    let frozen: { phase: string; fromTick: number; until: number; heldFrames: number } | undefined;

    function hold(phase: string, fromTick: number) {
        frozen = { phase, fromTick, until: performance.now() + 1_400, heldFrames: 0 };
    }

    if (scenario === 'R02') {
        const wait = BotSDK.prototype.waitForTicks;
        BotSDK.prototype.waitForTicks = function (ticks) {
            const state = this.getState();
            const player = state?.player;
            if (!beforeHold && state && player?.level === 0 && player.worldX === 2802 && player.worldZ === 3441) {
                beforeHold = true;
                hold('before-bank', state.tick);
            }
            return wait.call(this, ticks);
        };

        const receive = hooks.handleMessage;
        hooks.handleMessage = function (data) {
            const message = JSON.parse(data) as { type: string; state?: BotWorldState };
            const state = message.state;
            if (message.type === 'sdk_state' && state) {
                if (pendingBucketCount !== undefined && carried(state) > pendingBucketCount) {
                    pendingBucketCount = undefined;
                    hold('after-bucket-transfer', this.getState()?.tick ?? state.tick);
                }
                if (frozen) {
                    if (performance.now() < frozen.until) {
                        if (state.tick > frozen.fromTick) frozen.heldFrames++;
                        return;
                    }
                    observe('state-released', {
                        phase: frozen.phase, fromTick: frozen.fromTick, toTick: state.tick,
                        heldFrames: frozen.heldFrames, state: auditFrame(state), bucket: carried(state),
                    });
                    frozen = undefined;
                }
            }
            return receive.call(this, data);
        };
    }

    hooks.sendAction = async function (action) {
        const state = this.getState();
        if (frozen && ['walkTo', 'interactLoc', 'interactNpc', 'bankWithdraw', 'bankDeposit', 'closeModal'].includes(action.type)) {
            observe('action-while-frozen', { phase: frozen.phase, action: action.type });
            throw new Error('Preparation dispatched a mutation while its state was frozen.');
        }
        if (scenario === 'T01' && action.type === 'interactLoc') {
            const loc = state?.nearbyLocs.find(item => item.id === action.locId && item.x === action.x && item.z === action.z);
            if (loc && /bank booth/i.test(loc.name) && ++boothAttempts <= 2) {
                const target = { id: loc.id, x: loc.x, z: loc.z, name: loc.name, option: action.optionIndex };
                observe(boothAttempts === 1 ? 'booth-unavailable' : 'booth-restored', { target, before: auditFrame(state) });
                if (boothAttempts === 1) {
                    return { success: false, reason: 'target_not_found', message: 'Fixture withheld the first bank booth interaction' };
                }
            }
        }
        if (action.type === 'bankWithdraw' && state?.bank.items.some(item => item.slot === action.slot && item.id === bucket)) {
            bucketAttempts++;
            const before = auditFrame(state);
            const previous = carried(state);
            if (scenario === 'A01' && bucketAttempts <= 2) {
                const accepted = bucketAttempts === 1;
                observe(accepted ? 'bucket-acknowledged-without-effect' : 'bucket-rejected',
                    { before, bucket, carried: previous, requested: action.amount });
                return { success: accepted, reason: accepted ? undefined : 'client_rejected', message: 'Fixture intercepted the bucket withdrawal' };
            }
            if (scenario === 'R02' && bucketAttempts === 1) pendingBucketCount = previous;
            if (scenario === 'R01' && bucketAttempts === 1) {
                const result = await send.call(this, action);
                if (!result.success) return result;
                const received = await this.waitForCondition(next => carried(next) > previous, 5_000);
                observe('bucket-received-before-acknowledgment',
                    { before, received: auditFrame(received), bucket, carried: carried(received), reason: 'timeout' });
                return { success: false, reason: 'timeout', message: 'Fixture withheld the result after the bucket reached the backpack' };
            }
            const result = await send.call(this, action);
            observe('bucket-forwarded', { before, attempt: bucketAttempts, bucket, requested: action.amount, success: result.success });
            return result;
        }
        return send.call(this, action);
    };
}
