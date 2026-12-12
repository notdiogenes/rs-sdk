import { expect, test } from 'bun:test';
import { executionContext } from '../../../sdk/execution-context';
import { checkHeroesEntry, heroesEntry, heroesObjectives, readResumedHeroesJournal } from './heroes-quest';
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

function resumedJournal() {
    const goal = "An Entranan firebird feather. A cooked lava eel. A master thief's armband.";
    const f = { tick: 10, life: 1, combat: true, points: 55, progress: 'in-progress', modal: -1,
        failures: 1, listeners: 0, advance: () => {},
        clicks: [] as number[], fail: () => { f.tick += 17; }, error: 'waitForCondition timed out' };
    const state = () => ({ tick: f.tick, inGame: true, questJournal: { 7363: f.progress }, questPoints: f.points,
        player: { lifeId: f.life, hp: 70, isDead: false, combat: { inCombat: f.combat } },
        dialog: { isOpen: false }, modalInterface: f.modal });
    const ctx = {
        bot: { closeInterface: async () => {} },
        sdk: {
            getState: state, getStateAge: () => 0,
            onStateUpdate: (notify: () => void) => {
                f.listeners++;
                queueMicrotask(() => { f.tick++; f.advance(); notify(); });
                return () => { f.listeners--; };
            },
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7363);
                f.clicks.push(f.tick);
                return { success: true };
            },
            waitForCondition: async (condition: (s: unknown) => boolean) => {
                if (f.clicks.length <= f.failures) {
                    f.fail();
                    throw new Error(f.error);
                }
                const openQuestJournal = { title: "Heroes' Quest", text: goal };
                expect(condition({ ...state(), openQuestJournal })).toBe(false);
                f.tick++;
                const next = { ...state(), openQuestJournal };
                expect(condition(next)).toBe(true);
                return next;
            },
        },
    } as unknown as QuestContext;
    return { f, ctx, goal };
}

test('a vanished combat journal requires a fresh page on the same life', async () => {
    const { f, ctx, goal } = resumedJournal();
    expect(await readResumedHeroesJournal(ctx)).toBe(goal);
    expect(f.clicks).toEqual([10, 27]);
});

test('combat can start while the resumed journal is opening', async () => {
    const { f, ctx, goal } = resumedJournal();
    f.combat = false;
    f.fail = () => { f.tick += 17; f.combat = true; };
    expect(await readResumedHeroesJournal(ctx)).toBe(goal);
    expect(f.clicks).toEqual([10, 27]);
});

test('two combat timeouts shift the third journal click by one tick', async () => {
    const { f, ctx, goal } = resumedJournal();
    f.failures = 2;
    expect(await readResumedHeroesJournal(ctx)).toBe(goal);
    expect(f.clicks).toEqual([10, 27, 45]);
    expect(f.listeners).toBe(0);
});

test('the next repeated timeout waits two advancing ticks', async () => {
    const { f, ctx, goal } = resumedJournal();
    f.failures = 3;
    expect(await readResumedHeroesJournal(ctx)).toBe(goal);
    expect(f.clicks).toEqual([10, 27, 45, 64]);
    expect(f.listeners).toBe(0);
});

for (const fault of ['life', 'quest', 'points', 'modal', 'cancel']) {
    test('journal shift releases the listener and stops on ' + fault, async () => {
        const { f, ctx } = resumedJournal();
        const cancel = new AbortController();
        f.failures = 2;
        f.advance = () => {
            if (fault === 'life') f.life++;
            if (fault === 'quest') f.progress = 'complete';
            if (fault === 'points') f.points++;
            if (fault === 'modal') f.modal = 8134;
            if (fault === 'cancel') cancel.abort(new Error('cancelled'));
        };
        const read = executionContext.run({ signal: cancel.signal }, () => readResumedHeroesJournal(ctx));
        await expect(read).rejects.toThrow(fault === 'cancel' ? 'cancelled' : f.error);
        expect(f.clicks).toEqual([10, 27]);
        expect(f.listeners).toBe(0);
    });
}

for (const fault of ['idle', 'stalled', 'life', 'quest', 'points', 'modal', 'unrelated']) {
    test('combat journal does not retry after ' + fault, async () => {
        const { f, ctx } = resumedJournal();
        if (fault === 'idle') f.combat = false;
        if (fault === 'unrelated') f.error = 'connection failed';
        f.fail = () => {
            if (fault !== 'stalled') f.tick = 27;
            if (fault === 'life') f.life++;
            if (fault === 'quest') f.progress = 'complete';
            if (fault === 'points') f.points++;
            if (fault === 'modal') f.modal = 8134;
        };
        await expect(readResumedHeroesJournal(ctx)).rejects.toThrow(f.error);
        expect(f.clicks).toEqual([10]);
    });
}
