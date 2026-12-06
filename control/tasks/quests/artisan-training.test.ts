import { expect, test } from 'bun:test';
import { nextYewBowRequirement } from './artisan-training';

test('an unstrung yew shortbow and bow string skip all three training steps', () => {
    const step = nextYewBowRequirement(goal => goal === 'unstrung' || goal === 'string');
    expect(step?.goal).toBe('bow');
    expect(step?.source.id).toBe('string-yew-shortbow');
});

test('an available yew log avoids Woodcutting even when Fletching needs training', () => {
    const met = new Set(['yew-log', 'string']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Fletching');
    met.add('Fletching');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('unstrung');
});

test('the yew log source calls for Woodcutting only when a log must be cut', () => {
    const met = new Set(['Fletching', 'string']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Woodcutting');
    met.add('Woodcutting');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('yew-log');
});

test('the bow string source requests Crafting only when the string is missing', () => {
    const met = new Set(['unstrung']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Crafting');
    met.add('Crafting');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('string');
    met.add('bow');
    expect(nextYewBowRequirement(goal => met.has(goal))).toBeUndefined();
});
