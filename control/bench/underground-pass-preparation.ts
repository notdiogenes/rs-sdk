import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runScript } from '../../sdk/runner';
import { createSaveData } from '../../sdk/test/utils/save-generator';
import { bankLocations } from '../bank-locations';
import { questSkill } from '../tasks/quests/quest-combat';
import { readQuest, travel, waitForQuestJournal, type QuestContext } from '../tasks/quests/shared';
import { at, food, position, requireEffect, worn } from '../tasks/quests/underground-pass-route';
import { kit, meleeWeapon, prepareUndergroundPass } from '../tasks/quests/underground-pass-supplies';

const [, , mode, account, profile = 'main'] = process.argv;
const bank = bankLocations.ardougne;
const bankStart = { x: 2616, z: 3334, level: 0 };
const start = { x: 2584, z: 3294, level: 0 };
const skills = { Attack: 85, Strength: 85, Defence: 85, Hitpoints: 90, Agility: 85, Ranged: 70, Thieving: 70, Prayer: 65 };
const minimum = { Attack: 40, Strength: 40, Defence: 40, Hitpoints: 40, Ranged: 25, Thieving: 50 };
const undergroundPass = 9927;
const biohazard = 7352;
const logoutButton = 2458;

function audit(phase: string, evidence: object) {
    console.log(JSON.stringify({ phase, account, ...evidence }));
}

function quantity({ sdk }: QuestContext, id: number) {
    return sdk.getInventory().reduce((amount, item) => amount + (item.id === id ? item.count : 0), 0);
}

async function verifyJournal(ctx: QuestContext) {
    await waitForQuestJournal(ctx, biohazard, 'available', 12_000);
    requireEffect(readQuest(ctx, biohazard) === 'complete', 'Underground Pass preparation requires Biohazard.');
    await waitForQuestJournal(ctx, undergroundPass, 'available', 12_000);
    requireEffect(readQuest(ctx, undergroundPass) === 'not-started', 'The Underground Pass journal must be untouched.');
    for (const [skill, level] of Object.entries(minimum)) {
        requireEffect(questSkill(ctx, skill) >= level, `Underground Pass preparation requires ${level} ${skill}.`);
    }
}

async function verifyEmptyBank(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    requireEffect(!sdk.getInventory().length && !sdk.getEquipment().length && quantity(ctx, kit.coins) === 0,
        'The preparation fixture must have an empty backpack, empty equipment slots, and zero coins.');
    await travel(ctx, bank.x, bank.z, 3);
    const opened = await bot.openBank();
    requireEffect(opened.success && sdk.getState()?.bank.isOpen, opened.message);
    try {
        await sdk.waitForTicks(2);
        requireEffect(sdk.getState()?.bank.isOpen && !sdk.getBankItems().length, 'The live bank must be open and empty.');
        audit('upass-prep-empty-bank-verified', { bankItems: 0, inventory: [], equipment: [], coins: 0,
            tick: sdk.getState()?.tick, skills: sdk.getState()?.skills, journal: readQuest(ctx, undergroundPass),
            biohazard: readQuest(ctx, biohazard) });
    } finally {
        requireEffect((await bot.closeBank()).success, 'Could not close the preparation bank.');
    }
}

function verifyLoadout(ctx: QuestContext) {
    const { sdk } = ctx;
    requireEffect(readQuest(ctx, undergroundPass) === 'not-started', 'The preparation leg advanced the quest journal.');
    requireEffect(at(ctx, [start.x, start.z], start.level), 'The account is outside the stocked quest start tile.');
    requireEffect(quantity(ctx, kit.bow) > 0 || worn(ctx, kit.bow), 'The shortbow is missing.');
    for (const [id, amount] of [[kit.arrows, 15], [kit.rope, 3], [kit.tinderbox, 1], [kit.spade, 1], [kit.bucket, 1]] as const) {
        requireEffect(quantity(ctx, id) >= amount, `Need ${amount} of preparation item ${id}.`);
    }
    requireEffect(meleeWeapon(ctx), 'The melee weapon is missing.');
    const meals = sdk.getInventory().filter(item => food.test(item.name)).length;
    requireEffect(meals >= 14 && position(ctx).hp >= 30, 'The account needs 14 meals and at least 30 HP.');
    requireEffect(!sdk.getState()?.modalOpen && !sdk.getDialog()?.isOpen && !position(ctx).combat.inCombat,
        'Close the interface or leave combat before handing off to the quest.');
    audit(mode === 'verify' ? 'upass-prep-saved-loadout-verified' : 'upass-prep-ready', {
        tick: sdk.getState()?.tick, position: start, journal: readQuest(ctx, undergroundPass), hp: position(ctx).hp,
        meals, coins: quantity(ctx, kit.coins), inventory: sdk.getInventory().map(({ id, count }) => ({ id, count })),
        equipment: sdk.getEquipment().map(({ id, slot }) => ({ id, slot })),
    });
}

requireEffect(/^(seed|start|resume|verify)$/.test(mode ?? '') && /^[a-z][a-z0-9]{2,11}$/.test(account ?? '') &&
    /^[a-z0-9][a-z0-9-]*$/.test(profile),
    'Usage: bun control/bench/underground-pass-preparation.ts seed|start|resume|verify <local-account> [save-profile]');
if (mode === 'seed') {
    const players = join('server/engine/data/players', profile);
    mkdirSync(players, { recursive: true });
    writeFileSync(join(players, account + '.sav'), createSaveData({
        position: bankStart, skills,
        bank: [], coins: 0, varps: { 68: 16, 101: 4, 165: 29 }, inventory: [], equipment: [],
    }), { flag: 'wx' });
    audit('upass-prep-seeded', { profile, bankItems: 0, coins: 0, inventory: [], equipment: [],
        skills, prerequisites: ['Plague City', 'Biohazard'] });
} else {
    requireEffect(process.env.BOT_USERNAME?.toLowerCase() === account && process.env.PASSWORD,
        'The local bot.env must match the named account.');
    requireEffect(/^(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(process.env.SERVER ?? '') &&
        /^ws:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}\/?$/.test(process.env.GATEWAY_URL ?? ''),
        'The preparation bench requires a local engine and gateway.');
    const result = await runScript(async ctx => {
        await ctx.sdk.waitForReady();
        await verifyJournal(ctx);
        const life = position(ctx).lifeId;
        if (mode === 'start') await verifyEmptyBank(ctx);
        if (mode !== 'verify') {
            await prepareUndergroundPass(ctx);
            await travel(ctx, start.x, start.z, 0);
        }
        requireEffect(position(ctx).lifeId === life, 'The account died during Underground Pass preparation.');
        verifyLoadout(ctx);
        const loggedOut = await ctx.sdk.sendClickComponent(logoutButton);
        requireEffect(loggedOut.success, loggedOut.message);
    }, { printState: false, timeout: 2_700_000 });
    if (!result.success) process.exitCode = 1;
}
