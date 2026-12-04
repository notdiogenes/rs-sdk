import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runScript } from '../../runner';
import { createSaveData, type SaveConfig } from '../utils/save-generator';

const baseSkills = { Attack: 99, Defence: 99, Strength: 99, Hitpoints: 99, Thieving: 42, Ranged: 40, Prayer: 1 };
const items = (id: number, quantity: number) => Array.from({ length: quantity }, () => ({ id, count: 1 }));
const passageGear = [{ id: 86, count: 1, slot: 2 }, { id: 89, count: 1, slot: 10 }, { id: 857, count: 1, slot: 3 }];
const bankRoots = [{ id: 225, count: 20 }, { id: 995, count: 845 }];
const surface = { x: 2615, z: 3332 };
const quests = {
    'empty-bank': { x: surface.x, z: surface.z, stage: 0, lever: 0, ranged: 40, inventory: [], equipment: [], bank: [] },
    'bow': {
        x: surface.x, z: surface.z, stage: 0, lever: 0, ranged: 40,
        skills: { Crafting: 10, Fletching: 65, Woodcutting: 60 },
        inventory: [{ id: 33, count: 1 }, { id: 946, count: 1 }, ...items(379, 4)],
        equipment: [{ id: 1349, count: 1, slot: 3 }], bank: [{ id: 995, count: 845 }],
    },
    'stocked-start': {
        x: surface.x, z: surface.z, stage: 0, lever: 0, ranged: 75, prayer: 55,
        inventory: [{ id: 33, count: 1 }, { id: 946, count: 1 }, ...items(225, 20), ...items(379, 4)],
        equipment: [{ id: 857, count: 1, slot: 3 }], bank: [{ id: 379, count: 20 }, { id: 995, count: 845 }],
    },
    'boots': {
        x: 2677, z: 9804, stage: 10, lever: 0, ranged: 75, prayer: 55,
        inventory: [{ id: 33, count: 1 }, { id: 946, count: 1 }, ...items(225, 20), ...items(379, 4)],
        equipment: passageGear.filter(item => item.id !== 89), bank: [{ id: 379, count: 20 }, { id: 995, count: 845 }],
    },
    'bridge': {
        x: 2654, z: 9809, stage: 10, lever: 0, ranged: 75, prayer: 55,
        inventory: [...items(225, 20), ...items(379, 4)], equipment: passageGear,
        bank: [{ id: 379, count: 20 }, { id: 995, count: 845 }],
    },
    'locked-south-gate': {
        x: 2662, z: 9808, stage: 10, lever: 0, ranged: 40,
        inventory: [{ id: 33, count: 1 }, { id: 946, count: 1 }, ...items(379, 4), { id: 1349, count: 1 }],
        equipment: passageGear, bank: [...bankRoots, { id: 379, count: 20 }],
    },
    'fire-warrior': {
        x: 2648, z: 9858, stage: 30, lever: 1, ranged: 60,
        inventory: [{ id: 78, count: 30 }, ...items(1891, 3), ...items(2309, 17)],
        equipment: passageGear, bank: bankRoots,
    },
    'doorway': {
        x: 2646, z: 9871, stage: 40, lever: 1, ranged: 61,
        inventory: [...items(2309, 10), { id: 78, count: 10 }], equipment: passageGear, bank: bankRoots,
    },
    'missing-root': {
        x: surface.x, z: surface.z, stage: 40, lever: 1, ranged: 61,
        inventory: [...items(225, 19), ...items(2309, 5), { id: 1349, count: 1 }, { id: 995, count: 300 }],
        equipment: passageGear, bank: [{ id: 1295, count: 1 }],
    },
    'guardian-exit': {
        x: 2645, z: 9900, stage: 70, lever: 1, ranged: 61,
        inventory: [{ id: 85, count: 1 }, { id: 87, count: 1 }, ...items(2309, 4)],
        equipment: [{ id: 1295, count: 1, slot: 3 }, { id: 89, count: 1, slot: 10 }], bank: [],
    },
    'lucien': {
        x: 3178, z: 3475, stage: 70, lever: 1, ranged: 41,
        inventory: [{ id: 857, count: 1 }, ...items(2309, 5)],
        equipment: [{ id: 87, count: 1, slot: 2 }, { id: 89, count: 1, slot: 10 }], bank: [],
    },
} satisfies Record<string, {
    x: number; z: number; stage: number; lever: number; ranged: number; prayer?: number; skills?: SaveConfig['skills'];
    inventory: NonNullable<SaveConfig['inventory']>;
    equipment: NonNullable<SaveConfig['equipment']>;
    bank: NonNullable<SaveConfig['bank']>;
}>;

const [name, destination, account] = process.argv.slice(2);
if (name === '--verify-empty') {
    const checked = await runScript(async ({ sdk, bot }) => {
        await sdk.waitForReady();
        if (sdk.getInventory().length || sdk.getEquipment().length || sdk.getState()?.questJournal?.[7378] !== 'not-started') {
            throw new Error('The empty-bank account did not start with an untouched journal and empty equipment and inventory.');
        }
        for (const [skill, level] of Object.entries(baseSkills)) {
            if (sdk.getSkill(skill)?.baseLevel !== level) throw new Error(`The empty-bank fixture has the wrong ${skill} level.`);
        }
        const bank = await bot.openBank();
        if (!bank.success || sdk.getBankItems().length) throw new Error('Could not observe an open, empty bank.');
        await bot.closeBank();
        console.log('Verified untouched journal, starting levels, empty inventory, equipment and bank.');
    }, { printState: false, timeout: 25_000 });
    process.exit(checked.success ? 0 : 1);
}
const profile = process.env.IKOV_SAVE_PROFILE;
if (!name || !Object.hasOwn(quests, name) || !destination || !account || !profile || !/^ikov_[a-z0-9_]+$/i.test(profile)) {
    throw new Error('Expected a fixture name, output folder, local account and isolated save profile.');
}
const preset = quests[name as keyof typeof quests];
const config: SaveConfig = {
    position: { x: preset.x, z: preset.z, level: 0 },
    skills: { ...baseSkills, ...('skills' in preset ? preset.skills : {}), Ranged: preset.ranged,
        Prayer: 'prayer' in preset ? preset.prayer : 1 },
    inventory: preset.inventory,
    equipment: preset.equipment,
    bank: preset.bank,
    varps: { 26: preset.stage, 27: preset.lever, 28: -1 },
};
const directory = join('server/engine/data/players', profile);
await mkdir(directory, { recursive: true });
await writeFile(join(directory, account + '.sav'), createSaveData(config), { flag: 'wx' });
await writeFile(join(destination, 'fixture.json'), JSON.stringify({
    name, account, start: config, journal: preset.stage ? 'in-progress' : 'not-started', questPoints: 0,
}, null, 2) + '\n');
