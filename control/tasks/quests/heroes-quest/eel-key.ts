import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { planRoute } from '../../../../sdk/navgrid/index';
import { continueDialog, questPhase, type QuestContext } from '../shared';
import { crossEelDoor, eelDungeon, eelFrame, heroesEelDungeonStage, type EelDungeon } from './eel-entry';
import { onHeroesEelDragonSide } from './eel-gate';
import { cellDoor, continueHeroesEelJail } from './eel-jail';
import { freshHeroesState, visibleHeroesPlayer } from './state';

const key = 1590;
const explore = /^So\.\.\. do you know anywhere good to explore\?$/i;
const accept = /^Yes please!$/i;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
const held = (s: State) => countItems(s.inventory, key);
const frame = (s: State) => ({ ...eelFrame(s), state: auditState(s) });

// m45_152, obj 0 20 38. The spawn is a recovery route for a player
// already on the dragon side. Never assume a key can unlock its own route.
export async function recoverHeroesDustyKey(ctx: QuestContext) {
    const { sdk } = ctx;
    const route = await eelDungeon(ctx, { exiting: true });
    const start = await route.current();
    if (held(start)) return true;
    const { player: p } = start;
    if (!onHeroesEelDragonSide(p) || start.inventory.length >= 28) return false;
    const x = 2900, z = 9766;
    const path = planRoute(p.worldX, p.worldZ, x, z, { level: 0, arrive: 1 });
    if (!path || path.doors.length) return false;
    await route.walk(x, z, 1);
    let pending: number | undefined;
    for (;;) {
        const pile = (await sdk.scanGroundItems(4)).find(i => i.id === key && i.x === x && i.z === z &&
            i.count === 1 && i.reachable === true);
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) {
            await route.current();
            continue;
        }
        const s = await route.maintain();
        if (!onHeroesEelDragonSide(s.player)) throw new Error('Changed sides during dusty key recovery.');
        if (held(s)) {
            if (pending === undefined || held(s) !== 1) throw new Error('Unverified dusty key pickup.');
            auditEvent('milestone', 'heroes-eel-key-spawn', { itemId: key, x, z, source: 'spawn-m45-152-0-20-38',
                before: 0, after: 1, ...frame(s) });
            return true;
        }
        if (s.inventory.length >= 28) return false;
        if (route.blocked(s)) await ctx.bot.closeInterface();
        else if (pile && (pending === undefined || s.tick >= pending + 6)) {
            pending = s.tick;
            const sent = await sdk.sendPickup(x, z, key);
            auditEvent('check', 'heroes-eel-key-pickup', { itemId: key, x, z, success: sent.success, ...frame(s) });
        }
        await route.observe(s.tick);
    }
}

async function askVelrak(ctx: QuestContext, route: EelDungeon) {
    const { sdk } = ctx;
    let pending: number | undefined;
    for (;;) {
        const s = await route.current();
        if (heroesEelDungeonStage(s.player) !== 'eel-key') throw new Error('Velrak is in the southern cell.');
        if (s.dialog.isOpen || s.dialog.isWaiting) {
            await continueDialog(ctx, [explore, accept]);
            continue;
        }
        if (held(s)) {
            if (held(s) !== 1) throw new Error('Unexpected dusty key balance after Velrak.');
            return s;
        }
        if (s.inventory.length >= 28) throw new Error('Need one free slot for Velrak’s dusty key.');
        if (pending !== undefined && s.tick < pending + 6) {
            await route.observe(s.tick);
            continue;
        }
        const before = await route.walk(2931, 9685, 2);
        if (held(before)) continue;
        const npc = before.nearbyNpcs.find(n => n.id === 798 && /^Velrak the explorer$/i.test(n.name) &&
            n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^talk-to$/i.test(o.text)));
        if (!npc) {
            await route.observe(before.tick);
            continue;
        }
        pending = before.tick;
        const sent = await sdk.sendTalkToNpc(npc.index);
        auditEvent('check', 'heroes-eel-velrak', { id: npc.id, index: npc.index, optionIndex: 1,
            success: sent.success, ...frame(before) });
    }
}

export async function continueHeroesEelKey(ctx: QuestContext, keySource?: string) {
    const route = await eelDungeon(ctx);
    const start = await route.current();
    questPhase('heroes-eel-key', frame(start), 'Asking Velrak about exploring the dungeon');
    let source = held(start) ? keySource === 'bank' ? 'bank' : 'held' : 'velrak';
    for (;;) {
        let s = await route.current();
        const stage = heroesEelDungeonStage(s.player);
        if (!stage || stage === 'eel-entry') throw new Error('Reach the prison before asking Velrak for a key.');
        if (stage === 'eel-key') {
            if (!held(s)) {
                s = await askVelrak(ctx, route);
                auditEvent('milestone', 'heroes-eel-key-received', { itemId: key, source, before: 0, after: 1,
                    ...frame(s) });
            }
            // Leaving the cell uses Open, never the key. jail_doors.rs2
            // returns the player to the north tile and keeps both keys.
            const jail = countItems(s.inventory, 1591);
            s = await crossEelDoor(ctx, route, { ...cellDoor, standZ: 9689, destZ: 9690 });
            if (countItems(s.inventory, 1591) < jail) throw new Error('Lost the jail key while leaving Velrak.');
            if (!held(s)) {
                source = 'velrak-reissue';
                auditEvent('setback', 'heroes-eel-key-lost', { source, itemId: key, ...frame(s) });
            }
        }
        if (held(s)) {
            if (route.blocked(s)) throw new Error('Interface still open after receiving the dusty key.');
            const result = { next: 'eel-gate', source, itemId: key, count: held(s), ...eelFrame(s) } as const;
            auditEvent('milestone', 'heroes-eel-key-ready', { ...result, state: auditState(s) });
            return result;
        }
        await continueHeroesEelJail(ctx);
    }
}
