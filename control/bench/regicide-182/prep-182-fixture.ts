import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { candidateModule } from './candidate';
const { runScript } = await candidateModule<typeof import('../../../sdk/runner')>('sdk/runner.ts');
const { createSaveData } = await candidateModule<typeof import('../../../sdk/test/utils/save-generator')>('sdk/test/utils/save-generator.ts');
const { prepareJourney } = await candidateModule<typeof import('../../../control/tasks/quests/regicide-supplies')>('control/tasks/quests/regicide-supplies.ts');
const { closeRegicideBowMenu } = await candidateModule<typeof import('../../../control/tasks/quests/regicide')>('control/tasks/quests/regicide.ts');

const [mode, path, config] = process.argv.slice(2);
if (mode === 'seed') {
    mkdirSync(dirname(path!), { recursive: true });
    writeFileSync(path!, createSaveData(JSON.parse(config!)), { flag: 'wx' });
} else {
    const result = await runScript(async ({ sdk, bot }) => {
        await sdk.waitForReady();
        const snapshot = () => {
            const state = sdk.getState();
            return { tick: state?.tick, player: state?.player, inventory: sdk.getInventory(),
                equipment: sdk.getEquipment(), dialog: state?.dialog, modal: state?.interface?.isOpen };
        };
        if (mode === 'leave-menu') {
            const knife = sdk.getInventory().find(item => item.id === 946);
            const logs = sdk.getInventory().find(item => item.id === 1515);
            if (!knife || !logs) throw new Error('Missing fletching inputs');
            const action = await sdk.sendUseItemOnItem(knife.slot, logs.slot);
            if (!action.success || !await sdk.waitForCondition(
                state => state.dialog.isOpen && state.dialog.options.some(option => option.text.trim() === 'Make X'), 8000,
            )) throw new Error('Fault did not open a fletching menu');
            console.log(JSON.stringify({ phase: 'menu-open', ...snapshot() }));
            await sdk.waitForTicks(1000);
        } else if (mode === 'leave-king-dialogue') {
            const king = sdk.getNearbyNpcs().find(npc => npc.id === 364 && npc.reachable !== false);
            if (!king) throw new Error('The live King Lathas is missing');
            const action = await sdk.sendInteractNpc(king.index);
            if (!action.success || !await sdk.waitForCondition(state => state.dialog.isOpen, 8_000)) {
                throw new Error('The previous task could not open the commission dialogue');
            }
            console.log(JSON.stringify({ phase: 'king-dialogue-open', npcId: king.id, ...snapshot() }));
            await sdk.waitForTicks(1000);
        } else if (mode === 'route-probe') {
            const locs = await sdk.scanNearbyLocs(12);
            console.log(JSON.stringify({ phase: 'bank-scan', player: sdk.getState()?.player,
                locs: locs.filter(loc => /door|gate|booth/i.test(loc.name)) }));
        } else if (mode === 'production-pack') {
            console.log(JSON.stringify({ phase: 'packing-start', ...snapshot() }));
            await closeRegicideBowMenu({ sdk, bot });
            await prepareJourney({ sdk, bot }, true);
            console.log(JSON.stringify({ phase: 'packing-ready', ...snapshot() }));
            const bankOpened = await bot.openBank();
            if (!bankOpened.success || !sdk.isBankOpen()) throw new Error('Could not verify bank contents');
            await sdk.waitForTicks(2);
            console.log(JSON.stringify({ phase: 'packing-bank', items: sdk.getBankItems() }));
            const bankClosed = await bot.closeBank();
            if (!bankClosed.success) throw new Error(bankClosed.message);
        } else {
            console.log(JSON.stringify({ phase: 'state', ...snapshot() }));
        }
    }, { printState: false });
    process.exitCode = result.success ? 0 : 1;
}
