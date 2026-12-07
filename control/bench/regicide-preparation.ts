import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { auditPrefix } from '../../sdk/audit-trace';
import { runScript } from '../../sdk/runner';
import { createSaveData } from '../../sdk/test/utils/save-generator';
import { questSkill } from '../tasks/quests/quest-combat';
import { ensureQuestCoins } from '../tasks/quests/quest-world-supplies';
import { journal, stageFromJournal } from '../tasks/quests/regicide';
import { items, prepareJourney } from '../tasks/quests/regicide-supplies';
import { journalText, readQuest, travel, waitForQuestJournal, type QuestContext } from '../tasks/quests/shared';
import { food, position, requireEffect, worn } from '../tasks/quests/underground-pass-route';
import { kit, meleeWeapon } from '../tasks/quests/underground-pass-supplies';

const [, , mode, account, profile = 'main', stageArg] = process.argv;
const prepStages = ['empty-bank', 'funding', 'supplies', 'packing', 'cave-entry'] as const;
const prepStage = prepStages.find(stage => stage === stageArg);
const bank = { x: 2615, z: 3332, level: 0 };
const cave = { x: 2494, z: 9716, plane: 0 };
const skills = { Attack: 99, Strength: 99, Defence: 99, Hitpoints: 99, Ranged: 65, Prayer: 90,
    Cooking: 70, Crafting: 35, Mining: 60, Agility: 95, Thieving: 99 };
const undergroundPass = 9927;
const logoutButton = 2458;
const packingFailureMessage = 'Need 4 free inventory slots for this quest step; the carried quest items fill the backpack';
const woolBudget = 9;

function audit(phase: string, evidence: object) {
    console.log(JSON.stringify({ phase, account, ...evidence }));
}

async function currentStage(ctx: QuestContext) {
    await waitForQuestJournal(ctx, undergroundPass, 'available', 12_000);
    requireEffect(readQuest(ctx, undergroundPass) === 'complete', 'Regicide preparation requires Underground Pass.');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    return readQuest(ctx, journal) === 'not-started' ? 0 : stageFromJournal(await journalText(ctx, journal, /^Regicide$/i));
}

async function checkEmptyBank(ctx: QuestContext, commissioned: boolean) {
    await ctx.sdk.waitForReady();
    const expected = commissioned ? 2 : 0;
    requireEffect(await currentStage(ctx) === expected, `Regicide journal stage ${expected} is required.`);
    requireEffect(questSkill(ctx, 'Agility') >= 56 && questSkill(ctx, 'Crafting') >= 10,
        'Regicide preparation requires 56 Agility and 10 Crafting.');
    const { bot, sdk } = ctx;
    const inventory = sdk.getInventory();
    const expectedItems = commissioned ? [{ id: items.summons, count: 1 }] : [];
    requireEffect(inventory.length === expectedItems.length &&
        expectedItems.every(({ id, count }, index) => inventory[index]?.id === id && inventory[index]?.count === count) &&
        sdk.getEquipment().length === 0,
        commissioned ? 'The commissioned fixture requires only the King’s message and no equipment.'
            : 'The preparation fixture requires an empty backpack and empty equipment slots.');
    const opened = await bot.openBank();
    requireEffect(opened.success, opened.message);
    try {
        await sdk.waitForTicks(2);
        requireEffect(sdk.isBankOpen() && !sdk.getBankItems().length, 'The live bank must be open and empty.');
        audit('empty-bank-verified', {
            tick: sdk.getState()?.tick, journalStage: expected, bank: [], inventory: expectedItems, equipment: [], coins: 0,
        });
    } finally {
        const closed = await bot.closeBank();
        requireEffect(closed.success, closed.message);
    }
}

async function checkCommissionedSurface(ctx: QuestContext) {
    await ctx.sdk.waitForReady();
    requireEffect(await currentStage(ctx) === 2 && position(ctx).worldZ < 4000,
        'This preparation step requires a commissioned account on the surface.');
}

