import { expect, test } from 'bun:test';
import type { ScriptContext } from '../sdk/runner';
import { adventure } from './tasks/adventure';

function fixture() {
    const stop = new Error('Checkpoint accepted');
    const state = {
        inGame: true, tick: 10, modalOpen: false, gameMessages: [],
        player: { hp: 20, maxHp: 20, isDead: false, worldX: 2615, worldZ: 3332, level: 0, combat: { inCombat: false } },
        bank: { isOpen: false }, interface: { isOpen: false }, dialog: { isOpen: false }, shop: { isOpen: false },
        nearbyNpcs: [{ name: 'Guard', index: 1, id: 2, distance: 1, optionsWithIndex: [{ text: 'Pickpocket', opIndex: 1 }] }],
    };
    let pending = false;
    let attempts = 0;
    let eats = 0;
    const inventory = [{ id: 2309, name: 'Bread', count: 1, slot: 0, optionsWithIndex: [{ text: 'Eat', opIndex: 1 }] }];
    const context = {
        sdk: {
            getState: () => state,
            getSkill: () => ({ baseLevel: 80, experience: 10 }),
            getInventory: () => inventory,
            countInventoryItems: () => 0,
            async waitForTicks(ticks: number) { state.tick += ticks; },
        },
        bot: {
            async pickpocketNpc() {
                if (++attempts > 1) throw new Error('The script sent a second attempt before yielding.');
                pending = true;
                return { success: false, reason: 'not_started', message: 'No pickpocket acknowledgement.' };
            },
            async eatFood() {
                eats++;
                inventory.pop();
                state.player.hp += 5;
                return { success: true, hpGained: 5, message: 'Ate bread.' };
            },
            async closeBank() {
                state.bank.isOpen = false;
                pending = true;
                return { success: true, message: 'Closed the bank.' };
            },
        },
    } as unknown as ScriptContext;
    const checkpoint = Object.assign(async () => {
        if (pending) throw stop;
    }, { isRequested: () => pending });

    return {
        state, stop, attempts: () => attempts, eats: () => eats,
        request: () => { pending = true; },
        run: () => adventure(context, checkpoint).pickpocket('guards'),
    };
}

test('offers a checkpoint after an unconfirmed attempt has had time to settle', async () => {
    const run = fixture();
    await expect(run.run()).rejects.toBe(run.stop);
    expect(run.attempts()).toBe(1);
    expect(run.state.tick).toBe(18);
});

test('recovers to safe checkpoint health before making another attempt', async () => {
    const run = fixture();
    run.state.player.hp = 9;
    run.request();
    await expect(run.run()).rejects.toBe(run.stop);
    expect(run.eats()).toBe(1);
    expect(run.state.player.hp).toBe(14);
    expect(run.attempts()).toBe(0);
});

test('offers the checkpoint immediately after closing the supply bank', async () => {
    const run = fixture();
    run.state.bank.isOpen = true;
    await expect(run.run()).rejects.toBe(run.stop);
    expect(run.state.bank.isOpen).toBe(false);
    expect(run.attempts()).toBe(0);
});
