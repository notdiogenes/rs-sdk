import { expect, test } from 'bun:test';
import { checkHeroesEntry, heroesEntry, heroesObjectives } from './heroes-quest';
import type { QuestContext } from './shared';

const journal = { 7363: 'not-started', 7345: 'complete', 7367: 'complete', 7368: 'complete', 7383: 'complete' } as const;
const valid = { questJournal: journal, questPoints: 55 };

test('Achietties accepts either completed Shield route at exactly 55 points', () => {
    expect(heroesEntry(valid)?.step).toBe('eligible');
    expect(heroesEntry({ ...valid, questPoints: 54 })?.reason).toBe('points');
    for (const [id, reason] of [[7345, 'shield'], [7367, 'lost-city'], [7368, 'merlin'], [7383, 'dragon']] as const) {
        expect(heroesEntry({ ...valid, questJournal: { ...journal, [id]: 'in-progress' } })?.reason).toBe(reason);
    }
});

test('partial observations do not prove a block, and existing progress takes precedence', () => {
    expect(heroesEntry({ questJournal: journal })).toBeUndefined();
    expect(heroesEntry({ questPoints: 0, questJournal: { 7363: 'not-started' } })).toBeUndefined();
    expect(heroesEntry({ questPoints: 0, questJournal: { 7363: 'in-progress' } })?.step).toBe('resume');
    expect(heroesEntry({ questPoints: 56, questJournal: { 7363: 'complete' } })?.step).toBe('complete');
});

test('ignore stale, dead and first post-respawn frames until the new life advances', async () => {
    const frame = (tick: number, lifeId: number, isDead = false) =>
        ({ ...valid, tick, inGame: true, player: { lifeId, isDead, hp: isDead ? 0 : 70 } });
    const frames = [frame(1, 1), frame(2, 1), frame(3, 1, true), frame(4, 2), frame(5, 2)];
    const sdk = {
        waitForReady: async () => frame(1, 1),
        waitForStateUpdate: async () => frames.shift(),
        getStateAge: () => frames.length === 3 ? 3000 : 0,
    };
    expect((await checkHeroesEntry({ sdk } as unknown as QuestContext)).step).toBe('eligible');
    expect(frames).toHaveLength(0);
});

test('acceptance needs all three objectives in the refreshed journal', () => {
    const goals = ["An Entranan firebird feather", "A cooked lava eel", "A master thief's armband"];
    expect(heroesObjectives(goals.join('. '))).toBe(true);
    for (const goal of goals) expect(heroesObjectives(goals.filter(g => g !== goal).join('. '))).toBe(false);
});
