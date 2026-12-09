import { BotSDK } from '../../../../sdk';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import type { ActionResult, BotAction, BotWorldState } from '../../../../sdk/types';

const scenario = process.env.RS_MERLINS_RERUN_FAULT;
const merlin = 7368;
const grail = 7364;
type Hooks = {
    handleMessage(this: BotSDK, data: string): void;
    sendAction(this: BotSDK, action: BotAction): Promise<ActionResult>;
};

const hooks = BotSDK.prototype as unknown as Hooks;
const send = hooks.sendAction;
hooks.sendAction = function (action) {
    auditEvent('check', 'merlins-crystal-rerun-action', { action: action.type, state: auditFrame(this.getState()) });
    return send.call(this, action);
};

if (scenario === 'R02') {
    const receive = hooks.handleMessage;
    let firstVisibleTick: number | undefined;
    let finished = false;
    let hold: { fromTick: number; until: number; frames: number } | undefined;
    hooks.handleMessage = function (data) {
        const message = JSON.parse(data) as { type: string; state?: BotWorldState };
        const state = message.state;
        if (message.type !== 'sdk_state' || !state?.inGame || state.questJournal?.[merlin] !== 'complete' || finished) {
            return receive.call(this, data);
        }
        const phase = firstVisibleTick === undefined ? 'completed-journal' : 'post-journal-tick';
        if (firstVisibleTick !== undefined && state.tick <= firstVisibleTick) return receive.call(this, data);
        hold ??= { fromTick: firstVisibleTick ?? this.getState()?.tick ?? state.tick, until: performance.now() + 1_400, frames: 0 };
        if (performance.now() < hold.until) {
            if (state.tick > hold.fromTick) hold.frames++;
            if (phase === 'completed-journal') {
                const questJournal = { ...state.questJournal };
                delete questJournal[merlin];
                receive.call(this, JSON.stringify({ ...message, state: { ...state, questJournal } }));
            }
            return;
        }
        auditEvent('check', 'merlins-crystal-rerun-stimulus', { scenario, phase, effect: 'state-released',
            fromTick: hold.fromTick, toTick: state.tick, heldFrames: hold.frames, status: state.questJournal[merlin],
            questPoints: state.questPoints, grail: state.questJournal[grail], state: auditFrame(state) });
        hold = undefined;
        if (firstVisibleTick === undefined) firstVisibleTick = state.tick;
        else finished = true;
        return receive.call(this, data);
    };
}
