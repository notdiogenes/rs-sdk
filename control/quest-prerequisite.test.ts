import { expect, test } from 'bun:test';
import { encodeQuestCompletions, hasQuestPrerequisite, readQuestCompletions } from './quest-prerequisite';

test('saved Rune Mysteries completion satisfies mining when browser journal is absent or partial', () => {
    const saved = readQuestCompletions(encodeQuestCompletions({7335: 'complete', 7376: 'in-progress', 7333: 'not-started'}));
    expect([...saved]).toEqual([7335]);
    expect(hasQuestPrerequisite(undefined, 7335, saved)).toBe(true);
    expect(hasQuestPrerequisite({7333: 'not-started'}, 7335, saved)).toBe(true);
    expect(hasQuestPrerequisite(undefined, 7376, saved)).toBe(false);
    expect(hasQuestPrerequisite(undefined, 7333, saved)).toBe(false);
});

test('live quest progress wins, even when persisted completion exists', () => {
    const saved = readQuestCompletions('[7335]');
    expect(hasQuestPrerequisite({7335: 'not-started'}, 7335, saved)).toBe(false);
    expect(hasQuestPrerequisite({7335: 'in-progress'}, 7335, saved)).toBe(false);
    expect(hasQuestPrerequisite({7335: 'complete'}, 7335, new Set())).toBe(true);
});

test('missing or malformed prerequisite evidence never grants access and accounts are isolated', () => {
    for (const value of [undefined, 'invalid', '{}', '["7335"]', '[0,-1,100000]']) {
        expect(hasQuestPrerequisite(undefined, 7335, readQuestCompletions(value))).toBe(false);
    }
    const wizard = readQuestCompletions(encodeQuestCompletions({7335:'complete'}));
    const other = readQuestCompletions(encodeQuestCompletions({7335:'not-started'}));
    expect(hasQuestPrerequisite(undefined, 7335, wizard)).toBe(true);
    expect(hasQuestPrerequisite(undefined, 7335, other)).toBe(false);
});
