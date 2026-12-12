import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { PlayerState } from '../../../../sdk/types';
import { continueDialog, travel, walk, type QuestContext } from '../shared';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState, visibleHeroesPlayer } from './state';

export type BlackArmState = Awaited<ReturnType<typeof freshHeroesState>>;
export type BlackArmRoute = Awaited<ReturnType<typeof blackArmRooms>>;
export const blackFrame = (s: BlackArmState) => ({ tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) });
export const carried = (s: BlackArmState, id: number) => countItems(s.inventory, id);
export const inTreasure = (p: PlayerState) => p.level === 0 &&
    p.worldX >= 2764 && p.worldX <= 2773 && p.worldZ >= 3196 && p.worldZ <= 3199;
export const inMansion = (p: PlayerState) => p.level === 0 &&
    p.worldX >= 2759 && p.worldX <= 2782 && p.worldZ >= 3188 && p.worldZ <= 3199;
// m43_49 has a west-facing door on the east wing. The two rooms
// connect north of the open courtyard at (2810,3170).
export const gruborOutside = [2810, 3170] as const;
export const inHideout = ({ worldX: x, worldZ: z, level }: PlayerState) => level === 0 &&
    x >= 2805 && x <= 2815 && z <= 3178 && z >= (x <= 2808 ? 3170 : x <= 2810 ? 3174 : 3167);
const doors = {
    hideout: { id: 2626, x: 2811, z: 3170, outside: gruborOutside, inside: [2811, 3170] },
    mansion: { id: 2627, x: 2774, z: 3187, outside: [2774, 3187], inside: [2774, 3188] },
    treasure: { id: 2621, x: 2764, z: 3197, outside: [2763, 3197], inside: [2764, 3197] },
} as const;
const near = (p: PlayerState, x: number, z: number) => Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z));

