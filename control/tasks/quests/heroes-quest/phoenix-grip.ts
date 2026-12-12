import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { createCombatAudit } from '../../../../sdk/combat-audit';
import { Spells } from '../../../../sdk/spells';
import type { QuestContext } from '../shared';
import { readHeroesGangPage } from './gang-journal';
import { syncHeroesPartner } from './gang-partner-sync';
import { atGripWindow, inGripRange } from './grip-window';
import { phoenixCount, phoenixReader, phoenixTick, reachHeroesSideRoom } from './phoenix-routes';
import { preparePhoenixRunes, phoenixRunes } from './phoenix-supplies';

type Read = Awaited<ReturnType<typeof phoenixReader>>;
type State = Awaited<ReturnType<Read>>;
type Damage = { targetType: string; targetIndex: number; targetId: number; x: number; z: number;
    tick: number; damage: number; level: number };

const atWindow = (s: State) => s.player.level === 0 && s.player.worldX === 2780 && s.player.worldZ === 3198;
// Use the same route tile as Black Arm. The rendered sprite may still
// appear in the window for a frame after Grip has already moved away.
function watchGrip() {
    let last: string | undefined;
    return (s: State, engaged?: number) => {
        const n = s.nearbyNpcs.find(n => n.id === 792);
        const tile = n && { index: n.index, x: n.tileX ?? n.x, z: n.tileZ ?? n.z };
        const attack = n?.optionsWithIndex.some(o => o.opIndex === 2 && /^attack$/i.test(o.text));
        const visible = tile && n?.hp !== 0 && attack && (engaged === undefined
            ? atGripWindow(tile.x, tile.z) : tile.index === engaged && inGripRange(tile.x, tile.z));
        const status = { ...tile, hp: n?.hp, inCombat: n?.inCombat, attack, inSight: !!visible };
        const key = JSON.stringify(status);
        if (last !== key) {
            last = key;
            auditEvent('check', 'heroes-grip-watch', { ...status, tick: s.tick, lifeId: s.player.lifeId,
                rendered: n && { x: n.x, z: n.z } });
        }
        return visible ? tile : undefined;
    };
}

// The cupboard checkpoint ends when both players see Grip at the window.
// Phoenix must leave the shared world unchanged for the next checkpoint.
export async function observeHeroesCupboard(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    await readHeroesGangPage(ctx, 4);
    await reachHeroesSideRoom(ctx);
    await syncHeroesPartner(ctx, 'phoenix-ready');
    const inSight = watchGrip();
    for (;;) {
        const s = await current();
        if (!atWindow(s)) throw new Error('Left the Phoenix side-room window.');
        const grip = inSight(s);
        if (grip) {
            const result = { stage: 4, next: 'grip' as const, npcId: 792, index: grip.index,
                x: grip.x, z: grip.z, tick: s.tick, lifeId: s.player.lifeId };
            auditEvent('milestone', 'heroes-cupboard-observed', { ...result, state: auditState(s) });
            return result;
        }
        await phoenixTick(ctx, s.tick);
    }
}

