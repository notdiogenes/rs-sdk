import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { PRAYER_INDICES, type BotWorldState, type NearbyNpc } from '../../../sdk/types';
import { meleeFoodIds } from '../../combat-food-policy';
import { prayerDoses } from '../barrows-supplies';
import { BROTHERS, progress, requireRestock, TARGET, type BarrowsContext } from './context';
import { section } from './rooms';

// The brother NPCs in npc.pack are consecutive in the order of barrows_kills.
const firstBrother = 2025;
const monster = (n: NearbyNpc) => n.id >= 2031 && n.id <= 2037;
const overheads = ['protect_from_magic', 'protect_from_missiles', 'protect_from_melee'] as const;
const protection = (brother: number) => overheads[brother === 0 ? 0 : brother === 3 ? 1 : 2];
// The crypt/tunnel soft timer drains 8 + one for each dead brother at once.
const drinkAt = 16;
const eatAt = 68;

function current({ sdk }: BarrowsContext, life?: number) {
    throwIfExecutionAborted();
    const state = sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead || state.player.hp <= 0 ||
        life !== undefined && life !== state.player.lifeId || sdk.getStateAge() > 10_000) {
        throw new Error('Barrows combat lost the living player or fresh game state.');
    }
    return state as BotWorldState & { player: NonNullable<BotWorldState['player']> };
}

/** Protect only while a brother is expected or fighting. The normal tunnel
 * monsters can be fought with food, preserving doses for the last brother. */
export async function care(ctx: BarrowsContext, brother?: number): Promise<void> {
    const { sdk, bot } = ctx;
    const life = current(ctx).player.lifeId;
    const read = () => current(ctx, life);
    if (brother !== undefined && !BROTHERS[brother]) throw new Error('Unknown Barrows brother.');
    let retries = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
        const { player, prayers, inventory } = read();
        const desired = brother === undefined ? undefined : protection(brother);
        if (desired && prayers.prayerPoints <= drinkAt) {
            const dose = inventory.find(i => prayerDoses.has(i.id) && i.optionsWithIndex.some(o => /^drink$/i.test(o.text)));
            if (!dose) requireRestock('Barrows requires a prayer potion to maintain protection.');
            const before = prayers.prayerPoints;
            const result = await bot.eatFood(dose, { urgent: true });
            const after = read().prayers.prayerPoints;
            ctx.log('barrows-drink', { id: dose.id, before, after, consumed: result.success });
            // The potion update can arrive while a prayer toggle still cannot
            // take effect. Wait for the next game tick only if activation is pending.
            if (!result.success || after <= before || !read().prayers.activePrayers[PRAYER_INDICES[desired]])
                await sdk.waitForTicks(1);
            continue;
        }
        const active = overheads.find(p => prayers.activePrayers[PRAYER_INDICES[p]]);
        if (desired !== active) {
            const result = desired ? await bot.activatePrayer(desired) : await bot.deactivatePrayer(active!);
            const confirmed = desired ? read().prayers.activePrayers[PRAYER_INDICES[desired]] :
                !read().prayers.activePrayers[PRAYER_INDICES[active!]];
            ctx.log('barrows-protection', { from: active, to: desired, confirmed, message: result.message });
            // A protection toggle immediately after drinking can time out.
            // Only retry once on fresh state while the player is still safe.
            if (!confirmed && desired && (result.reason !== 'timeout' || retries++ || read().player.hp <= eatAt))
                requireRestock('Could not activate ' + desired + ' for Barrows.');
            if (!confirmed) await sdk.waitForTicks(1);
            continue;
        }
        if (player.hp > eatAt) return;
        const food = inventory.find(i => meleeFoodIds.has(i.id) && i.optionsWithIndex.some(o => /^eat$/i.test(o.text)));
        if (!food) requireRestock('Barrows needs food at ' + player.hp + ' Hitpoints.');
        const before = player.hp;
        const result = await bot.eatFood(food, { urgent: true });
        ctx.log('barrows-eat', { id: food.id, before, after: read().player.hp, consumed: result.success });
        if (!result.success) await sdk.waitForTicks(1);
    }
    requireRestock('Barrows could not verify health and protection after repeated attempts.');
}

