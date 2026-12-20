import { auditEvent } from '../../../../sdk/audit-trace';
import { continueDialog, type QuestContext } from '../shared';
import { blackArmIslandBank } from './black-arm-disguise';
import { blackFrame, carried, inMansion, inTreasure, type BlackArmRoute } from './black-arm-rooms';
import { heroesPartnerStatus, syncHeroesPartner } from './gang-partner-sync';
import { atGripWindow as atWindow, inGripRange } from './grip-window';

const quickLook = /^He won't notice me having a quick look\.$/i;
// m43_49 places gripcbshut with angle 3. Its rotated 1×2 footprint
// occupies (2775..2776,3196); only the north face permits interaction.
export const cupboardStand = [2775, 3197] as const;
const ring = 1588;
type Lure = { index: number; x: number; z: number };
// A journal read separates the two checkpoints. Grip can move or die while
// it is open. Keep this observation for the same client and life only.
const lured = new WeakMap<QuestContext['sdk'], Lure & { tick: number; lifeId: number }>();

async function mansion(route: BlackArmRoute) {
    if (inTreasure((await route.current()).player)) await route.cross('treasure', false);
    if (!inMansion((await route.current()).player)) await route.cross('mansion', true);
}

export async function summonGrip(ctx: QuestContext, route: BlackArmRoute, paired = false) {
    await mansion(route);
    await route.reach(...cupboardStand);
    if (!paired) {
        while (await syncHeroesPartner(ctx, 'cupboard-ready') === 'retry') {
            const s = await route.current();
            await route.observe(s.tick);
        }
    }
    let searches = 0;
    for (;;) {
        const before = await route.current();
        if (before.inventory.length >= 28) throw new Error('Need room for Grip’s keyring.');
        const target = before.nearbyNpcs.find(n => n.id === 792 && n.hp !== 0);
        if (!target) {
            await route.observe(before.tick);
            continue;
        }
        await route.current();
        const request = await route.interact(2775, 3196, { 2635: /^open$/i, 2636: /^search$/i });
        await continueDialog(ctx, [quickLook]);
        // summon_grip starts the walk after the player's last chat page.
        // Measuring from Open used up the observation window in dialogue
        // and sent another Search just before Grip reached the window.
        const dialogueEnd = (await route.current()).tick;
        searches++;
        for (;;) {
            const s = await route.current();
            const grip = s.nearbyNpcs.find(n => n.id === 792 && n.index === target.index);
            if (grip && atWindow(grip.tileX ?? grip.x, grip.tileZ ?? grip.z)) {
                const arrived = { npcId: 792, index: grip.index, x: grip.tileX ?? grip.x, z: grip.tileZ ?? grip.z,
                    cupboard: request.id, ...blackFrame(s) };
                lured.set(ctx.sdk, arrived);
                auditEvent('milestone', 'heroes-grip-lured', arrived);
                return arrived;
            }
            // Repeated searches can send Grip back and forth just west of the
            // window. Give him room to finish walking or return south before
            // asking again. Only the original window tiles count as a lure.
            if (s.tick >= dialogueEnd + 12) {
                const west = grip && (grip.tileX ?? grip.x) < 2776 && (grip.tileZ ?? grip.z) >= 3197;
                if (searches < 2 || !west || s.tick >= dialogueEnd + 36) break;
            }
            await route.observe(s.tick);
        }
    }
}

