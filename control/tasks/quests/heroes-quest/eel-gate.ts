import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { componentAt } from '../../../../sdk/navgrid/reach';
import type { PlayerState } from '../../../../sdk/types';
import { questPhase, type QuestContext } from '../shared';
import { crossEelDoor, eelDungeon, eelFrame, heroesEelDungeonStage, leaveHeroesEelDungeon, LostDungeonKey,
    type EelDungeon } from './eel-entry';
import { freshHeroesState } from './state';

// m45_153 and jail_doors.rs2. The west side shares a walkable component
// with the lava spots, the 1590 spawn and neither the jail nor the ladder.
const gate = { id: 2623, x: 2924, z: 9803, option: 'open', standZ: 9803, destZ: 9803 };
const east = gate.x, west = east - 1;

export function onHeroesEelDragonSide(p: PlayerState) {
    if (!heroesEelDungeonStage(p)) return false;
    const component = componentAt(0, west, gate.z);
    return component !== 0 && component === componentAt(0, p.worldX, p.worldZ);
}

async function approachWest(ctx: QuestContext, route: EelDungeon) {
    // The generic walker can open 2623 on its way to the west edge and
    // then try to walk back through the locked gate from the east side.
    const distance = (p: PlayerState) => Math.max(Math.abs(p.worldX - west), Math.abs(p.worldZ - gate.z));
    if (distance((await route.current()).player) > 9) await route.walk(2919, 9799);
    let pending: number | undefined;
    for (;;) {
        const s = await route.maintain();
        if (!onHeroesEelDragonSide(s.player)) throw new Error('Left the dragon side before opening the gate.');
        if (!distance(s.player)) return;
        if (route.blocked(s)) {
            await ctx.bot.closeInterface();
        } else if (pending === undefined || s.tick >= pending + 8) {
            pending = s.tick;
            const sent = await ctx.sdk.sendWalk(west, gate.z);
            auditEvent('check', 'heroes-eel-west-approach', { ...eelFrame(s), x: west, z: gate.z,
                success: sent.success, state: auditState(s) });
        }
        await route.observe(s.tick);
    }
}

export async function leaveHeroesEelGate(ctx: QuestContext) {
    const route = await eelDungeon(ctx, { exiting: true });
    const s = await route.current();
    if (!onHeroesEelDragonSide(s.player)) return s;
    await approachWest(ctx, route);
    // The door locks behind the player. Open works without a dusty key
    // on the way out, including after a loss or the last bait was spent.
    const after = await crossEelDoor(ctx, route, { ...gate, standX: west, destX: east });
    auditEvent('milestone', 'heroes-eel-gate-east', { ...eelFrame(after), state: auditState(after) });
    return after;
}

export async function exitHeroesEelRoute(ctx: QuestContext) {
    const start = await freshHeroesState(ctx);
    if (!heroesEelDungeonStage(start.player)) return start;
    await leaveHeroesEelGate(ctx);
    return leaveHeroesEelDungeon(ctx);
}

export async function continueHeroesEelGate(ctx: QuestContext) {
    const route = await eelDungeon(ctx);
    const start = await route.current();
    questPhase('heroes-eel-gate', { ...eelFrame(start), state: auditState(start) }, 'Crossing the dusty key gate');
    const resume = onHeroesEelDragonSide(start.player);
    if (!resume && (!heroesEelDungeonStage(start.player) ||
        componentAt(0, start.player.worldX, start.player.worldZ) !== componentAt(0, east, gate.z)))
        throw new Error('Wrong approach to the dusty key gate.');
    async function recover() {
        const s = await route.current();
        auditEvent('setback', 'heroes-eel-gate-missing-key', { ...eelFrame(s), state: auditState(s) });
        return { next: 'eel-kit', ...eelFrame(await exitHeroesEelRoute(ctx)) } as const;
    }
    if (!resume && !countItems(start.inventory, 1590)) return recover();
    let after;
    try {
        after = resume ? await route.maintain() :
            await crossEelDoor(ctx, route, { ...gate, standX: east, destX: west, use: 1590 });
    } catch (error) {
        if (!(error instanceof LostDungeonKey)) throw error;
        return recover();
    }
    const before = eelFrame(start), frame = eelFrame(after);
    if (!onHeroesEelDragonSide(after.player) || route.blocked(after) || before.dusty !== frame.dusty ||
        before.rod !== frame.rod || before.bait !== frame.bait)
        throw new Error('Could not verify the dusty key crossing and fishing kit.');
    const result = { next: 'eel-fish', source: resume ? 'west' : 'dusty-key', ...frame } as const;
    auditEvent('milestone', 'heroes-eel-gate-ready', { ...result, state: auditState(after) });
    return result;
}
