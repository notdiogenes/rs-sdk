// J1 D01 only. The setup process stops at the real Achietties help menu.
// The normal controller then inherits the page on the same LocalGame client.
import { auditEvent } from '../../../../sdk/audit-trace';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const mode = process.env.RS_HEROES_ICE_FAULT;
if (!/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '')) {
    throw new Error('The ice dialogue probe requires a disposable LocalGame.');
}

const help = [
    'Any hints on getting the thieves armband?',
    'Any hints on getting the feather?',
    'Any hints on getting the eel?',
    "I'll start looking for all those things then.",
];
function menu(s: BotWorldState | null) {
    const d = s?.dialog;
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questJournal?.[7363] !== 'in-progress' ||
        !d?.isOpen || d.isWaiting || !d.pageId || d.options.length !== help.length ||
        !d.options.every((o, i) => o.componentId !== undefined && o.text === help[i])) {
        throw new Error('Expected the live four-option Achietties help menu.');
    }
    return { tick: s.tick, revision: s.revision, lifeId: s.player.lifeId, pageId: d.pageId,
        options: d.options.map(o => ({ text: o.text, componentId: o.componentId })),
        journal: s.questJournal[7363], questPoints: s.questPoints };
}

if (mode === 'prepare-dialog' && import.meta.main) {
    const { runScript } = await import('../../../../sdk/runner');
    const { continueDialog } = await import('../../../tasks/quests/shared');
    const run = await runScript(async ctx => {
        const { bot, sdk } = ctx;
        const state = await sdk.waitForReady();
        if (state.questJournal?.[7363] !== 'in-progress' || state.dialog.isOpen ||
            state.inventory.some(item => item.id === 1583 || item.id === 1579)) {
            throw new Error('Expected an active account without the turn-in kit.');
        }
        const npc = sdk.findNearbyNpc(/^Achietties$/i);
        if (!npc || npc.id !== 796) throw new Error('Achietties is not at the guild.');
        const talk = await bot.talkTo(npc);
        if (!talk.success && !sdk.getDialog()?.isOpen) throw new Error(talk.message);
        // speak_achietties, unfinished branch: five Continue pages before p_choice4.
        await continueDialog(ctx, [], 5, /^Any hints on getting the thieves armband\?$/i);
        auditEvent('check', 'heroes-ice-help-open', { npc: npc.id, ...menu(sdk.getState()) });
    }, { printState: false });
    if (!run.success) throw run.error ?? new Error('Could not open the help menu.');
} else if (mode === 'dialog' && ['ice-kit', 'rockslide'].includes(process.env.RS_HEROES_STOP ?? '')) {
    // Delay only the first real dismissal. Never supply a page, close it on the
    // controller's behalf or mask an unexpected click.
    const close = BotSDK.prototype.sendCloseModal;
    BotSDK.prototype.sendCloseModal = async function () {
        BotSDK.prototype.sendCloseModal = close;
        const before = menu(this.getState());
        const after = menu(await this.waitForTicks(1));
        auditEvent('setback', 'heroes-ice-help-delay', { before, after });
        return close.call(this);
    };
} else {
    throw new Error('Expected the ice dialogue setup or its controller preload.');
}
