import { countItems } from '../../../sdk/action-quantity';
// The executable is still awaiting this route. A dynamic import of it would wait on itself.
import { readResumedHeroesJournal } from './heroes-quest';
import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { createCombatAudit } from '../../../sdk/combat-audit';
import { executionWait, throwIfExecutionAborted } from '../../../sdk/execution-context';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState, type NearbyNpc } from '../../../sdk/types';
import { mealCount } from '../food';
import { eligibleMiningPickaxes } from '../supply-requirements';
import { prepareHeroesIceKit } from './heroes-quest/ice-kit';
import { continueHeroesIceLair, heroesIceLairStep, retreatHeroesIceLair } from './heroes-quest/ice-lair';
import { crossHeroesRockslide, heroesRockslideSide } from './heroes-quest/rockslide';
import { freshHeroesState, visibleHeroesPlayer } from './heroes-quest/state';
import { availableQuestTarget } from './quest-combat';
import { questPhase, type QuestContext } from './shared';

const queen = 795, gloves = 1580, melee = PRAYER_INDICES.protect_from_melee;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
type Verify = () => Promise<State>;
type Source = 'queen' | 'queen-again';
type Support = 'robes' | 'symbol';
const unarmedMinimum = (s: State) => s.prayers.prayerLevel === PRAYER_LEVELS[melee] && !s.equipment.some(i => i.slot === 3);
const fullRobes = (s: State) => s.equipment.some(i => i.slot === 4 && i.id === 544) &&
    s.equipment.some(i => i.slot === 7 && i.id === 542);
const held = (s: State) => countItems(s.inventory, gloves) + countItems(s.equipment.filter(i => i.slot === 9), gloves);
const frame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) });
const tile = (n: NearbyNpc) => ({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z });
const stock = (s: State) => ({ meals: mealCount(s.inventory), prayer: s.prayers.prayerPoints,
    protected: !!s.prayers.activePrayers[melee], pickaxe: eligibleMiningPickaxes(s).find(pick =>
        countItems(s.inventory, pick.id) || s.equipment.some(item => item.id === pick.id && item.slot === 3))?.id });
const busy = (s: State) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1;
const observe = ({ sdk }: QuestContext, tick: number) => executionWait<void>(resolve => sdk.onStateUpdate(s => {
    if (s.tick > tick || !s.inGame || s.player?.isDead) resolve();
}));

class Resupply extends Error {}

function checkCavern(s: State) {
    const leg = heroesIceLairStep(s);
    if (!leg || leg.ladder || leg.returning) throw new Error('Outside the Ice Queen’s chamber.');
    const { prayer, protected: active, meals, pickaxe } = stock(s);
    if (s.prayers.prayerLevel < PRAYER_LEVELS[melee]! || (s.skills.find(v => v.name === 'Mining')?.level ?? 0) < 50)
        throw new Error('Need Mining 50 and Prayer 43 at the Ice Queen.');
    if (!pickaxe) throw new Resupply('Missing return pickaxe.');
    if (s.player.hp <= s.player.maxHp * 0.7) throw new Resupply('Low health at the Ice Queen.');
    if (prayer <= 0 || !active) throw new Resupply('Lost Protect from Melee.');
    if (meals < 8) throw new Resupply('Insufficient meals for the Ice Queen.');
    if (s.inventory.length >= 28) throw new Resupply('Need one free slot for ice gloves.');
}

function available(s: State) {
    const target = availableQuestTarget(s, queen);
    if (target?.reachable === true && target.distance <= 12 &&
        target.optionsWithIndex.some(option => option.opIndex === 2 && /^attack$/i.test(option.text))) return target;
}

