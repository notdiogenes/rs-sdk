import { resolveSkillDialogProduct } from '../../sdk/action-quantity';
import type { BotSDK } from '../../sdk';
import type { ActionResult, NearbyLoc } from '../../sdk/types';
import { fletchingProducts, fletchingRecipes } from '../fletching-selection';
import { woodcuttingTrees, type WoodcuttingTree } from '../woodcutting-routes';

const knifeId = 946;
export const tickChopInterval = 3;
export type TickChopRecipe = { logId: number; product: string };

export function findTickChopLog(sdk: BotSDK) {
    const inventory = sdk.getInventory();
    const level = sdk.getSkill('Fletching')?.level ?? 1;
    for (const tree of Object.keys(woodcuttingTrees) as WoodcuttingTree[]) {
        const product = tree === 'normal' ? 'shafts' : 'shortbow';
        const logId = woodcuttingTrees[tree].log;
        if (level >= fletchingRecipes[tree][product]!.level && inventory.some(item => item.id === logId)) {
            return { logId, product: fletchingProducts[product].option };
        }
    }
}

const accepted = (result: ActionResult) => {
    if (!result.success) throw new Error(result.message ?? result.reason ?? 'Chopping action failed.');
};

export function woodcuttingTickChop(sdk: BotSDK, recipe?: TickChopRecipe) {
    const components = new Map<string, number>();
    let clientSwingSupported = true;
    const inventory = () => sdk.getInventory();
    const knife = () => inventory().find(item => item.id === knifeId);
    const log = (id: number) => inventory().find(item => item.id === id);
    const ready = () => !!knife() && !!(recipe ? log(recipe.logId) : findTickChopLog(sdk));

    async function prepare() {
        const tool = knife();
        const choice = recipe ?? findTickChopLog(sdk);
        const material = choice && log(choice.logId);
        if (!tool || !choice || !material) return;
        const key = `${choice.logId}:${choice.product}`;
        const cached = components.get(key);
        if (cached !== undefined) return { logId: choice.logId, component: cached };
        const option = () => resolveSkillDialogProduct(sdk.getDialog()?.options ?? [], choice.product);
        try {
            accepted(await sdk.sendUseItemOnItem(tool.slot, material.slot));
            await sdk.waitForCondition(() => option()?.componentId !== undefined, 3500, { expectedTimeout: true });
            const component = option()?.componentId;
            if (component === undefined) return;
            components.set(key, component);
            return { logId: choice.logId, component };
        } finally {
            if (sdk.getDialog()) {
                // The first tree input can be rejected on the recipe dialog's close tick.
                // Cached swings never open this discovery dialog.
                const tick = sdk.getState()?.tick;
                accepted(await sdk.sendCloseModal());
                if (sdk.getState()?.tick === tick) await sdk.waitForTicks(1);
            }
        }
    }

    async function swing(target: Pick<NearbyLoc, 'x' | 'z' | 'id'>, prepared: { logId: number; component: number }) {
        const tool = knife();
        const material = log(prepared.logId);
        if (!tool || !material) return false;
        const tick = sdk.getState()?.tick ?? 0;
        if (clientSwingSupported) {
            const result = await sdk.sendWoodcuttingSwing({
                x: target.x, z: target.z, locId: target.id, sourceSlot: tool.slot, targetSlot: material.slot,
                itemId: material.id, componentId: prepared.component,
            });
            if (result.success) return { dispatchTick: Number.isSafeInteger(result.data?.dispatchTick) ? result.data.dispatchTick : tick };
            if (result.reason === 'tree_unavailable') return 'tree_unavailable' as const;
            if (result.reason === 'item_not_found' || result.reason === 'inventory_full') return false;
            if (result.reason !== 'unsupported_action' && result.message !== 'Unknown action type: woodcuttingSwing') accepted(result);
            clientSwingSupported = false;
        }

        // Older clients still accept the individual inputs.
        const actions = await Promise.all([
            sdk.sendUseItemOnItem(tool.slot, material.slot),
            sdk.sendClickComponent(prepared.component),
            sdk.sendInteractLoc(target.x, target.z, target.id, 1),
            sdk.sendCloseModal(),
        ]);
        actions.forEach(accepted);
        return { dispatchTick: tick };
    }

    return { ready, prepare, swing };
}
