import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { auditPrefix } from '../../sdk/audit-trace';
import { runScript } from '../../sdk/runner';
import { createSaveData } from '../../sdk/test/utils/save-generator';
import { journal, stageFromJournal } from '../tasks/quests/regicide';
import { items } from '../tasks/quests/regicide-supplies';
import { journalText, readQuest, travel, waitForQuestJournal, type QuestContext } from '../tasks/quests/shared';
import { food, position, requireEffect, worn } from '../tasks/quests/underground-pass-route';
import { kit, meleeWeapon } from '../tasks/quests/underground-pass-supplies';

const [, , mode, account, profile = 'main'] = process.argv;
const bank = { x: 2615, z: 3332, level: 0 };
const cave = { x: 2494, z: 9716, plane: 0 };
const skills = { Attack: 99, Strength: 99, Defence: 99, Hitpoints: 99, Ranged: 65, Prayer: 90,
    Cooking: 70, Crafting: 35, Mining: 60, Agility: 95, Thieving: 99 };
const undergroundPass = 9927;
const logoutButton = 2458;

function audit(phase: string, evidence: object) {
    console.log(JSON.stringify({ phase, account, ...evidence }));
}

async function currentStage(ctx: QuestContext) {
    await waitForQuestJournal(ctx, undergroundPass, 'available', 12_000);
    requireEffect(readQuest(ctx, undergroundPass) === 'complete', 'Regicide preparation requires Underground Pass.');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    return readQuest(ctx, journal) === 'not-started' ? 0 : stageFromJournal(await journalText(ctx, journal, /^Regicide$/i));
}

async function checkStart(ctx: QuestContext) {
    await ctx.sdk.waitForReady();
    requireEffect(await currentStage(ctx) === (mode === 'start' ? 0 : 2),
        mode === 'start' ? 'Start requires an untouched Regicide journal.' : 'Resume requires journal stage 2.');
    if (mode === 'resume') {
        requireEffect(position(ctx).worldZ < 4000, 'Resume requires an account on the surface before the cave entrance.');
        return;
    }
    const { bot, sdk } = ctx;
    requireEffect(sdk.getInventory().length === 0 && sdk.getEquipment().length === 0,
        'The preparation fixture requires an empty backpack and empty equipment slots.');
    const opened = await bot.openBank();
    requireEffect(opened.success, opened.message);
    try {
        await sdk.waitForTicks(2);
        requireEffect(sdk.isBankOpen() && !sdk.getBankItems().length, 'The live bank must be open and empty.');
        audit('empty-bank-verified', { tick: sdk.getState()?.tick, bank: [], inventory: [], equipment: [], coins: 0 });
    } finally {
        const closed = await bot.closeBank();
        requireEffect(closed.success, closed.message);
    }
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
                    event.message === 'Need 4 free inventory slots for this quest step; the carried quest items fill the backpack') {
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

async function bankPackingCoins(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    requireEffect(await currentStage(ctx) === 2 && position(ctx).worldZ < 4000,
        'The packing recovery requires the commissioned account on the surface.');
    const { inventory } = checkKit(ctx);
    const coinStack = inventory.find(item => item.id === kit.coins);
    requireEffect(inventory.length === 25 && coinStack && coinStack.count > 0,
        'Packing recovery requires the complete kit and a coin stack occupying the last needed slot.');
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

requireEffect(/^(seed|start|resume|verify)$/.test(mode ?? '') && /^[a-z][a-z0-9]{2,11}$/.test(account ?? '') &&
    /^[a-z0-9][a-z0-9-]*$/.test(profile),
    'Usage: bun control/bench/regicide-preparation.ts seed|start|resume|verify <local-account> [save-profile]');
if (mode === 'seed') {
    const directory = join('server/engine/data/players', profile);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, `${account}.sav`), createSaveData({
        position: bank, skills, inventory: [], equipment: [], bank: [], coins: 0,
        varps: { 68: 16, 101: 4, 161: 10, 162: 510432, 165: 29, 328: 0 },
    }), { flag: 'wx' });
    audit('seeded-empty-bank', { profile, position: bank, skills, journalStage: 0, coins: 0 });
} else {
    requireEffect(process.env.BOT_USERNAME?.toLowerCase() === account && process.env.PASSWORD,
        'The local bot.env must match the named account.');
    requireEffect(/^(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(process.env.SERVER ?? '') &&
        /^ws:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}\/?$/.test(process.env.GATEWAY_URL ?? ''),
    'The preparation bench requires a local engine and gateway.');
    if (mode !== 'verify') {
        requireEffect((await runScript(checkStart, { printState: false })).success, 'Preparation preflight failed.');
        if (!await runToCave()) {
            requireEffect((await runScript(bankPackingCoins, { printState: false })).success, 'Preparation packing recovery failed.');
            requireEffect(await runToCave(), 'Preparation still needs four free backpack slots after banking coins.');
        }
    }
    const result = await runScript(verifyLoadoutAndLogout, { printState: false });
    if (!result.success) process.exitCode = 1;
}
