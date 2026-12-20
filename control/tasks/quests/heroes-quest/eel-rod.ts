import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { readResumedHeroesJournal } from '../heroes-quest';
import { questPhase, travel, type QuestContext } from '../shared';
import { LostFishingSupply } from './eel-entry';
import { onHeroesEelDragonSide } from './eel-gate';
import { eelJournalItems, prepareHeroesEelKit, resolveEelBank } from './eel-kit';
import { clearEelInterface, eelCount, eelDrop, eelHandoff, eelReader, eelRecipe, eelShop, eelSpawn, eelSupply, eelTick,
    prepareHeroesEelOil } from './eel-oil';

type Read = Awaited<ReturnType<typeof eelReader>>;

async function fishingSupply(ctx: QuestContext, current: Read, itemId: 307 | 313) {
    if (eelCount(await current(), itemId)) return 'held';
    if (await resolveEelBank(ctx, [itemId])) return 'bank';
    const stackable = itemId === 313;
    const shops = [
        eelShop(ctx, current, { id: 'shop-fishingshop', itemId, stackable,
            npcId: 558, npc: /^Gerrant$/i, tile: [3013, 3225] }),
        eelShop(ctx, current, { id: 'shop-fishingshop2', itemId, stackable,
            npcId: 576, npc: /^Harry$/i, tile: [2834, 3445] }),
    ];
    if (itemId === 307) return eelSupply(ctx, current, itemId, [
        eelSpawn(ctx, current, 'spawn-m44-52-0-44-7', 307, 2860, 3335), ...shops,
    ]);
    return eelSupply(ctx, current, itemId, [
        ...shops,
        { id: 'drop-farmer', async acquire() {
            await travel(ctx, 3227, 3290);
            await eelDrop(ctx, current, itemId, [7]);
        } },
        { id: 'drop-man', async acquire() {
            await travel(ctx, 3221, 3219);
            await eelDrop(ctx, current, itemId, [1, 2, 3]);
        } },
    ]);
}

// oily_fishing_rod.rs2 consumes one plain rod and one oil and returns both
// the oily rod and an empty vial. Fishing bait remains a separate requirement.
export async function prepareHeroesEelRod(ctx: QuestContext) {
    const read = await eelReader(ctx);
    const entry = await read();
    const west = onHeroesEelDragonSide(entry.player);
    const current: Read = async () => {
        const s = await read();
        if (west && (!onHeroesEelDragonSide(s.player) || !s.equipment.some(i => i.slot === 5 && i.id === 1540)))
            throw new Error('Lost the dragon-side fishing approach or worn shield.');
        if (west && !eelCount(s, 313)) throw new LostFishingSupply('Missing bait on the dragon side.');
        return s;
    };
    questPhase('heroes-eel-rod', { state: auditState(entry) }, 'Preparing the oily fishing rod and bait');
    if (!eelCount(entry, 1583)) throw new Error('Need the fire feather before preparing the oily rod.');
    let source = 'held', baitSource = 'held';
    let hadRod = !!eelCount(entry, 1585);
    for (;;) {
        const s = await current();
        if (eelCount(s, 2149) || eelCount(s, 2148))
            return west ? { next: 'eel-fish' as const } : prepareHeroesEelKit(ctx);
        if (s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1) {
            await clearEelInterface(ctx, s);
            if ((await current()).tick === s.tick) await eelTick(ctx, s.tick);
            continue;
        }
        if (!eelCount(s, 1585)) {
            if (west) {
                // The quest journal includes bank stock. Check for an eel
                // or oily rod before consuming the carried ingredients.
                const [best] = eelJournalItems(await readResumedHeroesJournal(ctx));
                if (best === 2148 || best === 2149) return { next: 'eel-fish' as const };
                if (best !== 1582 || !eelCount(s, 1582) || !eelCount(s, 307))
                    throw new LostFishingSupply('Reconcile fishing supplies at the bank.');
            } else {
                if (await resolveEelBank(ctx, [1585])) {
                    source = 'bank';
                    continue;
                }
                if (!eelCount(await current(), 1582)) {
                    const prior = await prepareHeroesEelOil(ctx);
                    if (prior.next !== 'eel-rod') return prior;
                    continue;
                }
                await fishingSupply(ctx, current, 307);
            }
            const before = await current();
            if (!eelCount(before, 307) || !eelCount(before, 1582) || eelCount(before, 1585)) continue;
            source = hadRod ? 'recoat' : 'coat';
            if (await eelRecipe(ctx, current, source, [1582, 307], [1585, 229])) hadRod = true;
            continue;
        }
        hadRod = true;
        if (!eelCount(s, 313)) {
            baitSource = await fishingSupply(ctx, current, 313) ?? 'held';
            continue;
        }
        const result = { ...eelHandoff(s, 1585, source), next: west ? 'eel-fish' as const : 'eel-entry' as const,
            bait: eelCount(s, 313), baitSource };
        auditEvent('milestone', 'heroes-eel-rod-ready', { ...result, state: auditState(s) });
        return result;
    }
}
