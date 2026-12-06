import { countItems } from '../sdk/action-quantity';
import type { ScriptContext } from '../sdk/runner';
import type { GroundItem } from '../sdk/types';

export async function scanCombatProjectiles({ sdk }: ScriptContext, ids: ReadonlySet<number>, radius: number) {
    return (await sdk.scanGroundItems(radius))
        .filter(pile => ids.has(pile.id) && pile.reachable !== false && pile.distance <= radius);
}

export async function pickUpCombatProjectile({ sdk, bot }: ScriptContext, pile: GroundItem) {
    const before = countItems(sdk.getInventory(), pile.id);
    const action = await bot.pickupItem(pile);
    const recovered = Math.max(0, countItems(sdk.getInventory(), pile.id) - before);
    return { action, recovered };
}
