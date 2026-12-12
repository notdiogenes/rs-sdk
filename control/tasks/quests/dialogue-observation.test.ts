import { expect, test } from 'bun:test';
import { executionContext } from '../../../sdk/execution-context';
import type { BotWorldState } from '../../../sdk/types';
import { continueDialog, type QuestContext } from './shared';

function interrupted() {
    let tick = 40, lifeId = 1, age = 0, waits = 0, closed = false;
    const choices: string[] = [];
    const listeners = new Set<(state: BotWorldState) => void>();
    const getState = () => ({ tick, inGame: true, player: { lifeId, hp: 70, isDead: false } } as BotWorldState);
    const sdk = {
        getState, getStateAge: () => age,
        getDialog: () => ({
            isOpen: !closed, options: [{ text: tick === 40 ? 'Apply' : 'Finish' }],
        }),
        clickDialogByText: async (re: RegExp) => {
            choices.push(re.source);
            if (choices.length > 1) closed = true;
            return { success: true };
        },
        waitForTicks: async () => {
            if (waits++ === 0) throw new Error('waitForTicks(2) safety timeout - no state updates received');
        },
        onStateUpdate(fn: (frame: BotWorldState) => void) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
    };
    const start = async () => {
        const task = continueDialog({ sdk } as unknown as QuestContext, [/Apply/, /Finish/]);
        await Bun.sleep(0);
        expect(listeners.size).toBe(1);
        return { task };
    };
    return { start, choices, listeners,
        send(t: number, stateAge = 0, end = false, life = 1) {
            tick = t;
            age = stateAge;
            closed = end;
            lifeId = life;
            for (const observe of listeners) observe(getState());
        } };
}

test.each([true, false])('after a timeout re-read the live page without replaying Apply, closed=%s', async closed => {
    const probe = interrupted();
    const { task } = await probe.start();
    probe.send(40);
    probe.send(41);
    probe.send(42, 3000);
    expect(probe.choices).toEqual(['Apply']);
    expect(probe.listeners.size).toBe(1);
    probe.send(43, 0, closed);
    await task;
    expect(probe.choices).toEqual(closed ? ['Apply'] : ['Apply', 'Finish']);
    expect(probe.listeners.size).toBe(0);
});

test('release the dialogue observer if an account respawns', async () => {
    const probe = interrupted();
    const { task } = await probe.start();
    probe.send(42, 0, false, 2);
    await expect(task).rejects.toThrow('Player changed');
    expect(probe.choices).toEqual(['Apply']);
    expect(probe.listeners.size).toBe(0);
});

test('stopping the task cancels the pending dialogue observer', async () => {
    const probe = interrupted();
    const controller = new AbortController();
    const { task } = await executionContext.run({ signal: controller.signal }, probe.start);
    controller.abort(new Error('stop quest'));
    await expect(task).rejects.toThrow('stop quest');
    expect(probe.listeners.size).toBe(0);
});

test('a non-observation failure still propagates', async () => {
    const sdk = { getDialog: () => null, waitForTicks: async () => { throw new Error('unrelated failure'); } };
    await expect(continueDialog({ sdk } as unknown as QuestContext)).rejects.toThrow('unrelated failure');
});
