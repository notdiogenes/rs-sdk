import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { cookAtRange } from '../../food-cooking';
import { resolveItemSupply } from '../../supply-sources';
import { questPhase, type QuestContext } from '../shared';
import { eelFrame, heroesEelDungeonStage } from './eel-entry';
import { locateHeroesEel, readEelPage, resupplyHeroesEel } from './eel-fish';
import { exitHeroesEelRoute } from './eel-gate';
import { eelJournalItems, heroesGangRoute, monitorEelRoute } from './eel-kit';
import { eelCount, eelHandoff } from './eel-oil';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState, visibleHeroesPlayer } from './state';

const raw = 2148, cooked = 2149;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Read = () => Promise<State>;

async function convert(ctx: QuestContext, current: Read, before: State) {
    const { sdk } = ctx;
    const amount = eelCount(before, raw);
    const unchanged = (s: State) => eelCount(s, raw) === amount && !eelCount(s, cooked);
    const nearby = await sdk.scanNearbyLocs(3);
    const localFire = nearby.some(l => l.id === 2732 && l.level === before.player.level && l.reachable === true);
    const localRange = nearby.some(l => l.id === 2728 && l.level === before.player.level && l.reachable !== false);
    const range = {
        id: 'range',
        async acquire() {
            if (!unchanged(await current())) return;
            // cooking_generic_lava_eel has the same output on either roll.
            await cookAtRange(ctx, raw, cooked, cooked);
        },
        recover: (e: unknown) => e instanceof Error && e.message === 'No available range cooked 2148.',
    };
    const fire = {
        id: 'fire',
        async acquire() {
            const fire = (await sdk.scanNearbyLocs(3)).find(l => l.id === 2732 && l.reachable === true);
            if (!fire || !visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) return;
            const start = await current();
            const item = start.inventory.find(i => i.id === raw);
            if (!item || !unchanged(start) || start.player.level !== fire.level) return;
            const sent = await ctx.bot.useItemOnLoc(item, fire);
            let after = await current();
            while (unchanged(after) && after.tick < start.tick + 6) {
                await observeHeroesTick(ctx, after.tick);
                after = await current();
            }
            auditEvent('check', 'heroes-eel-fire', { id: fire.id, x: fire.x, z: fire.z, success: sent.success,
                before: amount, raw: eelCount(after, raw), cooked: eelCount(after, cooked), state: auditState(after) });
        },
    };
    // Prefer the range when both are visible. Use a nearby active fire
    // before traveling to a distant oven and rescan in case it went out.
    const result = await resolveItemSupply(ctx, {
        name: 'Cooked lava eel', itemId: cooked, count: () => countItems(sdk.getInventory(), cooked),
        sources: localFire && !localRange ? [fire, range] : [range, fire],
    });
    const after = await current();
    const consumed = amount - eelCount(after, raw), acquired = eelCount(after, cooked);
    auditEvent('check', 'heroes-eel-conversion', { source: result.source, raw, cooked, consumed, acquired,
        state: auditState(after) });
    if (consumed !== 1 || acquired !== 1 || !result.source)
        throw new Error('Could not verify one raw lava eel converted to 2149.');
    return result.source;
}

export async function continueHeroesEelCook(ctx: QuestContext) {
    const current = monitorEelRoute(ctx, await freshHeroesState(ctx));
    const start = await current();
    questPhase('heroes-eel-cook', { ...eelFrame(start), state: auditState(start) }, 'Returning to cook the lava eel');
    await exitHeroesEelRoute(ctx);
    if (heroesEelDungeonStage((await current()).player)) throw new Error('Still in the dungeon before cooking.');
    let replacement = false;
    for (;;) {
        const stock = await locateHeroesEel(ctx, current);
        if (!stock) return resupplyHeroesEel(ctx, current, 'no carried or banked eel');
        const before = await current();
        const needsCooking = stock.id === raw;
        if (needsCooking && (before.skills.find(skill => skill.name === 'Cooking')?.level ?? 0) < 53)
            throw new Error('Need Cooking 53 for a lava eel.');
        const method = needsCooking ? await convert(ctx, current, before) : stock.source;
        const page = await readEelPage(ctx);
        const after = await current();
        if (!eelCount(after, cooked)) {
            auditEvent('setback', 'heroes-eel-cooked-lost', { method, state: auditState(after) });
            replacement = true;
            continue;
        }
        if (eelJournalItems(page)[0] !== cooked || after.dialog.isOpen || after.dialog.isWaiting ||
            after.modalOpen || after.modalInterface !== -1 || ctx.sdk.isBankOpen())
            throw new Error('Could not verify the cooked lava eel journal handoff.');
        const source = replacement && needsCooking ? 'recook' : method;
        const result = { next: heroesGangRoute(page), ...eelHandoff(after, cooked, source), method,
            raw: eelCount(after, raw), consumed: Number(needsCooking) } as const;
        auditEvent('milestone', 'heroes-eel-cook-ready', { ...result, page, state: auditState(after) });
        return result;
    }
}
