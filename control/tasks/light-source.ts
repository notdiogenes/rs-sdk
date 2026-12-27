import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { type QuestContext } from './quests/shared';
import { toolkitSupplies } from './quests/toolkit-quest';
import { resolveItemSupply } from './supply-sources';

export const rawLights = [{ id: 36, lit: 33 }, { id: 596, lit: 594 }, { id: 38, lit: 32 }];
export const litLightIds = rawLights.map(item => item.lit);

export async function ensureLightSource(ctx: QuestContext, keep: RegExp) {
    const { sdk } = ctx;
    const item = (id: number) => sdk.getInventory().find(row => row.id === id && row.count > 0);
    const lit = () => Number(litLightIds.some(id => item(id)));
    const available = () => rawLights.find(light => item(light.id));
    const result = await resolveItemSupply(ctx, {
        name: 'Lit light source', count: lit, target: 1, sources: [{
            id: 'light-candle-or-torch',
            async acquire() {
                const supplies = [];
                if (!available()) supplies.push({ id: 36, name: 'Candle', count: 1 });
                if (!item(590)) supplies.push({ id: 590, name: 'Tinderbox', count: 1 });
                if (supplies.length) await toolkitSupplies(ctx, supplies, { bank: 'nearest', keep });
                throwIfExecutionAborted();
                const light = available(), tinderbox = item(590);
                const unlit = light && item(light.id);
                if (!light || !unlit || !tinderbox) throw new Error('Missing light source or tinderbox after supply resolution.');
                const action = await sdk.sendUseItemOnItem(tinderbox.slot, unlit.slot);
                if (!action.success) throw new Error(action.message);
                await sdk.waitForCondition(() => !!item(light.lit), 5_000);
                auditEvent('check', 'light-source-lit', { itemId: light.lit, action });
            },
        }],
    });
    if (result.shortage) throw new Error('No lit candle or torch after lighting.');
}