function engaged(state: BotWorldState, npc: NearbyNpc) {
    const target = state.player?.combat;
    return target?.targetType === 'npc' && target.targetIndex === npc.index;
}

// barrows.npc and seq.pack, indexed by NPC type from Ahrim through the armed skeleton.
const hitpoints = [100, 100, 100, 100, 100, 100, 45, 35, 70, 60, 80, 51, 51];
const deaths = [836, 836, 836, 836, 836, 836, 2073, 243, 141, 282, 146, 836, 836];

function contested(state: BotWorldState, npc: NearbyNpc) {
    return facingOther(state, npc) || state.nearbyPlayers.some(p =>
        p.combatTargetType === 'npc' && p.combatTargetIndex === npc.index ||
        Math.max(Math.abs(p.x - npc.x), Math.abs(p.z - npc.z)) <= 10);
}

/** Older browsers infer splat ownership from facing. Pair an own XP increase
 * with one observed HP loss, even when care() spans several publications.
 * The melee script awards XP before queuing damage for the following tick. */
function observeFight(ctx: BarrowsContext, target: NearbyNpc) {
    const start = current(ctx);
    const level = start.player.level, life = start.player.lifeId, first = start.tick;
    // m55_151 also has permanent monsters. Their unseen damage history
    // cannot be bounded by the lifetime of a newly witnessed door spawn.
    if (monster(target)) {
        if (!ctx.standalone!.freshSpawn(target.index, target.id, first)) return;
        // Consume on entry so a lost target or a replay can't reuse the slot.
        ctx.standalone!.forgetSpawn(target.index);
    }
    const max = hitpoints[target.id - firstBrother]!;
    const death = deaths[target.id - firstBrother]!;
    const experience = (s: BotWorldState) => s.skills.reduce((n, skill) =>
        ['Hitpoints', 'Attack', 'Strength', 'Defence'].includes(skill.name) ? n + skill.experience : n, 0);
    let xp = experience(start), hp = target.hp, damage = 0;
    let lastTick = first, earned = -Infinity, opponent = -1;
    let zero = false, animated = false, invalid = false, claimed = false;
    function observe(s: BotWorldState) {
        if (invalid || claimed) return;
        const actor = s.player;
        if (!s.inGame || !actor || actor.isDead || actor.hp <= 0 || actor.lifeId !== life ||
            actor.level !== level || s.tick < lastTick) {
            invalid = true;
            return;
        }
        const npc = s.nearbyNpcs.find(n => n.index === target.index);
        if (!npc) {
            if (!animated) invalid = true;
            return;
        }
        if (npc.targetIndex >= 32768 && opponent < 0) opponent = npc.targetIndex;
        if (npc.id !== target.id || contested(s, npc) || npc.targetIndex >= 32768 && npc.targetIndex !== opponent ||
            npc.hp !== null && (npc.maxHp !== max || npc.hp < 0 || npc.hp > max) ||
            zero && npc.hp !== 0) {
            invalid = true;
            return;
        }
        lastTick = s.tick;
        const next = experience(s);
        const focused = engaged(s, npc) && actor.combat.inCombat && npc.distance <= 2;
        if (next > xp && xp > 0 && focused && npc.targetIndex >= 32768) earned = s.tick;
        if (!focused && actor.combat.targetType !== 'none') earned = -Infinity;
        xp = next;
        if (npc.hp === null) return;
        if (npc.hp < (hp ?? max) && s.tick > first && s.tick - earned <= 2 && npc.distance <= 2) {
            const splats = s.combatEvents.filter(e => e.targetType === 'npc' && e.targetIndex === npc.index &&
                e.damage > 0 && e.tick === s.tick);
            // The client can omit a splat. Without one we need reciprocal
            // targeting and a measured HP drop, never an assumed starting HP.
            const hit = splats[0];
            if (!hit && hp !== null && focused && npc.targetIndex >= 32768) damage += hp - npc.hp;
            if (splats.length === 1 && hit?.type === 'damage_dealt' && hit.sourceType === 'player')
                damage += Math.min(hit.damage, (hp ?? max) - npc.hp);
            earned = -Infinity;
        }
        hp = npc.hp;
        if (!hp) {
            zero = true;
            if (npc.animId === death) animated = true;
        }
    }
    observe(start);
    const close = ctx.sdk.onStateUpdate(observe);
    return { close, claim() {
        // Only the owner can hit a brother. Ordinary monsters credit npc_findhero
        // (highest damage). Allow five regen points for a 500-tick door spawn.
        if (claimed || invalid || !zero || !animated || damage <= 0 || target.id >= 2031 && damage * 2 <= max + 5) return;
        claimed = true;
        return { observedDamage: damage, deathAnimation: death };
    } };
}

