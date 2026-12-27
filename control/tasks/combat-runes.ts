import { shopRuneSupply } from './rune-supply';
import { collectSpawn } from './quest-gear';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import { questSpellLoadouts } from './quests/quest-combat';
import { itemNamed, lootFromNpc, type QuestContext } from './quests/shared';
import { toolkitSupplies } from './quests/toolkit-quest';
import { countItems } from '../../sdk/action-quantity';

type Tile = readonly [number, number];
export async function ensureCombatRunes(ctx: QuestContext, hitpoints: number, beforeTravel: () => Promise<void>) {
    const count = (id: number) => countItems(ctx.sdk.getInventory(), id);
    const runeSpawns = new Map<number, Tile[]>([[554, [[3304, 3311]]], [556, [[3150, 3247], [2938, 3158]]], [558, [[3206, 3208]]]]);


    for (const loadout of questSpellLoadouts(ctx, hitpoints).slice().reverse()) {
        const runes = loadout.map(shopRuneSupply);
        const ready = () => runes.every(entry => count(entry.id) >= entry.count);
        const result = await resolveItemSupply(ctx, {
            name: 'Combat rune loadout', count: () => Number(ready()),
            sources: [
                { id: 'shop-runes', acquire: () => toolkitSupplies(ctx, runes, {
                    bank: 'nearest', beforeBank: beforeTravel, keep: /.*/,
                }), recover: e => e instanceof Error },
                { id: 'collect-runes', async acquire() {
                    await beforeTravel();
                    for (const entry of runes) {
                        const spawns = runeSpawns.get(entry.id);
                        const sources: ItemSupplySource[] = [];
                        if (spawns) sources.push({ id: 'rune-spawns', acquire: () => collectSpawn(ctx, entry, spawns, 4, entry.count) });
                        if ([554, 556, 558].includes(entry.id)) sources.push({
                            id: 'low-level-wizard-drops', recover: e => e instanceof Error,
                            acquire: () => lootFromNpc(ctx, itemNamed(entry.name), /^(?:Wizard|Dark wizard)$/i, 3113, 3163, entry.count),
                        });
                        const stack = await resolveItemSupply(ctx, {
                            name: entry.name, itemId: entry.id, target: entry.count, count: () => count(entry.id), sources,
                        });
                        if (stack.shortage) break;
                    }
                } },
            ],
        });
        if (!result.shortage) return;
    }
    throw new Error('Could not gather a complete combat rune loadout.');
}