export async function blackArmRooms(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const entry = await freshHeroesState(ctx);
    const observe = (tick: number) => observeHeroesTick(ctx, tick);
    const stale = () => !visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000;
    async function current() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== entry.player.lifeId || s.questJournal?.[7363] !== 'in-progress' ||
            s.questPoints !== entry.questPoints) throw new Error('Player or quest changed on the Black Arm route.');
        for (const id of [1583, 2149, 1579, 1588]) if (carried(s, id) < carried(entry, id))
            throw new Error('Lost protected Heroes’ Quest item ' + id);
        return s;
    }
    async function reach(x: number, z: number, tolerance = 0) {
        const s = await current();
        if (s.player.level !== 0 || near(s.player, x, z) > 80) await travel(ctx, x, z, tolerance);
        else if (near(s.player, x, z) > tolerance) await walk(ctx, x, z, tolerance);
        const after = await current();
        if (after.player.level !== 0 || near(after.player, x, z) > tolerance)
            throw new Error('Unconfirmed Black Arm approach at ' + x + ',' + z);
        return after;
    }
    async function directStep(x: number, z: number, event: string) {
        let walking: number | undefined;
        for (;;) {
            const s = await current();
            if (s.player.level !== 0 || s.dialog.isOpen || s.dialog.isWaiting)
                throw new Error('Unexpected dialogue or floor at Grubor’s door.');
            if (!near(s.player, x, z)) return s;
            if (walking === undefined || s.tick >= walking + 8) {
                walking = s.tick;
                const sent = await sdk.sendWalk(x, z);
                auditEvent('check', event, { x, z, success: sent.success, ...blackFrame(s) });
            }
            await observe(s.tick);
        }
    }
    async function approachGrubor() {
        const s = await current();
        if (s.player.level === 0 && !near(s.player, ...gruborOutside)) return s;
        // Routing to the door itself invokes Open while still approaching.
        // Stop before the courtyard, then use the unobstructed diagonal.
        await reach(2807, 3167);
        return directStep(...gruborOutside, 'heroes-grubor-approach');
    }
    async function talk(id: number, x: number, z: number, choices: RegExp[]) {
        if (id === 790 && !near((await current()).player, ...doors.hideout.inside))
            await directStep(2812, 3173, 'heroes-trobert-approach');
        for (;;) {
            const s = await current();
            if (s.dialog.isOpen || s.dialog.isWaiting) {
                await continueDialog(ctx, choices);
                return current();
            }
            const before = await reach(x, z, 2);
            const npc = before.nearbyNpcs.find(n => n.id === id && n.reachable !== false &&
                n.optionsWithIndex.some(o => o.opIndex === 1 && /^talk-to$/i.test(o.text)));
            if (!npc) {
                await observe(before.tick);
                continue;
            }
            const response = await bot.talkTo(npc);
            auditEvent('check', 'heroes-black-arm-talk', { id, index: npc.index, x: npc.x, z: npc.z,
                success: response.success, ...blackFrame(before) });
            if (response.success || (await current()).dialog.isOpen) {
                await continueDialog(ctx, choices);
                return current();
            }
            await observe(before.tick);
        }
    }
    // A scan can span a server update. Recheck the approach and any pending
    // effect after it returns, before dispatching a potentially reversing click.
    async function tryInteract(x: number, z: number, choices: Readonly<Record<number, RegExp>>,
        ready: (s: BlackArmState) => boolean, key?: number) {
        const scan = await sdk.scanNearbyLocs(6);
        if (stale()) return;
        const s = await current();
        if (!ready(s)) return;
        if (s.player.level !== 0 || near(s.player, x, z) > 4) throw new Error('Wrong side of the Black Arm interaction.');
        const loc = scan.find(l => l.x === x && l.z === z && l.level === 0 && l.reachable !== false &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && choices[l.id]?.test(o.text)));
        if (!loc) return;
        const item = key ? s.inventory.find(i => i.id === key) : undefined;
        if (key && !item) throw new Error('Missing Grip’s keyring at the treasure door.');
        const result = item ? await sdk.sendUseItemOnLoc(item.slot, x, z, loc.id) : await sdk.sendInteractLoc(x, z, loc.id, 1);
        auditEvent('check', 'heroes-black-arm-loc', { id: loc.id, x, z, itemId: item?.id, itemSlot: item?.slot,
            optionIndex: item ? undefined : 1, success: result.success, ...blackFrame(s) });
        return { id: loc.id, tick: s.tick };
    }
    async function interact(x: number, z: number, choices: Readonly<Record<number, RegExp>>) {
        for (;;) {
            const s = await current();
            const sent = await tryInteract(x, z, choices, () => true);
            if (sent) return sent;
            await observe(s.tick);
        }
    }
    async function cross(name: keyof typeof doors, entering: boolean) {
        const door = doors[name];
        const [x, z] = entering ? door.outside : door.inside;
        const [dx, dz] = entering ? door.inside : door.outside;
        const key = name === 'treasure' && entering ? 1588 : undefined;
        // The walker can auto-open a door even when its destination is
        // the adjacent tile. In the mansion let it handle the interior
        // door at (2767,3194), then use sendWalk down the clear corridor.
        const mansionExit = name === 'mansion' && !entering;
        const directApproach = mansionExit || (x === door.x && z === door.z);
        if (name === 'hideout' && entering) await approachGrubor();
        else if (mansionExit) {
            const p = (await current()).player;
            if (p.worldX !== x || p.worldZ > 3191) await reach(2774, 3191);
        } else if (!directApproach) await reach(x, z);
        else if (near((await current()).player, x, z) > 12) await reach(x, z, 3);
        let walking: number | undefined;
        let pending: number | undefined;
        for (;;) {
            const s = await current();
            if (s.player.level !== 0) throw new Error('Unexpected floor at Black Arm door ' + door.id);
            if (!near(s.player, dx, dz)) {
                if (key && !carried(s, key)) throw new Error('Grip’s keyring was lost at the treasure door.');
                auditEvent('check', 'heroes-black-arm-crossed', { id: door.id, entering, x: dx, z: dz, ...blackFrame(s) });
                return s;
            }
            if (s.dialog.isOpen) throw new Error('Unverified Black Arm door access ' + door.id);
            if (near(s.player, x, z)) {
                if (!directApproach || pending !== undefined) throw new Error('Unexpected Black Arm door landing ' + door.id);
                if (walking === undefined || s.tick >= walking + 8) {
                    walking = s.tick;
                    const moved = await sdk.sendWalk(x, z);
                    auditEvent('check', 'heroes-black-arm-approach', { id: door.id, entering, x, z,
                        success: moved.success, ...blackFrame(s) });
                }
                await observe(s.tick);
                continue;
            }
            // open_and_close_door rotates the replacement for three ticks.
            if (pending === undefined || s.tick >= pending + 6) {
                const sent = await tryInteract(door.x, door.z, { [door.id]: /^open$/i },
                    now => !near(now.player, x, z) && !now.dialog.isOpen && !now.dialog.isWaiting, key);
                if (sent) {
                    pending = sent.tick;
                    continue;
                }
            }
            await observe(s.tick);
        }
    }
    return { current, reach, observe, talk, interact, tryInteract, cross, stale, approachGrubor };
}

export async function leaveHeroesMansion(ctx: QuestContext) {
    const route = await blackArmRooms(ctx);
    if (inTreasure((await route.current()).player)) await route.cross('treasure', false);
    if (inMansion((await route.current()).player)) await route.cross('mansion', false);
}
