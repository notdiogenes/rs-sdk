import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { questPhase, type QuestContext } from '../shared';
import { crossEelDoor, eelDungeon, eelFrame, heroesEelDungeonStage, LostDungeonKey, type EelDungeon } from './eel-entry';
import { fightHeroesTarget, heroesTarget } from './quest-credit';
import { freshHeroesState, visibleHeroesPlayer } from './state';

const jailer = 201, key = 1591;
type State = Awaited<ReturnType<typeof freshHeroesState>>;
const held = (s: State) => countItems(s.inventory, key);
const frame = (s: State) => ({ ...eelFrame(s), state: auditState(s) });
const inPrison = (p: State['player']) => p.level === 0 &&
    Math.max(Math.abs(p.worldX - 2933), Math.abs(p.worldZ - 9693)) <= 17;

async function recover(ctx: QuestContext, route: EelDungeon, source: string) {
    const { sdk } = ctx;
    const stale = () => !visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000;
    for (;;) {
        const near = await route.walk(2933, 9693, 3);
        if (held(near)) return source;
        if (near.inventory.length >= 28) throw new Error('Need one free slot for the jail key.');
        const old = (await sdk.scanGroundItems(15)).some(i => i.id === key);
        if (stale()) continue;
        const start = await route.current();
        const npc = heroesTarget(start, jailer);
        if (!npc || old || route.blocked(start)) {
            await route.observe(start.tick);
            continue;
        }
        const defeat = await fightHeroesTarget(ctx, start, npc.index, { npcId: jailer,
            event: 'heroes-eel-jailer', current: route.maintain, inScene: inPrison, frame,
            stop: s => !inPrison(s.player) || route.blocked(s) || !!held(s) });
        if (!defeat) continue;
        const { index, x, z } = defeat;
        const details = { itemId: key, source, index, x, z, before: 0 };
        let pending: number | undefined;
        for (;;) {
            const pile = (await sdk.scanGroundItems(15)).find(i => i.id === key && i.x === x && i.z === z &&
                i.count === 1 && i.reachable === true);
            if (stale()) {
                await route.current();
                continue;
            }
            const s = await route.current();
            if (held(s)) {
                if (held(s) !== 1 || pending === undefined) throw new Error('Unverified jail key gain.');
                auditEvent('milestone', 'heroes-eel-jail-received', { ...details, after: 1, scanTick: pending, ...frame(s) });
                return source;
            }
            if (s.inventory.length >= 28) throw new Error('Need one free slot for the jail key.');
            if (route.blocked(s)) {
                await ctx.bot.closeInterface();
            } else if (pending === undefined || s.tick >= pending + 6) {
                if (pile) {
                    pending = s.tick;
                    const sent = await sdk.sendPickup(x, z, key);
                    auditEvent('check', 'heroes-eel-jail-pickup', { ...details, success: sent.success, ...frame(s) });
                } else if (heroesTarget(s, jailer)) {
                    auditEvent('setback', 'heroes-eel-jail-expired', { ...details, ...frame(s) });
                    source = 'jailer-reissue';
                    break;
                }
            }
            await route.observe(s.tick);
        }
    }
}

export const cellDoor = { id: 2631, x: 2931, z: 9690, option: 'open', standX: 2931, destX: 2931 };
export async function continueHeroesEelJail(ctx: QuestContext, keySource?: string) {
    const route = await eelDungeon(ctx);
    const start = await route.current();
    questPhase('heroes-eel-jail', frame(start), 'Finding Velrak’s jail key');
    const stage = heroesEelDungeonStage(start.player);
    if (!stage || stage === 'eel-entry') throw new Error('Reach the Taverley prison passage before the jailer.');
    let source = held(start) ? keySource === 'bank' ? 'bank' : 'held' : 'jailer';
    for (;;) {
        const s = await route.current();
        const inside = heroesEelDungeonStage(s.player) === 'eel-key';
        if (inside || countItems(s.inventory, 1590)) {
            const next = inside ? 'eel-key' : 'eel-gate';
            const result = { next, itemId: inside ? key : 1590, count: inside ? held(s) : countItems(s.inventory, 1590),
                source: inside ? source : 'held', ...eelFrame(s) } as const;
            auditEvent('milestone', 'heroes-eel-jail-ready', { ...result, state: auditState(s) });
            return result;
        }
        if (!held(s)) source = await recover(ctx, route, source);
        try {
            // dungeonjail faces south: use the key on the north side, not
            // the other 2631 at z9694. The script retains the jail key.
            await crossEelDoor(ctx, route, { ...cellDoor, standZ: 9690, destZ: 9689, use: key });
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof LostDungeonKey)) throw error;
            const after = await route.current();
            if (held(after)) throw error;
            auditEvent('setback', 'heroes-eel-jail-lost', { source, ...frame(after) });
            if (heroesEelDungeonStage(after.player) === 'eel-key')
                await crossEelDoor(ctx, route, { ...cellDoor, standZ: 9689, destZ: 9690 });
            source = 'jailer-reissue';
        }
    }
}
