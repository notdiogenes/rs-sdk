import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { onKaramja } from './bread-merchants';
import { FoodDropMiss, foodDropBlocker, gatherFoodDrop } from './food-drops';
import { buyLocalFood, localFoodBlocker, type LocalFoodShop } from './food-merchants';
import { prepareQuestStep, travel, type QuestContext } from './quests/shared';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';

const hat = 1949, tin = 1887;
const shop: LocalFoodShop = { id: 'chef-varrock', key: 'varrock', npcId: 554, npc: /^Fancy dress shop owner$/i,
    tile: [3281, 3398], itemId: hat };
const drops = [
    ['drop-goblin-1949', [100, 101, 102], 18],
    ['drop-imp-1949', [708], 10],
    ['drop-pirate-1949', [183], 35],
] as const;

// Only a local opportunity. The ship to Ardougne must remain affordable.
export function nearBrimhavenPirates(ctx: QuestContext) {
    const s = ctx.sdk.getState(), p = s?.player;
    return !!s && !!p && p.level === 0 && p.worldX >= 2752 && p.worldX <= 2820 && p.worldZ >= 3150 && p.worldZ <= 3200 &&
        countItems(s.inventory, 995) >= 30 && !!s.nearbyNpcs?.some(n => n.id === 183 && n.distance <= 10);
}

