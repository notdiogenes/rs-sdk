// Paired observation replay. Does not simulate server damage, wins, or prayer timing.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mix, randomStream } from '../../../server/engine/tools/lockstep/clock';
import type { Model, Threat } from '../../../server/engine/tools/lockstep/assistant';
import { helper } from '../../fleet-pvp-assistant';
import models from './breakout/policies.json';

const base = process.argv[2];
if (!base) throw Error('Pass the baseline checkout directory (8cdb0c96).');
const previous: typeof helper = (await import(pathToFileURL(resolve(base, 'control/fleet-pvp-assistant.ts')).href)).helper;
if (previous === helper) throw Error('Use a separate checkout of the baseline (8cdb0c96).');
const trials = 64, exchanges = 24;
const kits = [
    { name: 'bronze scimitar', weapon: 1321 }, { name: 'bronze dagger', weapon: 1205 },
    { name: 'rune dart', weapon: 811 }, { name: 'shortbow', weapon: 841 },
    { name: 'air staff', weapon: 1381, autoSpell: 'Wind Bolt' },
    { name: 'ancient staff', weapon: 4675, autoSpell: 'Ice Blitz' }
];
type Attack = Partial<Threat> & { weapon: number; prayer: number; name: string };
const attacks: Attack[] = [
    { weapon: 1321, prayer: 14, name: 'scimitar' },
    { weapon: 1205, prayer: 14, name: 'dagger', animation: 390 },
    { weapon: 1381, prayer: 12, name: 'staff' },
    { weapon: 1381, prayer: 14, name: 'staff swing', animation: 419 },
    { weapon: 1321, prayer: 12, name: 'manual bolt', castEffect: 117, animation: 711 },
    { weapon: 1205, prayer: 12, name: 'bolt in flight', projectile: 118 },
    { weapon: 837, prayer: 13, name: 'crossbow' },
    { weapon: 841, prayer: 13, name: 'shortbow', animation: 426 },
    { weapon: 811, prayer: 13, name: 'dart' },
    { weapon: 4675, prayer: 12, name: 'ancient spell', animation: 1978 },
    // Deliberately concealed actions measure the cost of trusting equipment.
    { weapon: 1381, prayer: 14, name: 'unseen staff swing' },
    { weapon: 1321, prayer: 12, name: 'unseen manual spell' }
];

type Setting = keyof typeof models;
function simulate(factory: typeof helper, kit: typeof kits[number], setting: Setting, mode: 'defend' | 'retaliate') {
    const initial = { key: '1/rival', weapon: 1321, overhead: 0, distance: 1 };
    const frame = {
        threats: [initial] as Threat[], nearby: [initial] as Threat[], visible: new Set([initial.key]),
        duel: { slot: 1, opponent: initial.key, started: true, noPrayer: false, noFood: false },
        hp: 99, maxHp: 99, basePrayer: 88, prayer: 88, active: [] as number[], cycles: [0], types: [1],
        x: 3343, z: 3248, surface: false, npc: false, blocked: false, native: true, special: false,
        magic: 99, ranged: 99, attack: 99, weapon: kit.weapon, ancient: kit.weapon === 4675,
        autoSpell: kit.autoSpell ?? '',
        pack: [[0, 385, 4], [1, 562, 200], [2, 555, 600], [3, 565, 400], [4, 560, 400],
            [5, 882, 200]] as [number, number, number][]
    };
    let armed = false, pending = 0, overhead = 0;
    const game: Parameters<typeof helper>[0] = {
        ingame: true, pvpFrame: () => frame,
        clickComponent(id) {
            if (id >= 5621 && id <= 5623) {
                if (pending || id - 5609 === overhead) throw Error('Duplicate protection request');
                pending = id - 5609;
            } else if (id !== 5619 && id !== 5620) throw Error('Unexpected input');
            return true;
        },
        walkTo() { throw Error('Moved in duel'); },
        useInventoryItem() { throw Error('Unexpected inventory action'); }
    };
    const controller = factory(game, (_, active) => { armed = active; }, () => 0);
    controller.arm(mode, models[setting] as Model);
    return {
        armed,
        step(foe: Threat, hit: boolean) {
            if (pending) overhead = pending;
            pending = 0;
            frame.active = [10, 11, overhead];
            frame.threats = frame.nearby = [foe];
            if (hit) frame.cycles[0]!++;
            game.pvpAssistant!.tick();
            if (!armed) throw Error('Unexpected disarm');
            return { before: overhead, after: pending || overhead, changed: !!pending };
        }
    };
}

function counts() { return { samples: 0, before: 0, after: 0, changes: 0 }; }
type Counts = ReturnType<typeof counts>;
const results: Record<string, Record<string, Counts>> = {};
const refusals: Record<string, number> = {};
const cases = { previous, updated: helper };
for (const setting of ['escape', 'deathmatch'] as const) for (const mode of ['defend', 'retaliate'] as const) {
    for (const kit of kits) for (let seed = 0; seed < trials; seed++) {
        const rand = randomStream(mix(20261229, seed));
        const sides = Object.entries(cases).map(([name, run]) => {
            const sim = simulate(run, kit, setting, mode);
            if (!sim.armed) {
                const key = [name, mode, kit.name].join('/');
                refusals[key] = (refusals[key] ?? 0) + 1;
            }
            return { name, sim };
        });
        const paired = sides.every(s => s.sim.armed);
        for (let turn = 0; turn < exchanges; turn++) {
            const { name, prayer, ...signals } = attacks[Math.floor(rand() * attacks.length)]!;
            const distance = prayer === 14 || rand() < 0.5 ? 1 : 2 + Math.floor(rand() * 6);
            const idle = { key: '1/rival', weapon: signals.weapon, distance, overhead: 0 };
            // Both controllers finish each tick before the trace advances. Only
            // the scorer sees the intended attack type, including the two bluffs.
            for (let tick = 0; tick < 5; tick++) {
                for (const { name: version, sim } of sides) {
                    if (!sim.armed) continue;
                    const choice = sim.step(tick === 0 ? { ...idle, ...signals } : idle, tick === 0);
                    if (tick !== 0) continue;
                    const by = results[version] ??= {};
                    const groups = paired ? ['paired', setting, mode, kit.name, 'cue/' + name,
                        ...(distance === 1 ? ['adjacent'] : ['distance'])] : ['newly supported'];
                    for (const group of groups) {
                        const c = by[group] ??= counts();
                        c.samples++;
                        c.before += +(choice.before === prayer);
                        c.after += +(choice.after === prayer);
                        c.changes += +choice.changed;
                    }
                }
            }
        }
    }
}
console.log(JSON.stringify({ trials, exchanges, refusals, results }, null, 2));