async function runToCave() {
    const controller = fileURLToPath(new URL('../tasks/quests/regicide.ts', import.meta.url));
    const child = spawn(process.execPath, [controller], {
        env: { ...process.env, RS_ACTIVITY_AUDIT: '1' }, stdio: ['ignore', 'pipe', 'inherit'],
    });
    const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({ code, signal }));
    });
    const forwardInterrupt = () => { child.kill('SIGTERM'); };
    process.once('SIGINT', forwardInterrupt);
    process.once('SIGTERM', forwardInterrupt);
    let handoff = false;
    let packingFailure = false;
    try {
        const read = async () => {
            for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
                console.log(line);
                if (handoff || !line.startsWith(auditPrefix)) continue;
                const event = JSON.parse(line.slice(auditPrefix.length));
                if (event.kind === 'failure' && event.name === 'script-finish' &&
                    event.message === packingFailureMessage) {
                    packingFailure = true;
                }
                const landed = event.after?.player;
                if (event.name === 'upass-cave-entrance' && event.observed === true &&
                    landed?.x === cave.x && landed.z === cave.z && landed.plane === cave.plane) {
                    handoff = child.kill('SIGTERM');
                    audit('cave-entrance-observed', { tick: event.after.tick, position: cave });
                }
            }
        };
        const [, exit] = await Promise.all([read(), exited]);
        if (packingFailure && exit.code === 1) return false;
        requireEffect(handoff && (exit.code === 143 || exit.signal === 'SIGTERM'),
            `Controller exited before the verified preparation checkpoint (${exit.code ?? exit.signal}).`);
        return true;
    } finally {
        child.kill('SIGTERM');
        process.off('SIGINT', forwardInterrupt);
        process.off('SIGTERM', forwardInterrupt);
    }
}

function checkKit(ctx: QuestContext) {
    const { sdk } = ctx;
    const inventory = sdk.getInventory();
    const count = (id: number) => inventory.reduce((total, item) => total + (item.id === id ? item.count : 0), 0);
    const doses = inventory.reduce((total, item) =>
        total + Number(/^(?:super ?)?antipoison\(([1-4])\)$/i.exec(item.name)?.[1] ?? 0) * item.count, 0);
    const meals = inventory.filter(item => food.test(item.name)).length;
    requireEffect(count(items.wool) >= 4 && doses >= 3, 'The travel kit requires four balls of wool and three antipoison doses.');
    requireEffect(count(kit.bow) || worn(ctx, kit.bow), 'The shortbow is missing.');
    for (const [id, amount] of [[kit.arrows, 15], [kit.rope, 1], [kit.tinderbox, 1], [kit.spade, 1]] as const) {
        requireEffect(count(id) >= amount, `Need ${amount} of preparation item ${id}.`);
    }
    requireEffect(meleeWeapon(ctx) && meals >= 8, 'The pack requires a usable melee weapon and eight meals.');
    return { inventory, meals, doses };
}

function packingCoinStack(inventory: ReturnType<typeof checkKit>['inventory']) {
    const coinStack = inventory.find(item => item.id === kit.coins);
    requireEffect(inventory.length === 25 && coinStack && coinStack.count > 0,
        'Packing recovery requires the complete kit and a coin stack occupying the last needed slot.');
    return coinStack;
}

async function fundTravelKit(ctx: QuestContext) {
    await checkEmptyBank(ctx, true);
    await ensureQuestCoins(ctx, woolBudget, { bank: [bank.x, bank.z] },
        [[2614, 3318], [2567, 3384]], { revisitSources: true });
    const coins = ctx.sdk.countInventoryItems(/^coins$/i);
    requireEffect(coins >= woolBudget && await currentStage(ctx) === 2, 'Supply funding did not reach its target at journal stage 2.');
    audit('supply-funds-earned', { tick: ctx.sdk.getState()?.tick, journalStage: 2, coins, target: woolBudget });
}

