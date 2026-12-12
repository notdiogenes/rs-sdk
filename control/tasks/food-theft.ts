import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { FoodSource } from './food';
import { cookAtRange } from './food-cooking';
import { leaveFishMarket } from './food-merchants';
import { readQuest, travel, type QuestContext } from './quests/shared';

// skill_thieving/configs/{stalls/stealing,chests/trapped_chest}.dbrow.
// Enter only from the actual local market or the castle's upper treasure room.
const stalls = [
    { key: 'viking', loc: 4277, x: 2638, z: 3672, stand: [2637, 3672] },
    { key: 'misc', loc: 4705, x: 2519, z: 3866, stand: [2521, 3866] },
    { key: 'etc', loc: 4707, x: 2606, z: 3876, stand: [2607, 3878] },
] as const;
const fish = [
    { raw: 331, cooked: 329, burnt: 343, level: 25 },
    { raw: 359, cooked: 361, burnt: 367, level: 30 },
    { raw: 377, cooked: 379, burnt: 381, level: 40 },
] as const;
const chest = { key: 'castle', loc: 2570, x: 2588, z: 3291, stand: [2589, 3291] } as const;
type Site = typeof chest | typeof stalls[number];
type Ingredient = { raw: number; cooked: number; burnt: number; level: number };

export function fishTheftSources(ctx: QuestContext): FoodSource[] {
    const { sdk, bot } = ctx;
    function provider(site: Site, recipe: Ingredient): FoodSource {
        const { raw, cooked, burnt } = recipe;
        const { x, z, key, loc } = site;
        const castle = key === 'castle', floor = Number(castle);
        const id = (castle ? 'castle-' : 'stall-' + key + '-') + raw;
        const count = (i: number) => countItems(sdk.getInventory(), i);
        function blocked() {
            const p = sdk.getState()?.player;
            if (!p || p.isDead || p.hp <= 15 || p.combat?.inCombat || p.level !== floor ||
                Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z)) > 8) return 'Not at an accessible fish source';
            if (!castle && readQuest(ctx, 10115) !== 'complete') return 'Fremennik access or return voyage unavailable';
            if ((sdk.getSkill('Thieving')?.level ?? 0) < (castle ? 72 : 42)) return 'Insufficient Thieving';
            if ((sdk.getSkill('Cooking')?.level ?? 0) < recipe.level) return 'Insufficient Cooking';
            if (count(raw)) return 'Raw ingredient already carried';
            if (sdk.getInventory().length + (castle ? 4 : 1) > 28) return 'Insufficient space for theft';
        }
        return { id, blocked, work: async () => {
            const life = sdk.getState()?.player?.lifeId;
            const state = () => {
                throwIfExecutionAborted();
                const s = sdk.getState(), p = s?.player;
                if (!s?.inGame || !p || p.lifeId !== life || p.isDead || p.hp <= 0 || sdk.getStateAge() >= 2000)
                    throw new Error('Lost player during food theft');
                return s;
            };
            const check = () => {
                state();
                const reason = blocked();
                if (reason) throw new Error(reason);
            };
            check();
            const [sx, sz] = site.stand;
            await travel(ctx, sx, sz, 0, floor);
            check();
            const find = async () => (await sdk.scanNearbyLocs(6)).find(l => l.id === loc && l.x === x &&
                l.z === z && l.level === floor && l.reachable !== false && l.optionsWithIndex.some(o =>
                    o.opIndex === 2 && (castle ? /^Search for traps$/i : /^Steal-from$/i).test(o.text)));
            let target = await find();
            if (!target && !castle) {
                // Fish stalls are replaced with an empty table for 32 ticks.
                await sdk.waitForTicks(32);
                check();
                target = await find();
            }
            check();
            const before = state(), p = before.player!;
            if (!target || p.worldX !== sx || p.worldZ !== sz) throw new Error('Missing local fish target');
            const original = (i: number) => countItems(before.inventory, i);
            const action = await sdk.sendInteractLoc(x, z, loc, 2);
            if (!action.success) throw new Error(action.message);
            if (castle) {
                // The reward arrives before the mandatory second trap and teleport.
                const landed = () => {
                    const player = state().player!;
                    return player.level === 0 && player.worldX === 2696 && player.worldZ === 3281;
                };
                await sdk.waitForCondition(landed, 12000);
                if (!landed() || count(995) !== original(995) + 1000 || count(449) !== original(449) + 1 ||
                    count(1623) !== original(1623) + 1) throw new Error('Unconfirmed castle chest loot or landing');
            } else {
                await sdk.waitForTicks(4);
                state();
                // A different raw fish is a miss. Discard only the newly occupied
                // slot so repeated misses cannot fill the pack or consume supplies.
                if (!count(raw)) {
                    const extra = sdk.getInventory().find(i => fish.some(f => f.raw === i.id) &&
                        !before.inventory.some(old => old.slot === i.slot) && count(i.id) === original(i.id) + 1);
                    auditEvent('setback', 'food-stall-miss', { source: id, itemId: raw,
                        received: extra?.id, state: auditFrame(state()) });
                    if (extra) await bot.dropItem(extra, 1);
                    throw new Error('No requested fish from stall');
                }
            }
            if (count(raw) !== 1) throw new Error('Unconfirmed raw fish');
            auditEvent('check', 'food-theft', { source: id, itemId: raw, loc, x, z, level: floor,
                before: auditFrame(before), after: auditFrame(state()), acquired: count(raw) - original(raw),
                coins: count(995) - original(995), ore: count(449) - original(449), gem: count(1623) - original(1623) });
            if (!castle) await leaveFishMarket(ctx, { key, id, itemId: raw });
            if (state().player!.level !== 0 || count(raw) !== 1) throw new Error('Missing mainland cooking input');
            auditEvent('check', 'food-cooking-input', { source: id, raw, cooked, before: 0, after: count(raw),
                acquired: count(raw), requested: 1, path: [id, raw, cooked], state: auditFrame(state()) });
            await cookAtRange(ctx, raw, cooked, burnt);
        } };
    }
    return [...stalls.flatMap(s => fish.map(recipe => provider(s, recipe))),
        provider(chest, { raw: 383, cooked: 385, burnt: 387, level: 80 })];
}
