import { countItems } from '../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { finishContract } from '../dashboard-task-catalog';
import { reportBankStockTarget } from './bank-stock';
import type { QuestContext } from './quests/shared';

import { depositLoadoutSurplus, inventorySurplus, type RetainedQuantity } from './loadout';

export const backpackSpace = ({ sdk }: QuestContext) => 28 - sdk.getInventory().length;

export function hasArtisanSurplus({ sdk }: QuestContext, keep: RetainedQuantity) {
    return inventorySurplus(sdk.getInventory(), keep).length > 0;
}

export const depositArtisanSurplus = depositLoadoutSurplus;

export function artisanBankGoal({ sdk }: QuestContext, item: { id: number; name: string } | undefined, target: number | undefined) {
    if (target === undefined) return;
    const { min, max } = finishContract.conditions['bank-stock'].quantity;
    if (!item || !Number.isSafeInteger(target) || target < min || target > max) {
        throw new Error('Choose a banking method with a fixed output and a valid bank target.');
    }
    const { id, name } = item;
    let observed = 0;
    const met = () => observed >= target;
    const held = () => countItems(sdk.getInventory(), id);
    const banked = (state: BotWorldState | null) => {
        if (!state?.bank?.isOpen) throw new Error(`Open the bank before checking the ${name} total.`);
        return state.bank.items.find(entry => entry.id === id)?.count ?? 0;
    };
    return {
        met,
        remaining: () => Math.max(0, target - observed - held()),
        readyToBank: (reserved = 0) => held() - reserved >= target - observed,
        async check(deposit: () => Promise<void>) {
            observed = banked(sdk.getState());
            if (met()) return true;
            const before = held();
            await deposit();
            const expected = observed + before - held();
            observed = banked(sdk.getState());
            if (observed < expected) {
                const confirmed = await sdk.waitForCondition(state => state.bank.isOpen && banked(state) >= expected, 5_000)
                    .catch(error => {
                        throwIfExecutionAborted();
                        throw new Error(`Could not verify ${expected} ${name} in the bank after depositing.`, { cause: error });
                    });
                observed = banked(confirmed);
            }
            return met();
        },
        report() {
            if (!met()) return;
            throwIfExecutionAborted();
            if (sdk.isBankOpen()) throw new Error(`${name} bank total reached, but the bank did not close.`);
            reportBankStockTarget(observed, target, { items: [id] });
        },
    };
}

// The artisan recipes and tools withdrawn here are unstackable.
export async function withdrawArtisanStock(ctx: QuestContext, id: number, limit: number) {
    const { sdk, bot } = ctx;
    const count = () => countItems(sdk.getInventory(), id);
    const target = count() + limit;
    while (count() < target && backpackSpace(ctx) > 0) {
        throwIfExecutionAborted();
        const stock = sdk.getBankItems().find(item => item.id === id && item.count > 0);
        if (!stock) return;
        const before = count();
        const amount = Math.min(target - before, backpackSpace(ctx), stock.count);
        const result = await bot.withdrawItem(stock, amount, { asNote: false });
        if (count() <= before) throw new Error(result.message);
    }
}

/** Return the close dispatch tick for callers that open a new dialog immediately afterwards. */
export async function withArtisanBank(ctx: QuestContext, phase: string, open: () => Promise<void>,
    transfer: () => Promise<void>) {
    const { sdk, bot } = ctx;
    let closeTick: number | undefined;
    try {
        if (!sdk.isBankOpen()) await open();
        if (!sdk.isBankOpen()) throw new Error('Bank interface did not open.');
        await transfer();
    } catch (error) {
        throwIfExecutionAborted();
        throw new Error(`${phase}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    } finally {
        if (sdk.isBankOpen()) {
            closeTick = sdk.getState()?.tick;
            await bot.closeBank();
        }
    }
    return closeTick;
}