/** A vanished NPC may have given up. Native clients use the personal kill
 * bit or counter. Older browsers require a fresh death during this fight. */
export async function fight(ctx: BarrowsContext, npc: NearbyNpc, brother?: number): Promise<void> {
    const proof = ctx.standalone ? observeFight(ctx, npc) : undefined;
    try {
        await fightTarget(ctx, npc, brother, proof);
    } finally {
        proof?.close();
    }
}

async function fightTarget(ctx: BarrowsContext, npc: NearbyNpc, brother?: number, proof?: ReturnType<typeof observeFight>) {
    const { tick: started, player: { lifeId, hp } } = current(ctx);
    const before = progress(ctx);
    if (brother === undefined ? !monster(npc) : !BROTHERS[brother] || npc.id !== firstBrother + brother) {
        throw new Error('Unexpected Barrows target ' + npc.id);
    }
    if (before.looted || brother !== undefined && (before.kills & (1 << brother))) return;
    const read = () => current(ctx, lifeId);
    let lastAttack = -Infinity;
    let lastHit = started;
    let lastHp = npc.hp;
    const xp = () => ctx.sdk.getState()?.skills?.find(s => s.name === 'Hitpoints')?.experience ?? 0;
    let lastXp = xp();
    let absent = 0;
    ctx.log('barrows-fight', { npc: npc.name, index: npc.index, brother, hp });
    for (let i = 0; i < 900; i++) {
        const state = read();
        const confirmed = proof?.claim();
        if (confirmed) ctx.standalone!.credit(npc.id);
        const now = progress(ctx);
        if (now.looted) throw new Error('Barrows chest changed during combat.');
        if (brother === undefined ? now.count > before.count : !!(now.kills & (1 << brother))) {
            ctx.log('barrows-kill', { npc: npc.name, index: npc.index, brother, kills: now.kills,
                count: now.count, potential: now.potential, ticks: state.tick - started, ...confirmed });
            await care(ctx);
            return;
        }
        const live = state.nearbyNpcs.find(n => n.index === npc.index && n.id === npc.id);
        if (ctx.standalone && live && contested(state, live)) {
            if (brother !== undefined) requireRestock('Cannot verify ownership of ' + npc.name + '.');
            return;
        }
        if (!live || live.hp === 0) {
            if (++absent >= 8) {
                ctx.log('barrows-unconfirmed', { index: npc.index, npc: npc.name, count: now.count });
                if (brother !== undefined) requireRestock('No kill credit for ' + npc.name + '.');
                return;
            }
            await ctx.sdk.waitForTicks(1);
            continue;
        }
        absent = 0;
        await care(ctx, brother);
        const ready = read();
        // A dose, meal or prayer change can advance several ticks. Recheck
        // slot, ID and HP before dispatching a fresh Attack option.
        const target = ready.nearbyNpcs.find(n => n.index === npc.index && n.id === npc.id && n.hp !== 0);
        if (!target || ctx.standalone && contested(ready, target)) continue;
        // The hitbar's timestamp may lag a new HP or skill update. Any
        // damage postpones the stall check, without awarding a kill.
        const nowXp = xp();
        if (nowXp > lastXp || target.hp !== null && (lastHp === null || target.hp < lastHp)) lastHit = ready.tick;
        lastXp = nowXp;
        if (target.hp !== null) lastHp = target.hp;
        lastHit = Math.max(lastHit, target.lastCombatTick ?? 0);
        const attack = target.optionsWithIndex.find(o => /^attack$/i.test(o.text));
        if (attack && target.reachable !== false && ready.tick - lastAttack >= 3 &&
            (!engaged(ready, target) || ready.tick - Math.max(lastHit, lastAttack) >= 10)) {
            lastAttack = ready.tick;
            const action = await ctx.sdk.sendInteractNpc(target.index, attack.opIndex);
            if (!action.success) ctx.log('barrows-attack-rejected', { npc: npc.name, message: action.message });
        }
        if (ready.tick - lastHit > 96) {
            if (brother !== undefined) requireRestock('No Barrows combat progress against ' + npc.name + '.');
            ctx.log('barrows-disengaged', { npc: npc.name, index: npc.index });
            return;
        }
        await ctx.sdk.waitForTicks(1);
    }
    requireRestock('Barrows fight reached its tick budget against ' + npc.name + '.');
}

