import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { collectFlour, lumbridgeMill } from './quests/flour';
import { fillQuestWater } from './quests/quest-world-supplies';
import { buyQuestSupply, changeFloor, groundItem, prepareQuestStep, travel, type QuestContext } from './quests/shared';

const bread = 2309, dough = 2307, burnt = 2311, flour = 1933, pot = 1931, grain = 1947;
const bucket = 1925, jug = 1935, bucketWater = 1929, jugWater = 1937;
const names = new Map([
    [dough, 'Bread dough'], [flour, 'Pot of flour'], [pot, 'Pot'], [grain, 'Grain'],
    [bucket, 'Bucket'], [jug, 'Jug'], [bucketWater, 'Bucket of water'], [jugWater, 'Jug of water'],
]);
const chooseBread = /^bread dough\.?$/i;
type Tile = readonly [number, number];
const khazard = [2641, 3171] as const;
export const flourShops = [
    { id: 'khazard', tile: khazard, npc: /^Shop keeper$/i },
    { id: 'frenita', tile: [2566, 3098], npc: /^Frenita$/i },
    { id: 'wydin', tile: [3014, 3204], npc: /^Wydin$/i },
] as const;
const fountains: Tile[] = [[3221, 3226], [3221, 3210], [2556, 3113], [2640, 3311], [3292, 3172]];
const waterSpawns: { tile: Tile; item: RegExp }[] = [
    { tile: [2568, 3102], item: /^Jug of water$/i }, { tile: [3302, 3170], item: /^Jug of water$/i },
    { tile: [2820, 3452], item: /^Bucket of water$/i }, { tile: [2823, 3449], item: /^Bucket of water$/i },
];
// Ordinary ranges (2728) only. Fires cannot bake bread and the castle range is quest-gated.
export const ovens: Tile[] = [[3230, 3196], [2566, 3104], [2636, 3170], [2648, 3297], [2817, 3444],
    [3019, 3237], [3271, 3180], [3188, 3352]];