// NPC_DEL awards the kill to the hero. Clients without combat messages must
// see our own positive hit and zero HP on this exact NPC before considering
// its tile. A disappearing NPC, a pre-existing pile or a click is insufficient.
function trackQueen(start: State, index: number) {
    type Credit = { targetType: string; targetId: number; targetIndex: number; tick: number;
        damage: number; x: number; z: number; level: number };
    let server: Credit | undefined;
    let lastHit = -Infinity, damage = 0;
    let zero: { x: number; z: number; tick: number; damage: number } | undefined;
    const audit = createCombatAudit((name, data) => {
        const event = data as Credit;
        if (event.targetType !== 'npc' || event.targetIndex !== index || event.targetId !== queen ||
            event.level !== 0 || event.tick < start.tick || event.damage <= 0) return;
        if (name === 'combat-kill') server = event;
        if (name === 'combat-hit-observed' || name === 'combat-hit') {
            lastHit = event.tick;
            damage = event.damage;
        }
    });
    audit(start);
    function update(s: BotWorldState) {
        if (!visibleHeroesPlayer(s) || s.player.lifeId !== start.player.lifeId || s.player.isDead || s.player.level !== 0) return;
        audit(s);
        const npc = s.nearbyNpcs.find(n => n.index === index && n.id === queen);
        if (npc?.hp === 0 && s.tick - lastHit <= 8) zero ??= { ...tile(npc), tick: s.tick, damage };
    }
    function defeat(s: State) {
        // npc_death waits for arrival and the death animation before NPC_DEL.
        const kill = server ?? (zero && s.tick >= zero.tick + 5 ? zero : undefined);
        if (kill) return { npcId: queen, index, x: kill.x, z: kill.z, level: 0, damage: kill.damage,
            evidence: server ? 'server_credit' : 'zero_hitpoints', attackTick: start.tick, killTick: kill.tick };
    }
    return { update, defeat };
}

async function encounter(ctx: QuestContext, current: Verify, source: Source, attacked: (s: State) => void) {
    const { sdk, bot } = ctx;
    const baseline = (await sdk.scanGroundItems(15)).filter(g => g.id === gloves);
    // Discard scans that crossed a disconnect, even when the next state
    // returns to the same life, scene and tile.
    const stale = () => !visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000;
    if (stale()) return;
    const start = await current();
    if (held(start) || busy(start)) return;
    checkCavern(start);
    const target = available(start);
    if (!target) return;
    const { index } = target;
    const credit = trackQueen(start, index);
    const unsubscribe = sdk.onStateUpdate(credit.update);
    let lastAttack = -Infinity, missing: number | undefined;
    let defeated: ReturnType<typeof credit.defeat>;
    try {
        let s = start;
        for (;;) {
            checkCavern(s);
            if (held(s) || busy(s)) return;
            credit.update(s);
            defeated = credit.defeat(s);
            if (defeated) break;
            const npc = s.nearbyNpcs.find(n => n.id === queen && n.index === index);
            if (!npc || npc.hp === 0) {
                missing ??= s.tick;
                if (s.tick >= missing + 6) {
                    auditEvent('setback', 'heroes-ice-queen-unconfirmed', { index, ...frame(s) });
                    return;
                }
            } else {
                missing = undefined;
                const combat = s.player.combat;
                const engaged = combat.inCombat && combat.targetType === 'npc' && combat.targetIndex === index;
                if (lastAttack === -Infinity || (!engaged && s.tick >= lastAttack + 6)) {
                    if (available(s)?.index !== index) return;
                    lastAttack = s.tick;
                    const sent = await sdk.sendInteractNpc(index, 2);
                    if (sent.success) attacked(s);
                    auditEvent('check', 'heroes-ice-queen-attack', { npcId: queen, index, hp: npc.hp, ...tile(npc),
                        ...stock(s), success: sent.success, ...frame(s) });
                }
            }
            await observe(ctx, s.tick);
            s = await current();
        }
        auditEvent('milestone', 'heroes-ice-queen-defeat', { ...defeated, ...frame(s) });
    } finally {
        unsubscribe();
    }

    const { x, z } = defeated;
    const details = { index, x, z, itemId: gloves, before: 0, source };
    if (baseline.some(g => g.x === x && g.z === z)) {
        auditEvent('setback', 'heroes-ice-gloves-ambiguous', { ...details, ...frame(await current()) });
        return;
    }
    // An inconclusive pickup result can precede the server's inventory update.
    // Keep the attempt local to this credited Queen and this life.
    let pending: { tick: number; success: boolean } | undefined;
    function received(s: State, delayed: boolean) {
        if (!pending) return false;
        const gained = countItems(s.inventory, gloves);
        auditEvent('check', 'heroes-ice-gloves-pickup', { ...details, after: gained, success: pending.success,
            scanTick: pending.tick, delayed, ...frame(s) });
        if (!held(s)) return false;
        if (gained !== 1 || held(s) !== 1) throw new Error('Unexpected ice glove balance after pickup.');
        auditEvent('milestone', 'heroes-ice-gloves-received', { ...details, after: gained, ...frame(s) });
        return true;
    }
    // Re-scan until we confirm a gain or the pile is gone. A replacement
    // Queen is a new encounter, even when it reuses the same world index.
    for (;;) {
        const drop = (await sdk.scanGroundItems(15)).find(g => g.id === gloves && g.x === x && g.z === z &&
            g.count === 1 && g.reachable === true);
        if (stale()) {
            await current();
            continue;
        }
        const s = await current();
        if (held(s)) {
            received(s, true);
            return;
        }
        if (busy(s) || sdk.isBankOpen()) {
            if (!pending) return;
            // Preserve the pickup evidence while closing a transient interface.
            await bot.closeInterface();
            if (busy(await current()) || sdk.isBankOpen()) await observe(ctx, s.tick);
            continue;
        }
        checkCavern(s);
        if (!drop) {
            if (available(s)) {
                auditEvent('setback', 'heroes-ice-gloves-missing', { ...details, ...frame(s) });
                return;
            }
            await observe(ctx, s.tick);
            continue;
        }
        auditEvent('check', 'heroes-ice-gloves-drop', { ...details, ...frame(s) });
        const sent = await bot.pickupItem(drop);
        pending = { tick: s.tick, success: sent.success };
        const after = await current();
        if (received(after, false)) return;
        await observe(ctx, after.tick);
    }
}

