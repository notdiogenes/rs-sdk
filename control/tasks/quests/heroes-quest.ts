import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { questPhase, type QuestContext } from './shared';

const journal = 7363;
// quest_hero/scripts/quest_hero.rs2 checks these completed quests and QP.
// Later skill checks belong to the corresponding item routes.
const required = [
    [7345, 'shield', 'Shield of Arrav'], [7367, 'lost-city', 'Lost City'],
    [7368, 'merlin', "Merlin's Crystal"], [7383, 'dragon', 'Dragon Slayer'],
] as const;

export function heroesEntry({ questJournal: quests, questPoints: points }: Pick<BotWorldState, 'questJournal' | 'questPoints'>) {
    const progress = quests?.[journal];
    if (!progress || points === undefined) return;
    if (progress === 'complete') return { step: 'complete' } as const;
    if (progress === 'in-progress') return { step: 'resume' } as const;
    if (required.some(([id]) => !quests?.[id])) return;
    if (points < 55) return { step: 'blocked', reason: 'points', need: '55 quest points' } as const;
    for (const [id, reason, need] of required) {
        if (quests?.[id] !== 'complete') return { step: 'blocked', reason, need } as const;
    }
    return { step: 'eligible' } as const;
}

// The first checkpoint is read-only. Never interpret a partial login frame
// as an unmet requirement or an earlier life as permission to proceed.
export async function checkHeroesEntry({ sdk }: QuestContext) {
    questPhase('heroes-preflight', 'Checking Heroes’ Quest entry requirements');
    let previous = await sdk.waitForReady();
    auditEvent('check', 'heroes-entry', { state: auditState(previous) });
    for (;;) {
        const state = await sdk.waitForStateUpdate();
        const alive = state.inGame && state.player && !state.player.isDead && state.player.hp > 0;
        const fresh = alive && previous.inGame && previous.player && !previous.player.isDead &&
            state.player?.lifeId === previous.player.lifeId && state.tick > previous.tick && sdk.getStateAge() < 2000;
        previous = state;
        const decision = fresh ? heroesEntry(state) : undefined;
        if (!decision) continue;
        auditEvent(decision.step === 'blocked' ? 'failure' : 'milestone', 'heroes-preflight-result', {
            ...decision, tick: state.tick, questPoints: state.questPoints, journal: state.questJournal?.[journal],
            state: auditState(state),
        });
        return decision;
    }
}

if (import.meta.main) {
    const run = await runScript(async ctx => {
        const result = await checkHeroesEntry(ctx);
        if (result.step === 'blocked') throw new Error('Heroes’ Quest requires ' + result.need);
        console.log('Heroes’ Quest preflight only — ' + result.step + '. No quest actions taken.');
    }, { printState: false });
    if (!run.success) process.exitCode = 1;
}
