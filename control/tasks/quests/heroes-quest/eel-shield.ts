import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { resolveItemSupply } from '../../supply-sources';
import { continueDialog, questPhase, travel, walk, type QuestContext } from '../shared';
import { monitorEelRoute, resolveEelBank } from './eel-kit';
import { freshHeroesState } from './state';

const shield = 1540;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Source = 'held' | 'worn' | 'bank' | 'duke-reissue';
const wearing = (s: State) => s.equipment.some(i => i.slot === 5 && i.id === shield);
const carried = (s: State) => countItems(s.inventory, shield);
const frame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) });

// Use the castle landing from rune-mysteries.ts and Dragon Slayer's shield dialogue.
// The Duke checks carried and worn shields only. Check the bank before asking for another.
async function requestShield(ctx: QuestContext, current: () => Promise<State>) {
    const { sdk, bot } = ctx;
    if ((await current()).questJournal?.[7383] !== 'complete')
        throw new Error('Dragon Slayer must be complete for this Duke reissue.');
    questPhase('heroes-eel-duke-visit', 'Asking Duke Horacio for a replacement shield');
    await resolveEelBank(ctx, [], 1);
    const result = await resolveItemSupply(ctx, {
        name: 'Dragonfire shield', itemId: shield, count: () => countItems(sdk.getInventory(), shield),
        sources: [{ id: 'duke-reissue', async acquire() {
            await travel(ctx, 3205, 3209, 0, 1);
            const p = (await current()).player;
            if (p.level !== 1 || p.worldX !== 3205 || p.worldZ !== 3209)
                throw new Error('Missing Lumbridge castle landing.');
            await walk(ctx, 3210, 3220, 0);
            for (let attempt = 1; attempt <= 3; attempt++) {
                const before = await current();
                if (before.player.level !== 1 || before.inventory.length >= 28 || carried(before) || wearing(before) ||
                    before.questJournal?.[7383] !== 'complete') throw new Error('Duke reissue prerequisites changed.');
                const duke = before.nearbyNpcs.find(n => n.id === 741 && /^Duke Horacio$/i.test(n.name) &&
                    n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)));
                if (duke) {
                    const talk = await bot.talkTo(duke);
                    if (talk.success || (await current()).dialog.isOpen) {
                        await continueDialog(ctx, [/^I seek a shield that will protect me from the dragon's breath\.$/i]);
                        let after = await current();
                        if (!carried(after)) {
                            await sdk.waitForTicks(2);
                            after = await current();
                        }
                        if (carried(after) !== 1) throw new Error('Duke Horacio did not replace the shield.');
                        auditEvent('milestone', 'heroes-eel-duke', { npcId: duke.id, index: duke.index, itemId: shield,
                            before: 0, after: 1, acquired: 1, ...frame(after) });
                        return;
                    }
                }
                await sdk.waitForTicks(2);
            }
            throw new Error('Could not reach Duke Horacio.');
        } }],
    });
    if (result.shortage || result.source !== 'duke-reissue') throw new Error('Missing replacement shield.');
    await travel(ctx, 3205, 3209, 0, 0);
    if ((await current()).player.level !== 0) throw new Error('Did not return to the Lumbridge surface.');
}

export async function ensureHeroesEelShield(ctx: QuestContext): Promise<Source> {
    const current = monitorEelRoute(ctx, await freshHeroesState(ctx));
    const entry = await current();
    let source: Source;
    if (wearing(entry)) source = 'worn';
    else if (carried(entry)) source = 'held';
    else if (await resolveEelBank(ctx, [shield])) source = 'bank';
    else {
        await requestShield(ctx, current);
        source = 'duke-reissue';
    }
    const before = await current();
    if (!wearing(before)) {
        const item = before.inventory.find(i => i.id === shield);
        if (!item) throw new Error('Missing Dragonfire shield before equipping.');
        const action = await ctx.bot.equipItem(item);
        const changed = (s: State) => wearing(s) && carried(s) === carried(before) - 1;
        if (!changed(await current())) await ctx.sdk.waitForTicks(2);
        if (!changed(await current())) throw new Error('Unconfirmed Dragonfire shield equip: ' + action.message);
    }
    const ready = await current();
    if (!wearing(ready) || ctx.sdk.isBankOpen() || ready.dialog.isOpen || ready.dialog.isWaiting ||
        ready.modalInterface !== -1 || ready.modalOpen) throw new Error('Unverified shield handoff.');
    auditEvent('milestone', 'heroes-eel-shield-ready', { itemId: shield, source, wornSlot: 5, count: 1, ...frame(ready) });
    return source;
}