async function acquireTravelKit(ctx: QuestContext) {
    await checkCommissionedSurface(ctx);
    const before = ctx.sdk.getInventory();
    requireEffect(before.some(item => item.id === kit.coins && item.count >= woolBudget) &&
        !before.some(item => item.id === items.wool || item.id === kit.spade),
    'The supply recovery fixture requires purchase funds and must be missing wool and the spade.');
    audit('supply-recovery-start', { tick: ctx.sdk.getState()?.tick, journalStage: 2,
        inventory: before.map(({ id, count }) => ({ id, count })) });
    let packingBlocked = false;
    try {
        await prepareJourney(ctx, true);
    } catch (error) {
        if (!(error instanceof Error) || error.message !== packingFailureMessage) throw error;
        packingBlocked = true;
    }
    const { inventory, meals, doses } = checkKit(ctx);
    if (packingBlocked) packingCoinStack(inventory);
    requireEffect(await currentStage(ctx) === 2, 'Supply acquisition must leave the Regicide journal at stage 2.');
    audit('travel-kit-acquired', {
        tick: ctx.sdk.getState()?.tick, journalStage: 2, packingBlocked, meals, doses, freeSlots: 28 - inventory.length,
        inventory: inventory.map(({ id, count }) => ({ id, count })),
    });
}

async function bankPackingCoins(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    await checkCommissionedSurface(ctx);
    const { inventory } = checkKit(ctx);
    const coinStack = packingCoinStack(inventory);
    await travel(ctx, bank.x, bank.z, 3);
    const opened = await bot.openBank();
    requireEffect(opened.success && sdk.isBankOpen(), opened.message);
    try {
        const bankCoins = () => sdk.getBankItems().find(item => item.id === kit.coins)?.count ?? 0;
        const before = bankCoins();
        const deposited = await bot.depositItem(coinStack, coinStack.count);
        requireEffect(deposited.success && await sdk.waitForCondition(() =>
            bankCoins() === before + coinStack.count && sdk.getInventory().length === 24, 6_000),
        'The bank did not receive the coin stack and free the fourth slot.');
        checkKit(ctx);
        audit('packing-coins-banked', { coins: coinStack.count, freeSlots: 4, tick: sdk.getState()?.tick });
    } finally {
        const closed = await bot.closeBank();
        requireEffect(closed.success, closed.message);
    }
}

async function verifyLoadoutAndLogout(ctx: QuestContext) {
    await ctx.sdk.waitForReady();
    requireEffect(await currentStage(ctx) === 2, 'The prepared account must have Regicide journal stage 2.');
    const { sdk } = ctx;
    const player = position(ctx);
    requireEffect(player.level === cave.plane && Math.max(Math.abs(player.worldX - cave.x), Math.abs(player.worldZ - cave.z)) <= 3,
        'The prepared account must be at the Underground Pass cave entrance.');
    const { inventory, meals, doses } = checkKit(ctx);
    requireEffect(inventory.length <= 24, 'The prepared account must have four free backpack slots.');
    audit(mode === 'verify' ? 'saved-preparation-verified' : 'preparation-ready', {
        tick: sdk.getState()?.tick, journalStage: 2, position: [player.worldX, player.worldZ, player.level],
        inventory: inventory.map(({ id, count }) => ({ id, count })),
        equipment: sdk.getEquipment().map(({ id, count, slot }) => ({ id, count, slot })),
        meals, doses, freeSlots: 28 - inventory.length,
    });
    const logout = await sdk.sendClickComponent(logoutButton);
    requireEffect(logout.success, logout.message);
}

const stageActions = {
    'empty-bank': (ctx: QuestContext) => checkEmptyBank(ctx, false),
    funding: fundTravelKit,
    supplies: acquireTravelKit,
    packing: bankPackingCoins,
} as const;

requireEffect(/^(seed|start|resume|verify|run-stage)$/.test(mode ?? '') && /^[a-z][a-z0-9]{2,11}$/.test(account ?? '') &&
    /^[a-z0-9][a-z0-9-]*$/.test(profile),
    'Usage: bun control/bench/regicide-preparation.ts seed|start|resume|verify|run-stage <local-account> [save-profile] [prep-stage]');
