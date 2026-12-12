// Loaded by LocalGame only. Disturb one observation or action, never the save.
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';

const fault = process.env.RS_HEROES_FAULT;
if (fault && !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('Heroes acceptance faults require the local bench gateway.');
}

const application = /^I'm a hero, may I apply to join\?$/i;
function snapshot(sdk: BotSDK) {
    const state = sdk.getState();
    if (!state) throw new Error('Acceptance probe needs a live frame');
    const dialog = state.dialog;
    return {
        ...auditFrame(state), tick: state.tick, pageId: dialog.pageId, waiting: dialog.isWaiting,
        application: dialog.options.some(option => application.test(option.text)),
        journal: state.questJournal?.[7363],
    };
}
function record(before: ReturnType<typeof snapshot>, after: ReturnType<typeof snapshot>, detail: object) {
    auditEvent('setback', 'heroes-fault', { fault, tick: before.tick, before, after, ...detail });
}

if (fault === 'target') {
    const find = BotSDK.prototype.findNearbyNpc;
    let hiddenTick: number | undefined;
    BotSDK.prototype.findNearbyNpc = function (...args) {
        const npc = find.apply(this, args);
        if (npc?.id !== 796) return npc;
        if (hiddenTick === undefined) {
            const before = snapshot(this);
            hiddenTick = before.tick;
            record(before, snapshot(this), { npcId: npc.id, index: npc.index, returned: null });
        }
        return this.getState()?.tick === hiddenTick ? null : npc;
    };
}

if (fault === 'zero' || fault === 'rejected') {
    const talk = BotActions.prototype.talkTo;
    BotActions.prototype.talkTo = async function (target) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== 796) return talk.call(this, target);
        BotActions.prototype.talkTo = talk;
        // The bench needs the same SDK frame as this BotActions instance.
        const sdk = this['sdk'];
        const success = fault === 'zero';
        const before = snapshot(sdk);
        record(before, snapshot(sdk), { npcId: target.id, index: target.index, success, dispatched: false });
        return { success, message: success ? 'Synthetic talk success without dispatch' : 'Synthetic talk rejection' };
    };
}

if (fault === 'movement') {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (destination) {
        BotActions.prototype.travelTo = travel;
        const sdk = this['sdk'];
        const before = snapshot(sdk);
        record(before, snapshot(sdk), { destination, success: true, dispatched: false });
        return { success: true, message: 'Synthetic travel success without movement' };
    };
}

if (fault === 'dialog' || fault === 'late') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const dialog = this.getDialog();
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const selected = dialog?.options.find(option => re.test(option.text));
        if (!dialog?.isOpen || dialog.isWaiting || !dialog.pageId || !selected || !application.test(selected.text)) {
            return click.call(this, pattern);
        }
        const before = snapshot(this);
        if (fault === 'dialog') {
            BotSDK.prototype.clickDialogByText = click;
            record(before, snapshot(this), { option: selected.index, dispatched: false, reason: 'stale_dialog' });
            return { success: false, phase: 'validation', reason: 'stale_dialog', message: 'Synthetic stale application page' };
        }

        const result = await click.call(this, pattern);
        if (!result.success) return result;
        BotSDK.prototype.clickDialogByText = click;
        // A pending click can change the page token before the server replies.
        // Wait for a new, actionable page without the original application choice.
        for (;;) {
            const after = snapshot(this);
            if (after.tick > before.tick && after.dialog && after.pageId && after.pageId !== before.pageId &&
                !after.waiting && !after.application && this.getDialog()?.options.length) {
                record(before, after, { option: selected.index, dispatched: true });
                return result;
            }
            await this.waitForStateUpdate();
        }
    };
}

if (fault === 'gap-open' || fault === 'gap-closed') {
    // Follow only successful, guarded clicks. Both choices must have reached the
    // real client before any two-tick observation can be interrupted.
    const click = BotSDK.prototype.clickDialogByText;
    const wait = BotSDK.prototype.waitForTicks;
    let applicant: BotSDK | undefined;
    let continues = -1;
    let settled = false;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const selected = this.getDialog()?.options.find(o => re.test(o.text))?.text;
        const sent = await click.call(this, pattern);
        if (!sent.success || !selected) return sent;
        if (application.test(selected)) applicant = this;
        if (applicant === this) {
            if (selected === "I'll start looking for all those things then.") continues = 0;
            else if (continues >= 0 && selected === 'Click here to continue') continues++;
        }
        return sent;
    };
    BotSDK.prototype.waitForTicks = async function (ticks) {
        if (this !== applicant || ticks !== 2 || continues < 1) return wait.call(this, ticks);
        // Page 8 has its own post-click wait. Let it finish before targeting
        // continueDialog's separate confirmation that the dialogue stayed closed.
        if (fault === 'gap-closed' && continues === 2 && !settled) {
            const result = await wait.call(this, ticks);
            settled = true;
            return result;
        }
        const frame = snapshot(this);
        const hit = fault === 'gap-open' ? continues === 1 && frame.dialog
            : continues === 2 && settled && !frame.dialog;
        if (!hit || frame.journal !== 'in-progress' || frame.modal !== -1) return wait.call(this, ticks);
        BotSDK.prototype.clickDialogByText = click;
        BotSDK.prototype.waitForTicks = wait;
        const error = new Error('waitForTicks(2) safety timeout - no state updates received');
        record(frame, snapshot(this), { signal: error.message, page: 6 + continues, dispatched: false,
            lifeId: this.getState()?.player?.lifeId });
        // Observe a real advancing frame independently of the controller's receipt.
        const stop = this.onStateUpdate(state => {
            if (state.tick <= frame.tick) return;
            stop();
            auditEvent('check', 'heroes-gap-frame', { tick: state.tick, lifeId: state.player?.lifeId,
                hp: state.player?.hp, journal: state.questJournal?.[7363], inGame: state.inGame });
        });
        throw error;
    };
}

if (fault === 'restart') {
    // Hold the first live journal read before journalText can return the receipt.
    // Stop this controller only. The same Lite client remains in the world.
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (id) {
        const before = snapshot(this);
        const sent = await click.call(this, id);
        if (id !== 7363 || !sent.success) return sent;
        const receipt = await this.waitForCondition(s => s.questJournal?.[id] === 'in-progress' &&
            !!s.openQuestJournal && /Heroes' Quest/i.test(s.openQuestJournal.title));
        record(before, snapshot(this), { component: id, dispatched: true, lifeId: receipt.player?.lifeId,
            interruptedAt: 'journal-receipt', signal: 'SIGTERM' });
        process.kill(process.pid, 'SIGTERM');
        return new Promise<never>(() => {});
    };
}
