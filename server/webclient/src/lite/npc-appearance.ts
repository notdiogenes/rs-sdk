import type { LiteClient } from './LiteClient.js';
import type { BotWorldState } from '#/bot/types.js';
import type { NpcAppearanceAttack } from '../../../../sdk/types';

type SceneNpc = BotWorldState['nearbyNpcs'][number];
type ScenePlayer = NonNullable<BotWorldState['player']>;

export type NpcAppearanceFrame = {
    inGame: boolean;
    modalOpen: boolean;
    dialog: { isOpen: boolean } | null;
    player: Pick<ScenePlayer, 'worldX' | 'worldZ' | 'level' | 'lifeId' | 'isDead' | 'combat'> | null;
    nearbyNpcs: Pick<SceneNpc, 'index' | 'id' | 'x' | 'z' | 'tileX' | 'tileZ' | 'hp' | 'inCombat' | 'reachable' | 'optionsWithIndex'>[];
};
export type NpcAppearanceGuard = Pick<BotWorldState, 'player' | 'modalOpen'>;

type Position = { x: number; z: number; level: number };
type Result = ReturnType<LiteClient['interactNpc']>;

const distance = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export function prepareNpcAppearanceAttack(action: NpcAppearanceAttack, frame: NpcAppearanceFrame | null) {
    const player = frame?.player;
    if (!player || !frame.inGame || player.isDead || player.combat.inCombat ||
        frame.dialog?.isOpen || frame.modalOpen || !action.spawn) return;
    const stand = { x: player.worldX, z: player.worldZ, level: player.level };
    if (stand.level !== action.spawn.level || distance(stand, action.spawn) !== 1) return;
    return { stand, lifeId: player.lifeId };
}

export function npcAppearanceDecision(
    action: NpcAppearanceAttack, armed: NonNullable<ReturnType<typeof prepareNpcAppearanceAttack>>, frame: NpcAppearanceFrame | null,
) {
    const current = prepareNpcAppearanceAttack(action, frame);
    if (!current || current.lifeId !== armed.lifeId || distance(current.stand, armed.stand) !== 0) return { type: 'cancel' } as const;

    const eligible = frame!.nearbyNpcs.filter(npc => npc.id === action.npcId && npc.hp !== 0 &&
        !npc.inCombat && npc.reachable !== false && npc.optionsWithIndex.some(option => /^attack$/i.test(option.text)));
    const npc = eligible.find(target => target.index === action.npcIndex);
    if (npc && distance(current.stand, { x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, level: current.stand.level }) <= 1) {
        return { type: 'attack', option: npc.optionsWithIndex.find(option => /^attack$/i.test(option.text))!.opIndex } as const;
    }
    if (action.window) {
        const targetVisible = frame!.nearbyNpcs.some(npc => npc.index === action.npcIndex && npc.id === action.npcId);
        const adjacentOption = eligible.some(npc => distance(current.stand,
            { x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, level: current.stand.level }) <= 1);
        if (targetVisible || adjacentOption) return { type: 'cancel' } as const;
    } else if (eligible.length) return { type: 'cancel' } as const;
    return { type: 'wait' } as const;
}

export const canRetryNpcAppearance = (result: Result) => !result.success && result.reason === 'target_not_found';