// Both Lite clients expose an NPC's raw face entity. Player slots start at
// 32768 and nearbyPlayers contains other players only.
function facingOther(state: BotWorldState, npc: NearbyNpc) {
    return npc.targetIndex >= 32768 && state.nearbyPlayers.some(p => p.index === npc.targetIndex - 32768);
}

async function hunt(ctx: BarrowsContext, forPotential: boolean) {
    const life = current(ctx).player.lifeId;
    const deferred = new Set<number>();
    for (let i = 0; i < 16; i++) {
        const state = current(ctx, life);
        const player = state.player;
        const here = section(player.worldX, player.worldZ);
        const before = progress(ctx);
        if (player.level !== 0 || here === null || before.looted ||
            forPotential && (before.potential >= TARGET || before.levels >= 1000)) return;
        const available = state.nearbyNpcs.filter(n => !deferred.has(n.index) && n.hp !== 0 &&
            n.reachable !== false && !facingOther(state, n) && (!ctx.standalone || !contested(state, n)) &&
            n.optionsWithIndex.some(o => /^attack$/i.test(o.text)));
        const rising = available.find(n => n.id >= firstBrother && n.id < firstBrother + BROTHERS.length &&
            !(before.kills & (1 << (n.id - firstBrother))) && (n.distance <= 3 || engaged(state, n) || n.targetIndex >= 32768));
        if (rising) {
            await fight(ctx, rising, rising.id - firstBrother);
            continue;
        }
        // Once capped, move directly to the puzzle even after a reshuffle.
        // Clear the centre before waiting there for the prayer drain.
        if (ctx.standalone && before.potential === TARGET && here !== 'C') return;
        // Only doors can draw the missing brother. At the level cap, keep
        // moving unless the room is approaching the eleven-NPC spawn limit.
        if (before.levels >= 1000 && before.brothers < BROTHERS.length &&
            state.nearbyNpcs.filter(n => n.hp !== 0 && section(n.tileX ?? n.x, n.tileZ ?? n.z) === here).length < 9)
            return;
        const active = (n: NearbyNpc) => engaged(state, n) || n.targetIndex >= 32768;
        const candidates = available.filter(n => monster(n) &&
            section(n.tileX ?? n.x, n.tileZ ?? n.z) === here &&
            (ctx.standalone && here !== 'C'
                ? ctx.standalone.freshSpawn(n.index, n.id, state.tick) && (active(n) || !n.inCombat)
                : active(n) || forPotential && !n.inCombat));
        const target = candidates.sort((a, b) => Number(engaged(state, b)) - Number(engaged(state, a)) ||
            Number(active(b)) - Number(active(a)) || a.distance - b.distance || b.combatLevel - a.combatLevel)[0];
        if (!target) return;
        await fight(ctx, target);
        if (progress(ctx).count === before.count) deferred.add(target.index);
    }
}

/** Clear the current engagement before opening a puzzle or searching. */
export async function clearAttackers(ctx: BarrowsContext): Promise<void> {
    await hunt(ctx, false);
}

/** If potential remains below the target, the caller can move to a fresh room. */
export async function killForPotential(ctx: BarrowsContext): Promise<void> {
    await hunt(ctx, true);
}
