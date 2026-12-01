import { expect, test } from 'bun:test';
import { dwarfCannonStage } from './dwarf-cannon';

test.each([
    ['My first task is to fix the broken railings in the dwarves defensive perimeter.', 'railings'],
    ['I have repaired all the broken railings, I should report back to the Commander.', 'report-railings'],
    ['The Commander has asked me to check up on his guards at the watchtower to the South of his camp.', 'watchtower'],
    ['I went to the watchtower where I found some dwarf remains. I should take them back to the Commander.', 'watchtower'],
    ['I gave the remains to the Commander. He sent me to find the Goblin base.', 'enter-cave'],
    ["I found the Goblin's base. Next I need to find the Dwarf child.", 'rescue'],
    ['I have rescued the dwarf child and sent him back to the Commander. I need to speak to the Commander again.', 'report-rescue'],
    ['The Commander has asked me to fix the multicannon.', 'repair-cannon'],
    ["I've fixed the broken multicannon, I need to speak to the Commander again.", 'report-repair'],
    ['The Commander asked me to find Nulodion the Cannon Engineer, he needs to know what ammunition the multicannon fires.', 'get-ammo-notes'],
    ["I've spoken to Nulodion, He gave me an ammo mould and notes, I need to speak to the Commander again.", 'deliver-ammo-notes'],
] as const)('resumes from journal text %s', (text, stage) => {
    expect(dwarfCannonStage('in-progress', text)).toBe(stage);
});

test('starts and finishes from the quest list status alone', () => {
    expect(dwarfCannonStage('not-started')).toBe('start');
    expect(dwarfCannonStage('complete', 'The Commander has asked me to fix the multicannon.')).toBe('complete');
});

test('rejects missing or unidentified quest stages', () => {
    expect(() => dwarfCannonStage(undefined)).toThrow('Could not identify');
    expect(() => dwarfCannonStage('in-progress', 'I need to speak to the Commander again.')).toThrow('Could not identify');
});
