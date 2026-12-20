import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditState } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { continueDialog, openNearestQuestBank, questPhase, talk, travel, walk, type QuestContext } from './quests/shared';
import { resolveItemSupply } from './supply-sources';

// m47_54. Both items are called Monk's robe. The eastern table blocks
// movement, so stand one tile west and match the exact id and ground tile.
const robes = [{ id: 544, slot: 4, z: 3487 }, { id: 542, slot: 7, z: 3488 }] as const;
type Piece = typeof robes[number];
type Source = 'worn' | 'pack' | 'bank' | 'monastery';
const stand = { x: 3057, z: 3484 };
const join = /^Well can I join your order\?$/i;
const heal = /^Can you heal me\?/i;
const abbot = /^Abbot Langley$/i;

// Reuse the same ladder, membership and life checks for Brother Jered.
// The caller lists the items that its own verified transactions may consume.
export function monasteryAccess(ctx: QuestContext, journal: number | undefined, consumables: readonly number[]) {
    const { sdk, bot } = ctx;
    const entry = sdk.getState();
    if (!entry?.player || entry.player.level !== 0) throw new Error('Start the monastery visit on the mainland.');
    const { lifeId } = entry.player;
    const { questPoints, equipment, inventory } = entry;
    const saved = new Map(inventory.filter(i => !consumables.includes(i.id))
        .map(i => [i.id, countItems(inventory, i.id)]));
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || sdk.getStateAge() >= 2000 ||
            s.player.lifeId !== lifeId || s.questPoints !== questPoints ||
            (journal !== undefined && s.questJournal?.[journal] !== 'in-progress'))
            throw new Error('Player or quest changed during the monastery visit.');
        for (const i of equipment) if (!s.equipment.some(e => e.slot === i.slot && e.id === i.id))
            throw new Error('Changed protected equipment during the monastery visit.');
        for (const [id, n] of saved) if (countItems(s.inventory, id) < n)
            throw new Error('Lost protected item during the monastery visit: ' + id);
        return s;
    }
    const here = (x: number, z: number, level: number) => {
        const p = current().player!;
        return p.worldX === x && p.worldZ === z && p.level === level;
    };
    async function withBank(work: () => Promise<void>) {
        try {
            await openNearestQuestBank(ctx);
        } catch (error) {
            const state = current();
            if (!(error instanceof Error) || error.message !== 'Could not open a nearby bank or reach a known bank.' ||
                sdk.isBankOpen() || state.player!.level !== 0) throw error;
            auditEvent('setback', 'monastery-bank-unavailable', { lifeId, tick: state.tick, reason: error.message });
            return;
        }
        try {
            current();
            await work();
        } finally {
            if (sdk.isBankOpen() && sdk.getState()?.player?.lifeId === lifeId) await bot.closeBank();
        }
        if (sdk.isBankOpen()) throw new Error('Bank still open during the monastery visit.');
    }
    async function withdraw(id: number) {
        const stock = () => sdk.getBankItems().find(i => i.id === id);
        const held = () => countItems(current().inventory, id);
        const item = stock();
        if (!item?.count || held() || current().inventory.length >= 28) return;
        const before = item.count;
        await bot.withdrawItem(item, 1, { asNote: false });
        if (!held() || (stock()?.count ?? 0) !== before - 1) await sdk.waitForTicks(2);
        if (!sdk.isBankOpen() || held() !== 1 || (stock()?.count ?? 0) !== before - 1)
            throw new Error('Unconfirmed monastery withdrawal ' + id);
    }
    async function climb(from: 0 | 1) {
        const id = from === 0 ? 2641 : 1746;
        const option = from === 0 ? /^climb-up$/i : /^climb-down$/i;
        for (let attempt = 1; attempt <= 2; attempt++) {
            if (!here(stand.x, stand.z, from)) await walk(ctx, stand.x, stand.z, 0);
            const loc = (await sdk.scanNearbyLocs(4)).find(l => l.id === id && l.level === from &&
                l.x === stand.x && l.z === stand.z - 1 && l.reachable !== false &&
                l.optionsWithIndex.some(o => o.opIndex === 1 && option.test(o.text)));
            if (!here(stand.x, stand.z, from) || !loc) throw new Error('Missing monastery ladder or approach.');
            const start = current().tick;
            await sdk.sendInteractLoc(loc.x, loc.z, id, 1);
            await sdk.waitForTicks(5);
            if (current().dialog.isOpen) await continueDialog(ctx, [join]);
            const arrived = current().tick > start && here(stand.x, stand.z, 1 - from);
            auditEvent(arrived ? 'check' : 'setback', 'monastery-ladder', { id, attempt, from, arrived, start,
                tick: current().tick, state: auditState(current()) });
            if (arrived) return;
            if (!here(stand.x, stand.z, from)) break;
        }
        throw new Error('Unconfirmed monastery ladder landing.');
    }
    async function upstairs(label: string, work: () => Promise<void>) {
        questPhase('monastery-visit', { lifeId, tick: current().tick }, label);
        await travel(ctx, stand.x, stand.z, 0);
        if (!here(stand.x, stand.z, 0)) throw new Error('Missing monastery approach.');
        // Members see only the heal and location choices. Non-members
        // must ask to join. Verify access from the actual ladder landing.
        if (sdk.findNearbyNpc(abbot)?.id === 801) {
            await talk(ctx, abbot, [/^How do I get further into the monastery\?$/i, join, heal]);
            const p = current().player!;
            if (p.hp < p.maxHp && sdk.findNearbyNpc(abbot)?.id === 801) {
                await talk(ctx, abbot, [heal]);
                auditEvent('check', 'monastery-heal', { lifeId, before: p.hp, after: current().player!.hp, tick: current().tick });
            }
        }
        await climb(0);
        try {
            await work();
        } finally {
            throwIfExecutionAborted();
            if (current().player!.level === 1) await climb(1);
        }
    }
    return { current, lifeId, here, upstairs, withBank, withdraw };
}

