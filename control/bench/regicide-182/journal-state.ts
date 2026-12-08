import { candidateModule } from './candidate';
const { journalText } = await candidateModule<typeof import('../../../control/tasks/quests/shared')>('control/tasks/quests/shared.ts');
const { journal, stageFromJournal } = await candidateModule<typeof import('../../../control/tasks/quests/regicide')>('control/tasks/quests/regicide.ts');
const requireEffect: (observed: unknown, message: string) => asserts observed =
    (await candidateModule<typeof import('../../../control/tasks/quests/underground-pass-route')>('control/tasks/quests/underground-pass-route.ts')).requireEffect;
const { runScript } = await candidateModule<typeof import('../../../sdk/runner')>('sdk/runner.ts');
const startStage = Number(process.env.REGICIDE_JOURNAL_STAGE ?? '0');
const expected = startStage + 1;

const result = await runScript(async ctx => {
    const { sdk } = ctx;
    await sdk.waitForReady();
    const text = await journalText(ctx, journal, /^Regicide$/i);
    requireEffect(stageFromJournal(text) === expected, 'The observed journal is outside the checkpoint');
    const inventory = sdk.getInventory().map(({ id, count }) => ({ id, count }));
    if (startStage === 0) {
        requireEffect(inventory.filter(item => item.id === 3206).reduce((n, item) => n + item.count, 0) === 1,
            'The courier checkpoint must contain exactly one King’s message');
    }
    const state = sdk.getState();
    console.log(JSON.stringify({ phase: startStage === 0 ? 'summons-verified' : 'commission-verified',
        tick: state?.tick, journalStage: expected, journalText: text, inventory,
        position: state?.player && [state.player.worldX, state.player.worldZ, state.player.level],
        equipment: sdk.getEquipment().map(({ id, count, slot }) => ({ id, count, slot })),
        dialogOpen: state?.dialog?.isOpen, questPoints: state?.questPoints }));
    const logout = await sdk.sendClickComponent(2458);
    requireEffect(logout.success, logout.message);
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
