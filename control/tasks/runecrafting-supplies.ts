import { countItems } from '../../sdk/action-quantity';
import type { ScriptContext } from '../../sdk/runner';
import type { BankItem, BotWorldState } from '../../sdk/types';
import { resolveItemSupply } from './supply-sources';

const backpackSize = 28;

type BankedRunecraftSupply = {
    id: number;
    name: string;
    target: number;
    state(): BotWorldState;
    withdraw(item: BankItem, amount: number): Promise<unknown>;
    makeSpace?(): Promise<void>;
};

export function restockRunecraftSupply(ctx: ScriptContext, {
    id, name, target, state, withdraw, makeSpace,
}: BankedRunecraftSupply) {
    const stored = () => state().bank.items.find(item => item.id === id && item.count > 0);
    return resolveItemSupply(ctx, {
        name, itemId: id, target,
        count: () => countItems(state().inventory, id),
        sources: [{
            id: 'bank',
            unavailable: () => stored() ? undefined : `No banked ${name}`,
            acquire: async missing => {
                if (state().inventory.length >= backpackSize) await makeSpace?.();
                const row = stored();
                if (!row) return;
                const amount = Math.min(missing, row.count, backpackSize - state().inventory.length);
                if (amount > 0) await withdraw(row, amount);
            },
        }],
    });
}