/** Resolve the access requirement only when a cake tin is actually missing. */
export async function guildCakeTin(ctx: QuestContext, keep: RegExp, stock?: ReadonlyMap<number, number>,
    unavailable?: ReadonlyMap<string, string>) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== life ||
            sdk.getStateAge() >= 2_000) throw new Error('Lost active player during guild visit.');
        return s;
    }
    const count = (id: number) => countItems(current().inventory, id);
    const head = () => sdk.getEquipment().find(i => i.slot === 0);
    const worn = () => head()?.id === hat;
    const cooking = () => sdk.getSkill('Cooking')?.level ?? 0;
    if (count(tin)) return;
    if (cooking() < 32 || head() && !worn()) throw new Error('Require Cooking 32 and a free hat slot.');
    if (current().player!.level !== 0 || current().inventory.length >= 28) throw new Error('No room or wrong floor.');
    let source = worn() ? 'worn' : 'held';
    const start = auditFrame(current());
    if (!worn() && !count(hat)) {
        const sources: ItemSupplySource[] = [
            { id: 'chef-bank', unavailable: () => stock && !stock.get(hat) ? 'No banked hat' :
                onKaramja(ctx) ? 'Off mainland' : undefined, recover: () => !count(hat),
                acquire: () => prepareQuestStep(ctx, { bank: 'nearest', keep,
                    withdraw: [{ id: hat, name: "Chef's hat", count: 1 }] }) },
            { id: shop.id, unavailable: () => localFoodBlocker(ctx, shop), recover: () => !count(hat),
                acquire: () => buyLocalFood(ctx, shop, () => Number(!count(hat))) },
            ...drops.map(([id, ids, hp]) => {
                const blocked = () => {
                    const p = current().player!;
                    if (p.level !== 0 || p.worldZ >= 3520) return 'Outside supported area';
                    if (id === 'drop-pirate-1949' && !nearBrimhavenPirates(ctx)) return 'No nearby pirate or return fare';
                    return foodDropBlocker(ctx, ids, hat, hp);
                };
                return { id, unavailable: blocked, recover: () => !count(hat), acquire: async () => {
                    try {
                        await gatherFoodDrop(ctx, id, ids, hat, hp);
                    } catch (error) {
                        if (!(error instanceof FoodDropMiss) || blocked()) throw error;
                        await gatherFoodDrop(ctx, id, ids, hat, hp);
                    }
                } };
            }),
        ];
        const result = await resolveItemSupply(ctx, { name: 'chef hat', itemId: hat, count: () => count(hat),
            sources: sources.map(s => ({ ...s, unavailable: () => unavailable?.get(s.id) ?? s.unavailable?.() })) });
        if (!result.source || count(hat) !== 1) throw new Error('No confirmed chef hat supply.');
        source = result.source;
    }
    if (source.startsWith('drop-') && current().player!.combat.inCombat)
        await sdk.waitForCondition(() => !current().player!.combat.inCombat, 8_000);
    const before = count(hat);
    if (!worn()) {
        const item = current().inventory.find(i => i.id === hat);
        if (!item || head() || current().player!.combat.inCombat) throw new Error('Cannot wear the chef hat.');
        const result = await bot.equipItem(item);
        if (!result.success || !worn() || count(hat) !== before - 1) throw new Error('Unconfirmed chef hat equip.');
    }
    auditEvent('check', 'food-chef-hat', { source, itemId: hat, slot: 0, start, before, after: count(hat),
        state: auditFrame(current()) });
    if (onKaramja(ctx)) {
        const coins = count(995), before = auditFrame(current());
        if (coins < 30) throw new Error('Missing ship fare.');
        await travel(ctx, 2683, 3271, 0);
        const p = current().player!;
        if (p.level !== 0 || p.worldX !== 2683 || p.worldZ !== 3271 || coins - count(995) !== 30)
            throw new Error('Unverified Ardougne landing.');
        auditEvent('check', 'food-chef-ship', { source, before, spent: coins - count(995), after: auditFrame(current()) });
    }

    // Automatic travel can reopen the entrance from the inside. Walk only
    // between verified tiles once through the door, never onto the tin table.
    function at(x: number, z: number, level: number) {
        const p = current().player!;
        return p.worldX === x && p.worldZ === z && p.level === level;
    }
    async function arrive(x: number, z: number, level: number) {
        if (!at(x, z, level)) await sdk.waitForCondition(() => at(x, z, level), 8000);
        if (!at(x, z, level)) throw new Error(`Unconfirmed guild arrival at ${x}, ${z}, plane ${level}.`);
    }
    async function walkInside(x: number, z: number, level: number) {
        if (at(x, z, level)) return;
        if (current().player!.level !== level) throw new Error('Wrong guild floor.');
        const result = await sdk.sendWalk(x, z);
        if (!result.success) throw new Error(result.message);
        await arrive(x, z, level);
    }
    async function useLoc(x: number, z: number, level: number, id: number) {
        // open_and_close_door temporarily replaces chefdoor with an invisible wall for three ticks.
        for (let retry = 0; retry <= 4; retry++) {
            const loc = (await sdk.scanNearbyLocs(6)).find(l => l.id === id && l.level === level && l.x === x && l.z === z);
            if (current().player!.level !== level) throw new Error('Unexpected guild floor change.');
            if (loc) {
                const result = await sdk.sendInteractLoc(x, z, id, 1);
                if (!result.success) throw new Error(result.message);
                return;
            }
            if (retry < 4) await sdk.waitForTicks(1);
        }
        throw new Error(`Guild location ${id} unavailable at ${x}, ${z}, plane ${level}.`);
    }
    async function cross(entering: boolean) {
        const from = entering ? 3443 : 3444, to = entering ? 3444 : 3443;
        if (entering) await travel(ctx, 3143, from, 0);
        else await walkInside(3143, from, 0);
        const before = auditFrame(current());
        if (!at(3143, from, 0) || entering && (!worn() || cooking() < 32)) throw new Error('Invalid guild approach.');
        await useLoc(3143, 3444, 0, 2712);
        await arrive(3143, to, 0);
        if (!worn()) throw new Error('Missing chef hat after crossing.');
        auditEvent('check', 'food-chef-door', { entering, hat, cooking: cooking(), before,
            after: auditFrame(current()) });
    }

    // stairs.rs2 sends both directions to the west face of the spiral stairs.
    async function climb(up: boolean) {
        const level = up ? 0 : 1, id = up ? 1738 : 1740, z = up ? 3447 : 3448;
        await walkInside(3143, 3448, level);
        const before = auditFrame(current());
        await useLoc(3144, z, level, id);
        await arrive(3143, 3448, 1 - level);
        auditEvent('check', 'food-chef-stairs', { up, id, before, after: auditFrame(current()) });
    }

    await cross(true);
    try {
        await climb(true);
        await walkInside(3141, 3451, 1);
        for (let attempt = 1; attempt <= 23; attempt++) {
            const item = (await sdk.scanGroundItems(5)).find(i => i.id === tin && i.x === 3141 && i.z === 3452);
            if (current().player!.level !== 1 || !worn()) throw new Error('Missing guild access.');
            if (item) {
                const result = await bot.pickupItem(item);
                if (count(tin) === 1) {
                    auditEvent('milestone', 'quest-ground-item-picked', { source: 'tin-guild', id: tin, attempt,
                        x: item.x, z: item.z, level: 1, state: auditFrame(current()) });
                    return;
                }
                if (result.reason !== 'taken_by_other') throw new Error(result.message);
            }
            await sdk.waitForTicks(5);
        }
        throw new Error('No guild tin available.');
    } catch (error) {
        auditEvent('setback', 'food-chef-visit', { reason: String(error), state: auditFrame(current()) });
        throw error;
    } finally {
        if (current().player!.level === 1) await climb(false);
        await cross(false);
    }
}
