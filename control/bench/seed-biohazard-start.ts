import { mkdirSync, writeFileSync } from 'node:fs';
import { createSaveData } from '../../sdk/test/utils/save-generator';

const accounts = {
    bxreplay01: { Attack: 36, Hitpoints: 31, coins: 30, bread: 7, chocolate: 2 },
    bxreplay02: { Attack: 37, Hitpoints: 31, coins: 20, bread: 2, chocolate: 1 },
    bxreplay03: { Attack: 33, Hitpoints: 31, coins: 20, bread: 2, chocolate: 1 },
    bxreplay04: { Attack: 37, Hitpoints: 32, coins: 20, bread: 2, chocolate: 1 },
} as const;
const account = process.argv[2] ?? '';
const match = /^(?:bxreplay|bxcont)(0[1-4])$/.exec(account);
if (!match) throw new Error('Use one of the four named Biohazard replay or continuous bench accounts.');
const profile = ('bxreplay' + match[1]) as keyof typeof accounts;
const kit = accounts[profile];
const inventory = [
    { id: 426, count: 1 }, { id: 428, count: 1 },
    ...Array.from({ length: 8 }, () => ({ id: 1891, count: 1 })),
    ...Array.from({ length: 5 }, () => ({ id: 1980, count: 1 })),
    ...Array.from({ length: kit.bread }, () => ({ id: 2309, count: 1 })),
    ...Array.from({ length: kit.chocolate }, () => ({ id: 1901, count: 1 })),
];
const config = {
    position: { x: 2592, z: 3336, level: 0 },
    skills: { Attack: kit.Attack, Hitpoints: kit.Hitpoints, Strength: 25, Defence: 25, Thieving: 43 },
    bank: [],
    coins: kit.coins,
    varps: { 165: 29, 68: 1 },
    inventory,
    equipment: [{ id: 1279, count: 1, slot: 3 }],
};
const players = 'server/engine/data/players/main';
mkdirSync(players, { recursive: true });
writeFileSync(players + '/' + account + '.sav', createSaveData(config), { flag: 'wx' });
console.log(JSON.stringify({ account, fixture: 'stocked-start', ...config }));