async function rebuild(ctx: QuestContext, verify: Verify, support?: Support) {
    let kit = await prepareHeroesIceKit(ctx);
    const before = await verify();
    if (kit.next !== 'rockslide') return kit;
    // Banked gloves or a feather still take priority. Only change empty
    // clothing slots after repeated depletion on an unarmed minimum build.
    const symbol = support === 'symbol' && fullRobes(before) && !before.equipment.some(i => i.slot === 2);
    const clothing = support === 'robes' && [4, 7].some(slot => !before.equipment.some(i => i.slot === slot));
    if (unarmedMinimum(before) && (symbol || clothing)) {
        if (symbol) {
            const { equipHolySymbol } = await import('../holy-symbol');
            const receipt = await equipHolySymbol(ctx, 7363);
            auditEvent('check', 'heroes-ice-prayer-symbol', { receipt, ...frame(await verify()) });
        } else {
            const { equipMonasteryRobes } = await import('../monastery-robes');
            const robes = await equipMonasteryRobes(ctx, 7363);
            auditEvent('check', 'heroes-ice-prayer-robes', { robes, ...frame(await verify()) });
        }
        // Recheck the journal, supplies, health, Prayer and precise slide
        // approach on return, even after a partial equipment recovery.
        kit = await prepareHeroesIceKit(ctx);
        await verify();
        if (kit.next !== 'rockslide') return kit;
    }
    const slide = await crossHeroesRockslide(ctx);
    await verify();
    if (slide.next !== 'ice-lair') return slide;
    return continueHeroesIceLair(ctx, true);
}