// grip.rs2 publishes a public pile at the NPC's death tile. Black Arm never
// attacks Grip. A missed pile needs another cooperative lure and defeat.
export async function collectGripKeyring(ctx: QuestContext, route: BlackArmRoute) {
    const { sdk } = ctx;
    const start = await route.current();
    const previous = lured.get(sdk);
    lured.delete(sdk);
    if (carried(start, ring)) {
        if ((await heroesPartnerStatus(ctx, 'black-arm'))?.signal === 'grip-defeated') {
            await route.reach(...cupboardStand);
            await syncHeroesPartner(ctx, 'keyring-ready');
        }
        return 'held';
    }
    if (start.inventory.length >= 28) throw new Error('Need room for Grip’s keyring.');
    if (!inMansion(start.player)) {
        if (await blackArmIslandBank(ctx, [ring])) return 'bank';
        throw new Error('Reach Grip’s cupboard before looking for the keyring.');
    }
    let source = 'drop';
    let last: Lure | undefined = previous?.lifeId === start.player.lifeId && previous.tick <= start.tick
        ? { index: previous.index, x: previous.x, z: previous.z } : undefined;
    let pending: number | undefined;
    for (;;) {
        const s = await route.current();
        if (carried(s, ring)) {
            if (pending === undefined || carried(s, ring) !== 1) throw new Error('Unverified keyring gain.');
            auditEvent('milestone', 'heroes-keyring-received', { ...last, itemId: ring, source,
                before: 0, after: 1, scanTick: pending, ...blackFrame(s) });
            if (await syncHeroesPartner(ctx, 'keyring-ready') !== 'ready')
                throw new Error('Phoenix has not confirmed the Grip defeat.');
            return source;
        }
        const grip = s.nearbyNpcs.find(n => n.id === 792);
        // A projectile can hit after Grip moves away from the window.
        // Follow only the same NPC and require the drop on its observed tile.
        if (grip && (last ? last.index === grip.index && inGripRange(grip.tileX ?? grip.x, grip.tileZ ?? grip.z)
                          : grip.inCombat && atWindow(grip.tileX ?? grip.x, grip.tileZ ?? grip.z))) {
            last = { index: grip.index, x: grip.tileX ?? grip.x, z: grip.tileZ ?? grip.z };
        }
        if (!grip || grip.hp === 0) {
            const peer = await heroesPartnerStatus(ctx, 'black-arm');
            if (!last && peer?.signal !== 'grip-defeated') {
                await route.observe(s.tick);
                continue;
            }
            const pile = (await sdk.scanGroundItems(10)).find(g => g.id === ring && g.count === 1 &&
                g.reachable === true && (last ? inGripRange(g.x, g.z) && last.x === g.x && last.z === g.z
                                              : atWindow(g.x, g.z)));
            if (route.stale()) continue;
            const before = await route.current();
            if (carried(before, ring)) continue;
            if (pile && (pending === undefined || before.tick >= pending + 6)) {
                if (before.inventory.length >= 28) throw new Error('Need room for Grip’s keyring.');
                pending = before.tick;
                const sent = await sdk.sendPickup(pile.x, pile.z, ring);
                auditEvent('check', 'heroes-keyring-pickup', { itemId: ring, x: pile.x, z: pile.z,
                    index: last?.index, source, success: sent.success, ...blackFrame(before) });
            }
        } else if (!grip.inCombat && (!last || !atWindow(grip.tileX ?? grip.x, grip.tileZ ?? grip.z))) {
            const defeated = (await heroesPartnerStatus(ctx, 'black-arm'))?.signal === 'grip-defeated';
            if (defeated) {
                await route.reach(...cupboardStand);
                await syncHeroesPartner(ctx, 'retry-lure');
            }
            const next = await summonGrip(ctx, route, !!last && !defeated);
            lured.delete(sdk);
            last = { index: next.index, x: next.x, z: next.z };
            pending = undefined;
            if (defeated) source = 'retry';
            continue;
        }
        await route.observe(s.tick);
    }
}

export async function takeCandles(ctx: QuestContext, route: BlackArmRoute) {
    const start = await route.current();
    if (carried(start, 1577) === 2) return 'held';
    if (carried(start, 1577)) throw new Error('Need exactly two candlesticks for the chest handoff.');
    if (!inTreasure(start.player)) throw new Error('Enter the treasure room before opening the chest.');
    if (start.inventory.length > 26) throw new Error('Need two free slots for Pete’s candlesticks.');
    // The room starts on door 2621 itself. The general route walker can
    // auto-open that door and leave the room before walking to the chest.
    let walking: number | undefined;
    let search: number | undefined;
    for (;;) {
        const before = await route.current();
        if (!inTreasure(before.player)) throw new Error('Left the treasure room before the chest search.');
        if (search !== undefined && before.dialog.isOpen) {
            const empty = [before.dialog.text, ...before.dialog.allComponents?.map(c => c.text) ?? []]
                .some(text => /The chest is empty\./i.test(text ?? ''));
            await continueDialog(ctx);
            if (empty) throw new Error('The chest is empty. Recover the banked candlesticks.');
            continue;
        }
        if (search !== undefined && carried(before, 1577) === 2) {
            auditEvent('milestone', 'heroes-chest-received', { itemId: 1577, before: 0, after: 2, ...blackFrame(before) });
            return 'search';
        }
        if (carried(before, 1577) || before.inventory.length > 26)
            throw new Error('The chest did not yield two candlesticks.');
        if (before.dialog.isWaiting || (search !== undefined && before.tick < search + 6)) {
            await route.observe(before.tick);
            continue;
        }
        if (before.player.worldX !== 2766 || before.player.worldZ !== 3198) {
            if (walking === undefined || before.tick >= walking + 8) {
                walking = before.tick;
                const sent = await ctx.sdk.sendWalk(2766, 3198);
                auditEvent('check', 'heroes-chest-approach', { x: 2766, z: 3198,
                    success: sent.success, ...blackFrame(before) });
            }
            await route.observe(before.tick);
            continue;
        }
        const result = await route.tryInteract(2766, 3199, { 2632: /^open$/i, 2633: /^search$/i },
            s => s.player.worldX === 2766 && s.player.worldZ === 3198 && !s.dialog.isOpen && !s.dialog.isWaiting &&
                !carried(s, 1577) && s.inventory.length <= 26);
        if (result?.id === 2633) search = result.tick;
        await route.observe(result?.tick ?? before.tick);
    }
}
