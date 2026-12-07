import { expect, test } from 'bun:test';
import type { WoodcuttingSwingAction } from '../../../../sdk/types.js';
import type { ActionResult } from './ActionExecutor.js';
import type { BotAction, BotWorldState } from './types.js';
import { dispatchWoodcuttingSwing } from './woodcutting-swing.js';

const swing: WoodcuttingSwingAction = {
    type: 'woodcuttingSwing', x: 2705, z: 3459, locId: 1309, sourceSlot: 1, targetSlot: 2,
    itemId: 1511, componentId: 8889, reason: 'test',
};

function standingYew() {
    return {
        inGame: true, tick: 77, modalOpen: false, player: { level: 0, isDead: false },
        nearbyLocs: [{ x: 2705, z: 3459, id: 1309, level: 0, optionsWithIndex: [{ text: 'Chop down', opIndex: 1 }] }],
        inventory: [{ id: 946, slot: 1 }, { id: 1511, slot: 2 }],
    } as BotWorldState;
}

test('Woodcutting dispatches the ordered swing and the cancel before any acknowledgement', async () => {
    const calls: BotAction[] = [];
    const pending = Promise.withResolvers<ActionResult>();
    const batch = dispatchWoodcuttingSwing(swing, standingYew(), action => {
        calls.push(action);
        return pending.promise;
    });
    expect(calls.map(action => action.type)).toEqual(['useItemOnItem', 'clickComponent', 'interactLoc', 'closeModal']);
    pending.resolve({ success: true, message: 'Dispatched' });
    expect(await batch).toMatchObject({ success: true, phase: 'dispatch', data: { dispatchTick: 77 } });
});

test('Woodcutting skips Fletching setup when the live tree or its supplies have changed', async () => {
    const state = standingYew();
    const dispatch = () => { throw new Error('Unexpected input'); };
    expect(await dispatchWoodcuttingSwing(swing, { ...state, nearbyLocs: [] }, dispatch))
        .toMatchObject({ success: false, reason: 'tree_unavailable' });
    expect(await dispatchWoodcuttingSwing(swing, { ...state, inventory: state.inventory.slice(0, 1) }, dispatch))
        .toMatchObject({ success: false, reason: 'item_not_found' });
});
