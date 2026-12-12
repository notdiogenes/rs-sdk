import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { QuestContext } from '../shared';
import { heroesGangProgress } from './gang-journal';
import { heroesGangRoute } from './eel-kit';
import { gruborOutside, inTreasure } from './black-arm-rooms';
import { inChampionsShop, wearingBlackArmour } from './black-arm-disguise';
import { inHeroesHideout, phoenixRoom } from './phoenix-routes';
import { freshHeroesState } from './state';

type Snapshot = Awaited<ReturnType<typeof freshHeroesState>>;

// The journal keeps the entire story so the last completed exchange, not
// the first matching dialogue, determines which handoff can resume.
export function gangResume(page: string, s: Snapshot, stop?: string) {
    const held = (id: number) => s.inventory.reduce((n, i) => n + (i.id === id ? i.count : 0), 0);
    const { worldX: x, worldZ: z, level } = s.player;
    const meeting = level === 0 && (x === 2784 || x === 2785) && z === 3185;
    const island = x >= 2700 && x < 2840 && z >= 3140 && z <= 3260;
    const stage = heroesGangProgress(page);
    // A restarted step can be one journal transition ahead of its initial
    // page. Its own controller still has to validate the resulting items.
    if (stage === 6 && stop === 'straven') return 'straven';
    if (stage === 13 && stop === 'katrine') return 'katrine';
    if (stage === 7 && (stop === 'black-arm' || stop === 'disguise')) return stop;
    if (stage === 8 && stop === 'grubor') return stop;
    if (stage === 9 && stop === 'papers') return stop;
    if (stage === 10 && stop === 'garv') return stop;
    if (stage === 11 && (stop === 'misc-key' || stop === 'present-papers')) return stop;
    if (stage === 11 && stop === 'cupboard' && !held(1586) && !held(1588)) return 'cupboard';
    if (stage === 11 && stop === 'treasure' && held(1588)) return 'treasure';
    if (stage === 11 && stop === 'keyring') {
        if (level === 0 && x === 2775 && z === 3197 && !held(1586) && !held(1588)) return 'cupboard';
        if (held(1588) || !island || Math.max(Math.abs(x - 2777), Math.abs(z - 3198)) <= 2) return 'keyring';
        return 'cupboard';
    }
    if (stage === 12 && (stop === 'chest' || (stop === 'katrine' && !island && level === 0))) return stop;
    switch (stage) {
        case 1: return heroesGangRoute(page);
        case 2: return phoenixRoom(s) === 'restaurant' ? 'alfonse' : 'phoenix-outbound';
        case 3: return 'charlie';
        case 4:
            if (phoenixRoom(s) === 'side') return 'grip';
            return held(1586) && !meeting ? 'side-room' : 'side-key';
        case 5:
            if (inHeroesHideout(s)) return 'straven';
            // J5 commits on the kill, before Black Arm acknowledges the drop.
            if (!held(1577) && phoenixRoom(s) === 'side') return 'grip';
            return held(1577) && !meeting ? 'phoenix-return' : 'receive-candle';
        case 6: case 13: return 'reward';
        case 7:
            if (inChampionsShop(s)) return 'disguise';
            if (level === 0 && x === gruborOutside[0] && z === gruborOutside[1]) return 'grubor';
            return wearingBlackArmour(s) && (held(995) >= 60 || island || level === 1) ? 'black-arm-outbound' : 'disguise';
        case 8: return 'papers';
        case 9: return 'garv';
        case 10: return 'present-papers';
        case 11:
            if (inTreasure(s.player)) return 'chest';
            // A restart after pickup can still owe Phoenix a keyring reply.
            if (level === 0 && Math.max(Math.abs(x - 2777), Math.abs(z - 3198)) <= 2 &&
                (held(1588) || !held(1586))) return 'keyring';
            if (held(1588)) return 'treasure';
            if (held(1586)) return 'give-key';
            return 'misc-key';
        case 12:
            if (level === 0 && Math.max(Math.abs(x - 3186), Math.abs(z - 3385)) <= 3) return 'katrine';
            return held(1577) === 1 && !meeting ? 'black-arm-return' : 'share-candle';
        default: throw new Error('Could not identify the gang assignment in the Heroes’ Quest journal.');
    }
}

async function continueStage(ctx: QuestContext, step: string) {
    switch (step) {
        case 'phoenix': case 'alfonse': case 'charlie': case 'side-room': case 'grip': case 'straven':
            return (await import('./phoenix')).continueHeroesPhoenix(ctx, step);
        case 'black-arm': case 'disguise': case 'grubor': case 'papers': case 'garv':
        case 'present-papers': case 'misc-key': case 'cupboard': case 'keyring':
        case 'treasure': case 'chest': case 'katrine':
            return (await import('./black-arm')).continueHeroesBlackArm(ctx, step);
        case 'side-key': case 'give-key': case 'receive-candle': case 'share-candle':
            return (await import('./gang-partner')).continueHeroesPartner(ctx, step);
        case 'phoenix-outbound': case 'black-arm-outbound': case 'phoenix-return': case 'black-arm-return':
            return (await import('./gang-travel')).continueHeroesGangTravel(ctx, step);
        default: throw new Error('Unknown Heroes’ Quest gang step ' + step);
    }
}

export async function continueHeroesGang(ctx: QuestContext, page: string, stop?: string) {
    const s = await freshHeroesState(ctx);
    let step: string = gangResume(page, s, stop);
    if (step === 'gang') throw new Error('Missing gang membership in the Heroes’ Quest journal.');
    while (step !== 'reward') {
        throwIfExecutionAborted();
        const now = await freshHeroesState(ctx);
        if (s.player.lifeId !== now.player.lifeId || now.questJournal?.[7363] !== 'in-progress')
            throw new Error('Player or quest changed during the gang assignment.');
        auditEvent('decision', 'heroes-gang-route', { step, lifeId: s.player.lifeId, state: auditState(now) });
        if (step === 'grip' && stop === 'cupboard')
            return (await import('./phoenix-grip')).observeHeroesCupboard(ctx);
        const result = await continueStage(ctx, step);
        throwIfExecutionAborted();
        if (step === stop) return result;
        step = result.next;
    }
}
