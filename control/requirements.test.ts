import { expect, test } from 'bun:test';
import { nextRequirement, type RequirementSource } from './requirements';

test('walks prerequisites in order and uses current progress on each evaluation', () => {
    const have = new Set<string>();
    const sources: Record<string, RequirementSource<string, string>[]> = {
        bar: [{ id: 'smelt', requires: ['copper', 'tin'], work: 'smelt' }],
        copper: [{ id: 'mine-copper', requires: ['pickaxe'], work: 'mine copper' }],
        tin: [{ id: 'mine-tin', requires: ['pickaxe'], work: 'mine tin' }],
        pickaxe: [{ id: 'buy', requires: ['coins'], work: 'buy pickaxe' }],
        coins: [{ id: 'pickpocket', work: 'pickpocket' }],
    };
    const select = () => nextRequirement('bar', { key: goal => goal, met: goal => have.has(goal),
        sources: goal => sources[goal] ?? [] })?.source.work;
    for (const [goal, step] of [['coins', 'pickpocket'], ['pickaxe', 'buy pickaxe'], ['copper', 'mine copper'],
        ['tin', 'mine tin'], ['bar', 'smelt']] as const) {
        expect(select()).toBe(step);
        have.add(goal);
    }
    expect(select()).toBeUndefined();
});

test('skips a circular or unavailable source and considers the next provider', () => {
    const sources: Record<string, RequirementSource<string, string>[]> = {
        pickaxe: [{ id: 'smith', requires: ['bar'], work: 'smith' }, { id: 'pickup', work: 'pickup' }],
        bar: [{ id: 'mine', requires: ['pickaxe'], work: 'mine' }],
    };
    const select = () => nextRequirement('pickaxe', { key: goal => goal, met: () => false,
        sources: goal => sources[goal] ?? [] })?.source.work;
    expect(select()).toBe('pickup');
    sources.pickaxe!.pop();
    expect(select()).toBeUndefined();
});