// Wall 2637 at (2780,3198) allows ranged interaction. A walking path to
// Grip is unnecessary. A dispatched spell or an XP gain can be a splash.
async function windowFight(ctx: QuestContext, current: Read) {
    const { sdk } = ctx;
    const entry = await current();
    const inSight = watchGrip();
    const old = (await sdk.scanGroundItems(10)).filter(i => i.id === 1588);
    let index: number | undefined;
    const credit: { hit?: Damage; death?: Damage } = {};
    let spent = 0, lastCast = -Infinity;
    const update = createCombatAudit((name, raw) => {
        const event = raw as Damage;
        if (event.targetType !== 'npc' || event.targetId !== 792 || event.targetIndex !== index ||
            event.tick < entry.tick || event.level !== 0) return;
        if ((name === 'combat-hit' || name === 'combat-hit-observed') && event.damage > 0) credit.hit = event;
        if (name === 'combat-kill' || name === 'combat-defeat-observed') credit.death = event;
    });
    update(entry);
    const off = sdk.onStateUpdate(update);
    try {
        for (;;) {
            const s = await current();
            update(s);
            if (!atWindow(s)) throw new Error('Left the Phoenix side-room window.');
            if (credit.death) break;
            if (!phoenixCount(s, 556) || !phoenixCount(s, 558)) {
                if (s.tick >= lastCast + 7) return;
                await phoenixTick(ctx, s.tick);
                continue;
            }
            const npc = inSight(s, spent ? index : undefined);
            if (!npc) {
                await phoenixTick(ctx, s.tick);
                continue;
            }
            if (index !== npc.index) {
                index = npc.index;
                delete credit.hit;
            }
            if (s.tick < lastCast + 5) { await phoenixTick(ctx, s.tick); continue; }
            const before = phoenixRunes(s);
            lastCast = s.tick;
            const sent = await sdk.sendSpellOnNpc(index, Spells.WIND_STRIKE);
            for (;;) {
                const now = await current();
                update(now);
                const after = phoenixRunes(now);
                const air = before.air - after.air, mind = before.mind - after.mind;
                if (air === 1 && mind === 1 || now.tick >= s.tick + 6) {
                    if (air !== mind || air < 0 || air > 1) throw new Error('Unconfirmed Wind Strike rune balances.');
                    spent += air;
                    auditEvent('check', 'heroes-grip-cast', { npc: 792, index, x: npc.x, z: npc.z,
                        previous: s.tick, tick: now.tick, lifeId: now.player.lifeId, success: sent.success, before, after,
                        hitTick: credit.hit?.tick, damage: credit.hit?.damage, state: auditState(now) });
                    break;
                }
                await phoenixTick(ctx, now.tick);
            }
        }
    } finally { off(); }
    const { hit, death } = credit;
    if (!death || !hit || !spent || hit.tick > death.tick || !inGripRange(death.x, death.z))
        throw new Error('Missing a credited positive Wind Strike and Grip defeat.');
    const { x, z } = death;
    let observed: number | undefined;
    for (;;) {
        const drops = await sdk.scanGroundItems(10);
        const s = await current();
        if (drops.some(g => g.id === 1588 && g.x === x && g.z === z && g.count === 1) &&
            !old.some(g => g.x === x && g.z === z)) { observed = s.tick; break; }
        if (s.tick >= death.tick + 6) break;
        await phoenixTick(ctx, s.tick);
    }
    const proof = { index, spent, damage: hit.damage, hitTick: hit.tick, defeat: death.tick, x, z,
        itemId: 1588, observed, lifeId: entry.player.lifeId };
    auditEvent('milestone', 'heroes-grip-defeat', proof);
    return proof;
}

export async function defeatHeroesGrip(ctx: QuestContext, stage: number) {
    const current = await phoenixReader(ctx);
    if (stage === 5 && await syncHeroesPartner(ctx, 'grip-defeated') === 'ready')
        return { resumed: true, stage: 5 };
    let synced = false;
    for (;;) {
        const s = await current();
        if ((s.skills.find(v => v.name === 'Magic')?.level ?? 0) < 1) throw new Error('Need Magic for Wind Strike.');
        if (s.equipment.some(i => /staff|battlestaff/i.test(i.name))) throw new Error('Use loose runes for Grip.');
        await preparePhoenixRunes(ctx);
        await reachHeroesSideRoom(ctx);
        if (!synced) await syncHeroesPartner(ctx, 'phoenix-ready');
        synced = true;
        const result = await windowFight(ctx, current);
        if (!result) continue;
        for (;;) {
            const read = await readHeroesGangPage(ctx);
            await current();
            if (read.stage === 5) break;
            if (read.stage !== 4) throw new Error('Unexpected journal after Grip.');
            await phoenixTick(ctx, read.state.tick);
        }
        if (await syncHeroesPartner(ctx, 'grip-defeated') === 'ready')
            return { stage: 5, resumed: false, result };
        synced = false;
    }
}
