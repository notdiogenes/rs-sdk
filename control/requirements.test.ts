import { expect, test } from 'bun:test';
import { createActivityResolver } from '../sdk/index';
import type { QuestJournal } from '../sdk/types';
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
        sources: goal => sources[goal] ?? [] });
    expect(select()?.path).toEqual([
        { goal: 'bar', source: 'smelt' }, { goal: 'copper', source: 'mine-copper' },
        { goal: 'pickaxe', source: 'buy' }, { goal: 'coins', source: 'pickpocket' },
    ]);
    for (const [goal, step] of [['coins', 'pickpocket'], ['pickaxe', 'buy pickaxe'], ['copper', 'mine copper'],
        ['tin', 'mine tin'], ['bar', 'smelt']] as const) {
        expect(select()?.source.work).toBe(step);
        have.add(goal);
    }
    expect(select()).toBeUndefined();
});

test('skips a circular or unavailable source and considers the next provider', () => {
    const sources: Record<string, RequirementSource<string, string>[]> = {
        pickaxe: [{ id: 'smith', requires: ['bar'], work: 'smith' }, { id: 'pickup', work: 'pickup' }],
        bar: [{ id: 'mine', requires: ['pickaxe'], work: 'mine' }],
    };
    const skips: unknown[] = [];
    const select = (pickupBlocked = false) => nextRequirement('pickaxe', {
        key: goal => goal, met: () => false, sources: goal => sources[goal] ?? [],
        unavailable: (_goal, source) => pickupBlocked && source.id === 'pickup',
        onSkip: (path, reason) => skips.push({ path, reason }),
    });
    expect(select()?.source.work).toBe('pickup');
    expect(skips).toEqual([{ path: [{ goal: 'pickaxe', source: 'smith' },
        { goal: 'bar', source: 'mine' }, { goal: 'pickaxe' }], reason: 'cycle' }]);
    expect(select(true)).toBeUndefined();
    expect(skips.at(-1)).toEqual({ path: [{ goal: 'pickaxe', source: 'pickup' }], reason: 'source-unavailable' });
});

test('registered trainers skip an unavailable upgrade and explain an exhausted goal', () => {
    const state = { skills: [{ name: 'Mining', baseLevel: 1, level: 30, experience: 0 }] };
    const resolver = createActivityResolver([
        { task: 'copper', label: 'Copper', trains: ['Mining'] },
        { task: 'iron', label: 'Iron', trains: ['Mining'], requirements: [{ type: 'level', skill: 'Mining', level: 15 }] },
    ]);
    const goal = [{ type: 'level', skill: 'Mining', level: 30 }] as const;
    expect(resolver.next(goal, state)?.finish).toMatchObject({ level: 15 });
    const work = resolver.next(goal, state, task => task !== 'iron')!;
    expect(work).toMatchObject({ task: 'copper', finish: { level: 30 } });
    expect(resolver.verified(state, work)).toBe(false);
    expect(() => resolver.next(goal, state, () => false)).toThrow(/Mining 30.*copper unavailable.*iron unavailable/);
    state.skills[0]!.baseLevel = 30;
    expect(resolver.verified(state, work)).toBe(true);
    expect(resolver.next(goal, state, () => false)).toBeUndefined();
});

test('a circular trainer falls back to a viable quest and reports the path when exhausted', () => {
    const goal = { type: 'level', skill: 'Smithing', level: 20 } as const;
    const questJournal: QuestJournal = { 1: 'not-started', 2: 'not-started' };
    const state = { skills: [{ name: 'Smithing', baseLevel: 1, level: 1, experience: 0 }], questJournal };
    const resolver = createActivityResolver([
        { task: 'forge', label: 'Forge', trains: ['Smithing'], requirements: [{ type: 'quest', task: 'entry' }] },
        { task: 'entry', label: 'Entry', journal: 1 },
        { task: 'loop', label: 'Loop', trains: ['Smithing'], requirements: [{ type: 'quest', task: 'gate' }] },
        { task: 'gate', label: 'Gate', journal: 2, requirements: [goal] },
    ]);
    expect(resolver.next([goal], state)?.task).toBe('entry');
    expect(() => resolver.next([goal], state, id => id !== 'entry')).toThrow(/loop.*gate.*cycle.*entry unavailable/);
    questJournal[1] = 'complete';
    expect(resolver.next([goal], state)?.task).toBe('forge');
});