requireEffect(mode === 'seed' ? !stageArg || prepStage : mode === 'run-stage' ? prepStage : !stageArg,
    `Use one of these prep stages with seed or run-stage: ${prepStages.join(', ')}.`);

if (mode === 'seed') {
    const journalStage = !prepStage || prepStage === 'empty-bank' ? 0 : 2;
    const stocked = prepStage === 'supplies' || prepStage === 'packing' || prepStage === 'cave-entry';
    const supplyRecovery = prepStage === 'supplies';
    const inventory = [
        ...(journalStage === 2 ? [{ id: items.summons, count: 1 }] : []),
        ...(stocked ? [
            ...Array.from({ length: 4 }, () => ({ id: items.wool, count: 1 })),
            ...Array.from({ length: 3 }, () => ({ id: 179, count: 1 })),
            { id: kit.bow, count: 1 }, { id: kit.arrows, count: 15 },
            ...Array.from({ length: 3 }, () => ({ id: kit.rope, count: 1 })),
            { id: kit.tinderbox, count: 1 }, { id: kit.spade, count: 1 }, { id: 1315, count: 1 },
            ...Array.from({ length: 8 }, () => ({ id: 2309, count: 1 })),
        ].filter(item => !supplyRecovery || (item.id !== items.wool && item.id !== kit.spade)) : []),
    ];
    const coins = supplyRecovery ? woolBudget : prepStage === 'packing' ? 405 : 0;
    const directory = join('server/engine/data/players', profile);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, `${account}.sav`), createSaveData({
        position: bank, skills, inventory, equipment: [], bank: [], coins,
        varps: { 68: 16, 101: 4, 161: 10, 162: 510432, 165: 29, 328: journalStage },
    }), { flag: 'wx' });
    audit(journalStage === 0 ? 'seeded-empty-bank' : 'seeded-preparation-stage',
        { prepStage, profile, position: bank, skills, journalStage, inventory, coins });
} else {
    requireEffect(process.env.BOT_USERNAME?.toLowerCase() === account && process.env.PASSWORD,
        'The local bot.env must match the named account.');
    requireEffect(/^(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(process.env.SERVER ?? '') &&
        /^ws:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}\/?$/.test(process.env.GATEWAY_URL ?? ''),
    'The preparation bench requires a local engine and gateway.');
    if (mode === 'run-stage' && prepStage && prepStage !== 'cave-entry') {
        requireEffect((await runScript(stageActions[prepStage], { printState: false })).success,
            `The ${prepStage} preparation stage failed.`);
    } else if (mode === 'run-stage') {
        requireEffect((await runScript(async ctx => {
            await checkCommissionedSurface(ctx);
            const { inventory } = checkKit(ctx);
            requireEffect(inventory.length <= 24, 'The cave entry fixture requires four free backpack slots.');
        }, { printState: false })).success, 'Cave entry preflight failed.');
        requireEffect(await runToCave(), 'Cave entry stopped at the packing check.');
        requireEffect((await runScript(verifyLoadoutAndLogout, { printState: false })).success,
            'Cave entry loadout verification failed.');
    } else {
        if (mode !== 'verify') {
            const preflight = mode === 'start' ? (ctx: QuestContext) => checkEmptyBank(ctx, false) : checkCommissionedSurface;
            requireEffect((await runScript(preflight, { printState: false })).success, 'Preparation preflight failed.');
            if (!await runToCave()) {
                requireEffect((await runScript(bankPackingCoins, { printState: false })).success, 'Preparation packing recovery failed.');
                requireEffect(await runToCave(), 'Preparation still needs four free backpack slots after banking coins.');
            }
        }
        const result = await runScript(verifyLoadoutAndLogout, { printState: false });
        if (!result.success) process.exitCode = 1;
    }
}