// Run inside the controller's life scope. A respawn cancels this attempt,
// including any combat listener, before inventory and bank reconciliation.
export async function continueHeroesIceGloves(ctx: QuestContext) {
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const protectedIds = [1579, 1583, 2149];
    const saved = protectedIds.map(id => [id, countItems(entry.inventory, id)] as const);
    async function current() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId || s.player.level !== 0 || s.questPoints !== entry.questPoints ||
            s.questJournal?.[7363] !== 'in-progress') throw new Error('Player, plane or quest changed at the Ice Queen.');
        for (const [id, amount] of saved) if (countItems(s.inventory, id) < amount)
            throw new Error('Lost protected Heroes’ Quest item ' + id);
        return s;
    }
    questPhase('heroes-ice-gloves', frame(entry), 'Recovering ice gloves from the Ice Queen');
    let source: Source = 'queen';
    let depletedVisits = 0, robedDepletions = 0;
    let attacked: State | undefined;
    for (;;) {
        const s = await current();
        let support: Support | undefined;
        if (busy(s) || ctx.sdk.isBankOpen()) {
            await ctx.bot.closeInterface();
            if (busy(await current())) await observe(ctx, s.tick);
            continue;
        }
        if (!held(s) && !countItems(s.inventory, 1583)) {
            try {
                checkCavern(s);
                if (available(s)) await encounter(ctx, current, source, attack => { attacked ??= attack; });
                else await observe(ctx, s.tick);
                continue;
            } catch (error) {
                throwIfExecutionAborted();
                if (!(error instanceof Resupply)) throw error;
                const retreat = await current();
                const target = retreat.nearbyNpcs.find(n => n.id === queen);
                const kit = stock(retreat);
                if (attacked && unarmedMinimum(attacked) && unarmedMinimum(retreat) &&
                    (kit.prayer === 0 || (kit.prayer === 1 && !kit.protected))) {
                    if (++depletedVisits >= 2) support = 'robes';
                    // Count distinct attempted fights, not attack packets.
                    if (fullRobes(attacked) && fullRobes(retreat) && ++robedDepletions >= 2) support = 'symbol';
                }
                auditEvent('setback', 'heroes-ice-gloves-resupply', { reason: error.message, ...kit, depletedVisits, robedDepletions,
                    queenHp: target?.hp, queenIndex: target?.index, ...frame(retreat) });
            }
        }
        if (heroesRockslideSide(await current()) !== 'west') {
            try {
                await retreatHeroesIceLair(ctx);
            } catch (error) {
                throwIfExecutionAborted();
                const lost = await current();
                if (!(error instanceof Error) || !/^Lost (?:item 1580 in the Heroes’ ice lair\.|ice objective 1580)$/.test(error.message) ||
                    held(lost)) throw error;
                source = 'queen-again';
                auditEvent('setback', 'heroes-ice-gloves-lost', { ...frame(lost), source });
                // Finish leaving the mountain with the remaining kit. The
                // journal and bank get a fresh check before a second visit.
                if (heroesRockslideSide(lost) !== 'west') await retreatHeroesIceLair(ctx);
            }
        }
        const west = await current();
        if (held(west) && !countItems(west.inventory, 1583)) {
            // A late combat interruption must never replay the kill,
            // pickup, or west crossing. Retry the same-life page alone.
            await current();
            const page = await readResumedHeroesJournal(ctx);
            const after = await current();
            const { player: p } = after;
            if (held(after) === 1 && heroesRockslideSide(after) === 'west' && !busy(after) && !ctx.sdk.isBankOpen() &&
                /I obtained ice gloves from the Ice Queen/i.test(page)) {
                const result = { next: 'entrana', itemId: gloves, count: 1, source, lifeId, tick: after.tick, page,
                    position: { x: p.worldX, z: p.worldZ, level: p.level }, ...stock(after) } as const;
                auditEvent('milestone', 'heroes-ice-gloves-ready', { ...result, state: auditState(after) });
                return result;
            }
            if (held(after)) throw new Error('Could not verify ice gloves, journal and west crossing.');
            source = 'queen-again';
            auditEvent('setback', 'heroes-ice-gloves-lost', { ...frame(after), source });
        }
        attacked = undefined;
        const next = await rebuild(ctx, current, support);
        if (next.next !== 'ice-gloves') return next;
    }
}