// Optional equipment for a player on the mainland. Never exchange a worn
// item, clear a backpack slot, or assume an empty bank from the journal.
export async function equipMonasteryRobes(ctx: QuestContext, journal?: number) {
    const { sdk, bot } = ctx;
    const { current, lifeId, here, upstairs, withBank, withdraw } = monasteryAccess(ctx, journal, robes.map(r => r.id));
    const sources = new Map<number, Source>();
    const held = ({ id }: Piece) => countItems(current().inventory, id);
    const worn = ({ id, slot }: Piece) => current().equipment.some(i => i.slot === slot && i.id === id);
    const occupied = ({ slot }: Piece) => current().equipment.some(i => i.slot === slot || (slot === 4 && i.slot === 6));
    const pending = () => robes.filter(piece => !occupied(piece) && !held(piece));
    async function wear(piece: Piece, source: Source) {
        const { id, slot } = piece;
        if (!worn(piece)) {
            const item = current().inventory.find(i => i.id === id);
            if (!item || occupied(piece)) throw new Error('Monastery robe or empty equipment slot no longer available.');
            const before = held(piece);
            await bot.equipItem(item);
            if (!worn(piece) || held(piece) !== before - 1) await sdk.waitForTicks(2);
            if (!worn(piece) || held(piece) !== before - 1) throw new Error('Unconfirmed monastery robe ' + id);
        }
        sources.set(id, source);
        auditEvent('check', 'monastery-robe-equipped', { itemId: id, slot, source, lifeId, tick: current().tick,
            state: auditState(current()) });
    }
    function supply(piece: Piece, source: Source, acquire: () => Promise<void>) {
        return resolveItemSupply(ctx, { name: 'monastery-robe', itemId: piece.id, count: () => held(piece),
            sources: [{ id: source, acquire }] });
    }
    // Bank in batches. With one spare slot, wear the first withdrawal
    // before opening the bank for the second. No deposit is needed.
    async function bank() {
        const checked = new Set<number>();
        while (pending().some(r => !checked.has(r.id)) && current().inventory.length < 28) {
            const acquired: Piece[] = [];
            await withBank(async () => {
                for (const piece of pending()) {
                    if (checked.has(piece.id) || current().inventory.length === 28) continue;
                    checked.add(piece.id);
                    const result = await supply(piece, 'bank', () => withdraw(piece.id));
                    if (!result.shortage) acquired.push(piece);
                }
            });
            if (!acquired.length) return;
            for (const piece of acquired) await wear(piece, 'bank');
        }
    }
    async function collect(piece: Piece) {
        const { id, z } = piece;
        await walk(ctx, 3058, z, 0);
        while (!held(piece)) {
            if (!here(3058, z, 1) || occupied(piece) || current().inventory.length === 28)
                throw new Error('Monastery pickup approach or room changed.');
            const pile = (await sdk.scanGroundItems(4)).find(i => i.id === id && i.x === 3059 && i.z === z && i.count === 1);
            if (!here(3058, z, 1) || held(piece) || occupied(piece) || current().inventory.length === 28) break;
            if (pile) {
                const taken = await bot.pickupItem(pile);
                auditEvent(held(piece) ? 'check' : 'setback', 'monastery-pickup', { itemId: id, x: 3059, z, lifeId,
                    tick: current().tick, success: taken.success, held: held(piece) });
                if (held(piece)) break;
            } else {
                questPhase('monastery-wait', { itemId: id, x: 3059, z, tick: current().tick }, 'Waiting for a monk’s robe');
            }
            await sdk.waitForTicks(5);
        }
        if (held(piece) !== 1) throw new Error('Unconfirmed monastery pickup ' + id);
    }

    for (const piece of robes) {
        if (worn(piece)) await wear(piece, 'worn');
        else if (!occupied(piece) && held(piece)) await wear(piece, 'pack');
    }
    await bank();
    if (pending().length && current().inventory.length < 28 && current().prayers.prayerLevel >= 31) {
        await upstairs('Collecting the monastery robes', async () => {
            for (const piece of pending()) {
                await supply(piece, 'monastery', () => collect(piece));
                await wear(piece, 'monastery');
            }
        });
    }
    for (const piece of robes) if (sources.has(piece.id) && !worn(piece))
        throw new Error('Lost a monastery robe before returning.');
    return robes.flatMap(({ id, slot }) => sources.has(id) ? [{ id, slot, source: sources.get(id)! }] : []);
}
