import type { WoodcuttingSwingAction } from '../../../../sdk/types.js';
import type { ActionResult, ActionResultOrPromise } from './ActionExecutor.js';
import type { BotAction, BotWorldState } from './types.js';

const knifeId = 946;

export async function dispatchWoodcuttingSwing(action: WoodcuttingSwingAction, state: BotWorldState | null,
    execute: (primitive: BotAction) => ActionResultOrPromise): Promise<ActionResult> {
    const reject = (reason: string, message: string): ActionResult => ({ success: false, phase: 'validation', reason, message });
    const player = state?.player;
    if (!state?.inGame || !player || player.isDead) return reject('not_in_game', 'No active Woodcutting player.');
    if (state.modalOpen) return reject('modal_open', 'Close the interface before chopping.');
    if (state.inventory.length >= 28) return reject('inventory_full', 'Make room for another log before chopping.');

    const { x, z, locId, sourceSlot, targetSlot, itemId, componentId, reason } = action;
    const tree = state.nearbyLocs.find(loc => loc.x === x && loc.z === z && loc.id === locId &&
        loc.level === player.level && loc.reachable !== false);
    if (!tree?.optionsWithIndex?.some(option => option.opIndex === 1 && /^chop down$/i.test(option.text))) {
        return reject('tree_unavailable', 'The selected tree is no longer available to chop.');
    }
    if (!state.inventory.some(item => item.slot === sourceSlot && item.id === knifeId) ||
        !state.inventory.some(item => item.slot === targetSlot && item.id === itemId)) {
        return reject('item_not_found', 'The knife or setup log moved before the swing.');
    }
    if (!Number.isInteger(componentId) || componentId < 0 || componentId > 0xffff) {
        return reject('invalid_target', 'The Fletching recipe has no valid button.');
    }

    // Start the existing inputs in order without waiting for individual acknowledgements.
    const results = await Promise.all([
        execute({ type: 'useItemOnItem', sourceSlot, targetSlot, reason }),
        execute({ type: 'clickComponent', componentId, reason }),
        execute({ type: 'interactLoc', x, z, locId, optionIndex: 1, reason }),
        execute({ type: 'closeModal', reason }),
    ]);
    return results.find(result => !result.success) ?? {
        success: true, phase: 'dispatch', message: 'Dispatched Woodcutting swing', data: { dispatchTick: state.tick },
    };
}
