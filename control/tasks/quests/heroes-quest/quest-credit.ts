import { auditEvent } from '../../../../sdk/audit-trace';
import { createCombatAudit } from '../../../../sdk/combat-audit';
import { executionWait } from '../../../../sdk/execution-context';
import type { BotWorldState, NearbyNpc, PlayerState } from '../../../../sdk/types';
import { availableQuestTarget } from '../quest-combat';
import type { QuestContext } from '../shared';
import { freshHeroesState, visibleHeroesPlayer } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
const tile = (n: NearbyNpc) => ({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z });
export const observeHeroesTick = ({ sdk }: QuestContext, tick: number) => executionWait<void>(resolve => sdk.onStateUpdate(s => {
    if (s.tick > tick || !s.inGame || s.player?.isDead) resolve();
}));

export function heroesTarget(s: State, npcId: number) {
    const target = availableQuestTarget(s, npcId);
    if (target?.reachable === true && target.distance <= 15 &&
        target.optionsWithIndex.some(o => o.opIndex === 2 && /^attack$/i.test(o.text))) return target;
}

// Subscribe before attacking, including for a one-hit kill. Record only new
// credit on this life and NPC slot. Disappearance alone is inconclusive.
function track(start: State, index: number, npcId: number, inScene: (p: PlayerState) => boolean) {
    type Credit = { targetType: string; targetId: number; targetIndex: number;
        tick: number; damage: number; x: number; z: number; level: number };
    let server: Credit | undefined;
    let hit: Credit | undefined;
    let zero: { tick: number; damage: number; x: number; z: number } | undefined;
    const audit = createCombatAudit((name, data) => {
        const e = data as Credit;
        if (e.targetType !== 'npc' || e.targetId !== npcId || e.targetIndex !== index || e.level !== 0 ||
            e.tick < start.tick || !(e.damage > 0)) return;
        if (name === 'combat-kill') server = e;
        if (name === 'combat-hit' || name === 'combat-hit-observed') hit = e;
    });
    audit(start);
    function update(s: BotWorldState) {
        if (!visibleHeroesPlayer(s) || s.player.lifeId !== start.player.lifeId || s.player.isDead ||
            !inScene(s.player)) return;
        audit(s);
        const npc = s.nearbyNpcs.find(n => n.id === npcId && n.index === index);
        if (npc?.hp === 0 && hit && s.tick - hit.tick <= 8)
            zero ??= { ...tile(npc), tick: s.tick, damage: hit.damage };
    }
    function defeat(s: State) {
        // Allow time for npc_death to finish its arrival and animation delays
        // before using a client-observed hit and zero HP without server credit.
        const killed = server ?? (zero && s.tick >= zero.tick + 5 ? zero : undefined);
        if (killed) return { npcId, index, x: killed.x, z: killed.z, level: 0, damage: killed.damage,
            evidence: server ? 'server_credit' : 'zero_hitpoints', attackTick: start.tick, killTick: killed.tick };
    }
    return { update, defeat };
}

export async function fightHeroesTarget(ctx: QuestContext, start: State, index: number, {
    npcId, event, current, inScene, stop, frame,
}: {
    npcId: number; event: string; current: () => Promise<State>; inScene: (p: PlayerState) => boolean;
    stop: (s: State) => boolean; frame: (s: State) => object;
}) {
    const { sdk } = ctx;
    const credit = track(start, index, npcId, inScene);
    const unsubscribe = sdk.onStateUpdate(credit.update);
    let lastAttack = -Infinity, missing: number | undefined;
    try {
        let s = start;
        for (;;) {
            credit.update(s);
            const defeat = credit.defeat(s);
            if (defeat) {
                auditEvent('milestone', event + '-defeat', { ...defeat, ...frame(s) });
                return defeat;
            }
            if (stop(s)) return;
            const npc = s.nearbyNpcs.find(n => n.id === npcId && n.index === index);
            if (!npc || npc.hp === 0) {
                missing ??= s.tick;
                if (s.tick >= missing + 6) {
                    auditEvent('setback', event + '-unconfirmed', { index, ...frame(s) });
                    return;
                }
            } else {
                missing = undefined;
                const combat = s.player.combat;
                const engaged = combat.inCombat && combat.targetType === 'npc' && combat.targetIndex === index;
                if (lastAttack === -Infinity || (!engaged && s.tick >= lastAttack + 6)) {
                    if (heroesTarget(s, npcId)?.index !== index) return;
                    lastAttack = s.tick;
                    const sent = await sdk.sendInteractNpc(index, 2);
                    auditEvent('check', event + '-attack', { npcId, index, hp: npc.hp,
                        ...tile(npc), optionIndex: 2, success: sent.success, ...frame(s) });
                }
            }
            await observeHeroesTick(ctx, s.tick);
            s = await current();
        }
    } finally {
        unsubscribe();
    }
}
