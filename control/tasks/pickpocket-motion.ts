import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, NearbyNpc } from '../../sdk/types';
import type { PickpocketCategory, PickpocketTiming } from '../dashboard-audit-schema';

const tile = (n: NearbyNpc) => ({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z });
const same = (a: { x: number; z: number }, b: { x: number; z: number }) => a.x === b.x && a.z === b.z;

// One observer per active operation. Snapshot scalar values because adapters can reuse objects.
// Search, recovery, bank work and the stun cooldown happen outside these operations.
export function pocketMotion(sdk: Pick<ScriptContext['sdk'], 'getState' | 'onStateUpdate'>, clock = () => performance.now()) {
    let contact: { id: number; index: number; x: number; z: number } | undefined;
    let returning = false;
    function observe(target: NearbyNpc, formation = false) {
        const timing: PickpocketTiming = {};
        const start = tile(target);
        const switched = contact && (target.id !== contact.id || target.index !== contact.index);
        let followed = contact && !switched && !same(contact, start);
        const initial = sdk.getState();
        if (!initial?.inGame || !initial.player || initial.player.isDead) return { timing, unsubscribe() {} };
        const { lifeId, level } = initial.player;
        let previousTick = initial.tick;
        let x = initial.player.worldX, z = initial.player.worldZ;
        let at = Math.round(clock());
        let invalid = false;
        const sample = (state: BotWorldState) => {
            const player = state.player;
            if (!state.inGame || !player || player.isDead || player.lifeId !== lifeId || player.level !== level ||
                state.tick < previousTick) invalid = true;
            if (invalid || !player || state.tick === previousTick) return;
            const now = Math.round(clock());
            const npc = state.nearbyNpcs.find(n => n.index === target.index && n.id === target.id);
            const pos = npc && tile(npc);
            if (pos && !same(pos, start)) followed = true;
            const step = Math.max(Math.abs(player.worldX - x), Math.abs(player.worldZ - z));
            let key: PickpocketCategory | undefined;
            if (state.tick === previousTick + 1 && step <= 2 && now >= at) {
                if (formation) key = 'positioning';
                else if (step === 0 && pos && Math.abs(player.worldX - pos.x) + Math.abs(player.worldZ - pos.z) === 1) {
                    key = 'stationary';
                } else if (step > 0 && pos) {
                    if (returning) key = 'returning';
                    else if (switched) key = 'switching';
                    else if (followed) key = 'following';
                }
            }
            if (key) {
                const total = timing[key] ??= { ticks: 0, ms: 0 };
                total.ticks++;
                total.ms += now - at;
            }
            previousTick = state.tick;
            x = player.worldX;
            z = player.worldZ;
            at = now;
        };
        const unsubscribe = sdk.onStateUpdate(sample);
        return { timing, unsubscribe };
    }
    return {
        observe,
        banked() { returning = true; },
        contact(target: NearbyNpc) {
            contact = { id: target.id, index: target.index, ...tile(target) };
            returning = false;
        },
        reset() { contact = undefined; returning = false; },
    };
}
