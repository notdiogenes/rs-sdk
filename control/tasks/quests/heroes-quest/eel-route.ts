import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { QuestContext } from '../shared';
import { heroesEelDungeonStage, LostDungeonKey, LostFishingSupply } from './eel-entry';
import { onHeroesEelDragonSide } from './eel-gate';
import { canUseHeroesMaze, insideHeroesMaze, leaveHeroesMaze } from './eel-maze';
import { freshHeroesState } from './state';

export async function continueHeroesEelRoute(ctx: QuestContext, stop?: string) {
    const start = await freshHeroesState(ctx);
    const life = start.player.lifeId;
    const held = (id: number) => start.inventory.some(i => i.id === id);
    const dungeon = heroesEelDungeonStage(start.player);
    let step: string = 'eel-kit';
    let keySource: string | undefined;
    if (dungeon) {
        const west = onHeroesEelDragonSide(start.player);
        if (held(2148) || held(2149)) step = west && stop === 'eel-fish' ? 'eel-fish' : 'eel-cook';
        else if (west && stop === 'eel-gate') step = 'eel-gate';
        else if (west && held(313) && (held(1585) || held(1582) && held(307))) step = 'eel-rod';
        else if (west) step = 'eel-fish';
        else if (dungeon === 'eel-jail' && held(1590)) step = 'eel-gate';
        else step = dungeon;
    }
    for (;;) {
        throwIfExecutionAborted();
        const s = await freshHeroesState(ctx);
        if (s.player.lifeId !== life) throw new Error('Life changed on the lava eel route.');
        if (!s.inventory.some(i => i.id === 1583)) throw new Error('Missing fire feather on the lava eel route.');
        if (step === 'eel-kit' && insideHeroesMaze(s)) {
            await leaveHeroesMaze(ctx);
            continue;
        }
        if (step === 'eel-kit' && canUseHeroesMaze(s)) step = 'eel-fish';
        auditEvent('decision', 'heroes-eel-resume', { step, lifeId: life, tick: s.tick, state: auditState(s) });
        try {
            const result = await run(step);
            throwIfExecutionAborted();
            // A banked or recovered dusty key skips Velrak. The key checkpoint
            // on this branch ends only after a verified crossing with the key.
            if (stop === 'eel-key' && step === 'eel-gate' && result.next === 'eel-fish' &&
                'source' in result && result.source === 'dusty-key') return result;
            if ((step === stop && result.next !== 'eel-kit') || !result.next.startsWith('eel-')) return result;
            if ('keySource' in result) keySource = result.keySource;
            if (result.next === 'eel-kit') keySource = undefined;
            step = result.next;
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof LostDungeonKey || error instanceof LostFishingSupply)) throw error;
            const after = await freshHeroesState(ctx);
            if (after.player.lifeId !== life || after.questPoints !== start.questPoints ||
                after.questJournal?.[7363] !== 'in-progress' || !after.inventory.some(i => i.id === 1583)) throw error;
            keySource = undefined;
            if (error instanceof LostFishingSupply) {
                const { resupplyHeroesEel } = await import('./eel-fish');
                const { monitorEelRoute } = await import('./eel-kit');
                const result = await resupplyHeroesEel(ctx, monitorEelRoute(ctx, after), error.message);
                step = result.next;
                continue;
            }
            if (heroesEelDungeonStage(after.player) !== 'eel-jail') throw error;
            step = 'eel-jail';
        }
    }

    async function run(stage: string) {
        switch (stage) {
            case 'eel-kit': {
                const { prepareHeroesEelKit } = await import('./eel-kit');
                const kit = await prepareHeroesEelKit(ctx);
                // A saved intermediate is already at its own checkpoint.
                // Recheck the requested boundary without making a second one.
                if (stop === 'eel-oil' && kit.itemId === 1582 && kit.count) return { ...kit, next: 'eel-oil' };
                if (stop === 'eel-rod' && kit.itemId === 1585) return { ...kit, next: 'eel-rod' };
                if (stop === 'eel-cook' && kit.itemId === 2149) return { ...kit, next: 'eel-cook' };
                return kit;
            }
            case 'eel-oil': return (await import('./eel-oil')).prepareHeroesEelOil(ctx);
            case 'eel-rod': return (await import('./eel-rod')).prepareHeroesEelRod(ctx);
            case 'eel-entry': return (await import('./eel-entry')).continueHeroesEelEntry(ctx);
            case 'eel-jail': return (await import('./eel-jail')).continueHeroesEelJail(ctx, keySource);
            case 'eel-key': return (await import('./eel-key')).continueHeroesEelKey(ctx, keySource);
            case 'eel-gate': return (await import('./eel-gate')).continueHeroesEelGate(ctx);
            case 'eel-fish': return (await import('./eel-fish')).continueHeroesEelFish(ctx);
            case 'eel-cook': return (await import('./eel-cook')).continueHeroesEelCook(ctx);
            default: throw new Error('Unknown lava eel stage ' + stage);
        }
    }
}
