import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSaveData } from '../../sdk/test/utils/save-generator.ts';
import { prepareBiohazardSupplies } from '../tasks/quests/biohazard-supplies';
import { runScript } from '../../sdk/runner.ts';
import { journalText, readQuest, talk, travel, walk, waitForQuestJournal } from '../tasks/quests/shared.ts';

// Run from the repository root. For start and verify, load the account's
// local bot.env with Bun and attach a Lite client first.
const [, , mode, account] = process.argv;
const position = { x: 3185, z: 3436, level: 0 };
const skills = { Attack: 25, Strength: 25, Defence: 25, Hitpoints: 28 };
const supplies = [{ id: 426, count: 1 }, { id: 428, count: 1 }, { id: 1891, count: 8 }];
const sword = { id: 1279, count: 1, slot: 3 };
const plagueCityJournal = 7372;
const biohazardJournal = 7352;
const elenaJournal = 165;
const plagueCityComplete = 29;
const logoutButton = 2458;
const coinsId = 995;

function audit(phase: string, data: object = {}) {
    console.log(JSON.stringify({ phase, account, ...data }));
}

function requireState(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

requireState(/^(seed|start|verify)$/.test(mode ?? '') && /^[a-z][a-z0-9]{2,11}$/.test(account ?? ''),
    'Usage: bun control/bench/biohazard-preparation.ts seed|start|verify <local-account>');
if (mode === 'seed') {
    const players = 'server/engine/data/players/main';
    mkdirSync(players, { recursive: true });
    const file = join(players, account + '.sav');
    const data = createSaveData({
        position,
        skills,
        bank: [],
        coins: 0,
        varps: { [elenaJournal]: plagueCityComplete },
        inventory: [],
        equipment: [],
    });
    writeFileSync(file, data, { flag: 'wx' });
    audit('seeded', { bankItems: 0, coins: 0, inventory: [], equipment: [], position, skills, completedPrerequisite: 'Plague City' });
} else {
    requireState(process.env.BOT_USERNAME?.toLowerCase() === account && process.env.PASSWORD,
        'The local bot.env must match the named account.');
    requireState(/^(?:localhost|127\.0\.0\.1):8888$/.test(process.env.SERVER ?? '') &&
        /^ws:\/\/(?:localhost|127\.0\.0\.1):7780\/?$/.test(process.env.GATEWAY_URL ?? ''),
        'This preparation script requires the local engine and local gateway.');

    const result = await runScript(async ({ bot, sdk }) => {
        const ctx = { bot, sdk };
        await waitForQuestJournal(ctx, plagueCityJournal, 'available', 12_000);
        await waitForQuestJournal(ctx, biohazardJournal, 'available', 12_000);
        requireState(readQuest(ctx, plagueCityJournal) === 'complete', 'Plague City is not complete.');

        const count = (id: number) => sdk.getInventory().filter(item => item.id === id)
            .reduce((sum, item) => sum + item.count, 0);
        const thieving = () => sdk.getSkill('Thieving')?.baseLevel ?? 0;
        const life = sdk.getState()?.player?.lifeId;

        function player() {
            const current = sdk.getState()?.player;
            requireState(current && !current.isDead && current.lifeId === life, 'The active account died or its state was lost.');
            return current;
        }

        function checkKit() {
            for (const supply of supplies) {
                requireState(count(supply.id) === supply.count,
                    `Expected ${supply.count} of item ${supply.id}, found ${count(supply.id)}.`);
            }
            requireState(sdk.getEquipment().some(item => item.id === sword.id && item.slot === sword.slot),
                'The iron sword is missing from the weapon slot.');
            for (const [skill, minimum] of Object.entries(skills)) {
                requireState((sdk.getSkill(skill)?.baseLevel ?? 0) >= minimum, `Expected at least ${skill} level ${minimum}.`);
            }
        }

        async function verifyBaseline() {
            await sdk.waitForTicks(2);
            requireState(readQuest(ctx, biohazardJournal) === 'not-started', 'Biohazard must be untouched at first login.');
            requireState(!sdk.getInventory().length && !sdk.getEquipment().length,
                'The starting backpack and equipment slots must be empty.');
            await bot.closeInterface();
            await walk(ctx, position.x, position.z, 0);
            for (let attempt = 1; !sdk.getState()?.bank.isOpen; attempt++) {
                const opened = await bot.openBank();
                if (!sdk.getState()?.bank.isOpen) {
                    audit('bank-open-retry', { attempt, message: opened.message });
                    requireState(attempt < 4, opened.message);
                    await sdk.waitForTicks(2);
                }
            }
            await sdk.waitForTicks(2);
            requireState(sdk.getState()?.bank.isOpen, 'The bank closed before the baseline was verified.');
            const bankItems = sdk.getBankItems();
            requireState(bankItems.length === 0, 'The live bank is not empty.');
            requireState((await bot.closeBank()).success, 'Could not close the bank after verifying it.');
            audit('empty-baseline-verified', { bankItems: bankItems.length, backpackItems: sdk.getInventory().length,
                equipmentItems: sdk.getEquipment().length, coins: count(coinsId), biohazard: readQuest(ctx, biohazardJournal),
                plagueCity: readQuest(ctx, plagueCityJournal), thieving: thieving() });
        }

        if (mode === 'start') {
            await verifyBaseline();
            await prepareBiohazardSupplies(ctx);
            checkKit();
            await travel(ctx, 2592, 3336, 3);
            await talk(ctx, /^elena$/i, [/^I.ll try to retrieve it for you\.$/i]);
            await sdk.waitForCondition(state => state.questJournal?.[biohazardJournal] === 'in-progress', 8_000);
        }

        requireState(readQuest(ctx, biohazardJournal) === 'in-progress', 'Biohazard is not in progress.');
        const text = await journalText(ctx, biohazardJournal, /^biohazard$/i);
        requireState(/I need to talk to Jerico/i.test(text) && !/I've spoken to Jerico/i.test(text),
            `Unexpected Biohazard journal stage: ${text}`);
        checkKit();
        const state = sdk.getState();
        const finalPlayer = state?.player;
        requireState(finalPlayer && state, 'Player state is unavailable.');
        console.log(JSON.stringify({
            phase: mode === 'verify' ? 'saved-start-verified' : 'stopped-at-start',
            account, tick: state.tick, plagueCity: readQuest(ctx, plagueCityJournal),
            biohazard: readQuest(ctx, biohazardJournal), journal: text,
            position: { x: finalPlayer.worldX, z: finalPlayer.worldZ, level: finalPlayer.level },
            hp: finalPlayer.hp, maxHp: finalPlayer.maxHp,
            skills: Object.fromEntries(Object.keys(skills).map(skill => [skill, sdk.getSkill(skill)?.baseLevel])),
            inventory: state.inventory.map(({ id, count }) => ({ id, count })),
            equipment: state.equipment.map(({ id, count, slot }) => ({ id, count, slot })),
        }));
        const logout = await sdk.sendClickComponent(logoutButton);
        requireState(logout.success, logout.message);
        console.log(JSON.stringify({ phase: 'logout-requested', account }));
    }, { printState: false });
    if (!result.success) process.exitCode = 1;
}
