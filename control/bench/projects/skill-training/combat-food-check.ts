import { runScript } from '../../../../sdk/runner';
import { provisionCombatFood } from '../../../tasks/combat-food';
import { itemCount } from '../../../../sdk/item-requirements';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) throw new Error('Use disposable LocalGame only');
const result = await runScript(async ctx => {
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    const initial = sdk.getState()!;
    const retained = initial.inventory.map(row => ({ id: row.id, count: row.count }));
    const worn = initial.equipment.map(row => ({ id: row.id, count: row.count }));
    const target = Number(process.argv[2] ?? 4);
    if (!(await bot.openBank()).success) throw new Error('Open the starting bank');
    await provisionCombatFood(ctx, { missing: 4, reserve: target, acceptable: item => item.id === 385 });
    const after = sdk.getState()!;
    if (!after.bank.isOpen || itemCount(after.bank.items, 385) !== target ||
        retained.some(item => itemCount(after.inventory, item.id) < item.count) ||
        worn.some(item => itemCount(after.equipment, item.id) < item.count) ||
        after.player?.lifeId !== initial.player?.lifeId) throw new Error('Unverified bank reserve or retained loadout');
    const result = await bot.withdrawItem(after.bank.items.find(i => i.id === 385)!, 4, { asNote: false });
    if (!result.success || itemCount(sdk.getInventory(), 385) !== 4) throw new Error('Unverified combat trip withdrawal');
    await sdk.waitForCondition(state => state.bank.isOpen && itemCount(state.bank.items, 385) === target - 4, 5_000);
    const returned = sdk.getState()!.player!;
    if (Math.max(Math.abs(returned.worldX - initial.player!.worldX), Math.abs(returned.worldZ - initial.player!.worldZ)) > 2 ||
        returned.level !== initial.player!.level) throw new Error('Did not return to original combat bank');
    await bot.closeBank();
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