/** Bake one additional loaf, including when a previous loaf is reserved for a different handoff. */
export async function bakeBread(ctx: QuestContext, keep: RegExp): Promise<void> {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const player = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        const p = state?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost the active player while baking bread.');
        if (!state.inGame || sdk.getStateAge() > 10_000) throw new Error('Baking bread requires fresh game state.');
        return p;
    };
    const distance = ([x, z]: Tile) => {
        const p = player();
        return Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z));
    };
    const nearest = (tiles: Tile[]) => [...tiles].sort((a, b) => distance(a) - distance(b));
    const held = (...ids: number[]) => sdk.getInventory().find(item => ids.includes(item.id));
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const inputs = () => sdk.getInventory().filter(item => names.has(item.id) || [995, bread, burnt].includes(item.id))
        .map(({ id, count }) => ({ id, count }));
    const water = () => held(bucketWater, jugWater);
    const free = () => 28 - sdk.getInventory().length;
    const protect = new RegExp(`${keep.source}|^(?:Bread|Bucket of wax|Coins|${[...names.values()].join('|')})$`, 'i');
    // Mixing leaves both containers in the backpack. When baking multiple
    // loaves, bank used containers before they crowd out the next ingredients.
    const recyclable = (item: { id: number; name: string }) =>
        [pot, bucket, jug, burnt].includes(item.id) && !keep.test(item.name);
    const reserve = async (slots: number) => {
        if (free() < slots) await prepareQuestStep(ctx, { bank: 'nearest', keep: protect, slots, bankIfNeeded: recyclable });
    };
    async function attempt(source: string, tile: Tile | undefined, work: () => Promise<void>, done: () => boolean) {
        player();
        const before = auditFrame(sdk.getState()), carried = inputs();
        let reason;
        try {
            if (tile) await travel(ctx, ...tile, 2);
            player();
            await work();
        } catch (error) {
            player();
            reason = String(error);
        }
        player();
        const success = done();
        auditEvent(success ? 'check' : 'setback', 'bread-source', {
            source, tile, before, carried, after: auditFrame(sdk.getState()), received: inputs(), success, reason,
        });
        return success;
    }
    const buy = (id: number, npc: RegExp) => buyQuestSupply(ctx, npc, names.get(id)!, count(995));

    async function bankInputs() {
        const request = (id: number) => ({ id, name: names.get(id)!, count: 1 });
        await prepareQuestStep(ctx, {
            bank: 'nearest', keep: protect, withdraw: [request(dough)],
            slots: Math.min(3, free() + sdk.getInventory().filter(recyclable).length),
            bankIfNeeded: recyclable,
            selectWithdrawals: stock => {
                const banked = (...ids: number[]) => ids.find(id => stock.some(item => item.id === id && item.count > 0));
                if (banked(dough)) return [request(dough)];
                const needed: number[] = [];
                const take = (id?: number) => { if (id) needed.push(id); };
                if (!held(flour)) {
                    if (banked(flour)) take(flour);
                    else {
                        if (!held(pot)) take(banked(pot));
                        if (!held(grain)) take(banked(grain));
                    }
                }
                if (!water()) take(banked(bucketWater, jugWater) ?? (!held(bucket, jug) ? banked(bucket, jug) : undefined));
                return needed.slice(0, free()).map(request);
            },
        });
    }

    async function getFlour() {
        if (count(995) && !(held(pot) && held(grain))) {
            const shops = [...flourShops].sort((a, b) => distance(a.tile) - distance(b.tile));
            for (const { tile, npc } of shops) {
                if (await attempt('flour-shop', tile, () => buy(flour, npc), () => !!held(flour))) return;
            }
            if (!held(pot)) await attempt('pot-shop', khazard, () => buy(pot, /^Shop keeper$/i), () => !!held(pot));
        }
        const mill = () => collectFlour(ctx, reserve);
        const approach: Tile = held(pot) ? [lumbridgeMill.x, lumbridgeMill.z] : [3208, 3213];
        if (await attempt('flour-mill', approach, mill, () => !!held(flour))) return;
        if (!held(pot)) {
            await attempt('pot-spawn', [3148, 3211], () => groundItem(ctx, /^Pot$/i, 3148, 3211), () => !!held(pot));
        }
        // Reconcile an interrupted hop through the mill before checking the bin again.
        await leaveMill();
        if (!await attempt('flour-mill', undefined, mill, () => !!held(flour))) {
            throw new Error('The mill produced no pot of flour.');
        }
    }

    async function getWater() {
        const filled = () => !!water();
        const fill = (fountain: Tile) => attempt('water-fill', undefined, () => fillQuestWater(ctx, { fountain }), filled);
        const taps = nearest(fountains);
        if (held(bucket, jug) && await fill(taps.shift()!)) return;
        const routes = waterSpawns.map(({ tile, item }) => ({
            tile, run: () => attempt('water-spawn', tile, () => groundItem(ctx, item, ...tile), filled),
        }));
        if (!held(bucket, jug)) routes.push({ tile: [3221, 3226], run: () => fill([3221, 3226]) });
        if (count(995)) {
            const tile: Tile = [3304, 3123];
            for (const id of [jugWater, bucketWater]) {
                routes.push({ tile, run: () => attempt('water-shop', tile, () => buy(id, /^Shantay$/i), filled) });
            }
            routes.push({ tile: khazard, run: async () => {
                if (held(bucket, jug)) return false;
                for (const id of [bucket, jug]) {
                    if (await attempt('vessel-shop', khazard, () => buy(id, /^Shop keeper$/i), () => !!held(id))) {
                        return fill(nearest(taps)[0]!);
                    }
                }
                return false;
            } });
        }
        routes.sort((a, b) => distance(a.tile) - distance(b.tile));
        for (const route of routes) if (await route.run()) return;
        for (const fountain of taps) if (await fill(fountain)) return;
        throw new Error('Could not obtain a bucket or jug of water for bread.');
    }

    async function mix() {
        const choice = () => sdk.getDialog()?.options.some(option => chooseBread.test(option.text));
        if (!choice()) {
            const liquid = water(), powder = held(flour);
            if (!liquid || !powder) throw new Error('Missing water or pot of flour for bread dough.');
            const used = await sdk.sendUseItemOnItem(liquid.slot, powder.slot);
            if (!used.success) throw new Error(used.message);
            await sdk.waitForCondition(() => !!held(dough) || !!choice(), 5_000, { expectedTimeout: true });
        }
        if (held(dough)) return;
        const selected = await sdk.clickDialogByText(chooseBread);
        if (!selected.success) throw new Error(selected.message);
        await sdk.waitForCondition(() => !!held(dough), 5_000, { expectedTimeout: true });
    }

    async function leaveMill() {
        if (distance([lumbridgeMill.x, lumbridgeMill.z]) < 10) {
            while (player().level > 0) await changeFloor(ctx, 'down', lumbridgeMill.x, lumbridgeMill.z);
        }
    }
    const target = count(bread) + 1;
    await leaveMill();
    while (count(bread) < target) {
        player();
        if (!held(dough) && (!held(flour) || !water())) {
            const slots = free();
            await attempt('dough-bank', undefined, bankInputs, () => !!held(dough) || free() < slots);
        }
        if (!held(dough)) {
            // Mixing returns the empty pot and vessel alongside the dough.
            await reserve(1 + Number(!held(flour, pot)) + Number(!water() && !held(bucket, jug)));
            if (!held(flour)) await getFlour();
            if (!water()) await getWater();
            await reserve(1);
            for (let i = 0; i < 2 && !held(dough); i++) {
                if (await attempt('dough-mix', undefined, mix, () => !!held(dough))) break;
                await sdk.waitForTicks(1);
            }
            if (!held(dough)) throw new Error('Bread dough was not confirmed after mixing.');
        }
        const before = count(dough), burned = count(burnt);
        for (const tile of nearest(ovens)) {
            if (await attempt('bread-oven', tile, async () => {
                const range = (await sdk.scanNearbyLocs(8)).find(loc => loc.id === 2728 &&
                    loc.x === tile[0] && loc.z === tile[1] && loc.level === 0);
                if (!range) throw new Error('Range is unavailable.');
                const action = await bot.useItemOnLoc(held(dough)!, range);
                if (!action.success) throw new Error(action.message);
                await sdk.waitForCondition(() => count(dough) < before, 8_000, { expectedTimeout: true });
            }, () => count(dough) < before)) break;
        }
        if (count(dough) >= before) throw new Error('No available oven cooked the bread dough.');
        const success = count(bread) >= target;
        auditEvent(success ? 'milestone' : 'setback', 'bread-baked', {
            itemId: bread, success, burned: count(burnt) > burned, remaining: target - count(bread), state: auditFrame(sdk.getState()),
        });
    }
}
