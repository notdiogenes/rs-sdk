import { describe, expect, test } from 'bun:test';
import { stageFromJournal } from './regicide';

describe('Regicide journal recovery', () => {
    const tracker = 'The tracker didn\'t trust me and asked for some proof that I had been sent by Lord Iorwerth.';
    const pendant = 'Lord Iorwerth has given me his pendant as proof that I am not the intruder that the tracker believes me to be.';
    const tracks = 'I have found some tracks leading off into the undergrowth but I am unable to follow them.';
    const letter = 'Lord Iorwerth has given me a message to carry to King Lathas. He also mentioned a pass over the mountains.';

    test('the two pendant journal entries both resume the tracker handoff', () => {
        expect(stageFromJournal(tracker)).toBe(5);
        expect(stageFromJournal(pendant)).toBe(5);
    });

    test('the latest entry wins when earlier progress remains visible', () => {
        expect(stageFromJournal(`${tracker} ${tracks}`)).toBe(7);
        expect(stageFromJournal(`${tracker} ${tracks} ${letter}`)).toBe(13);
        expect(stageFromJournal(`${letter} When returning home I met an elf who showed me the truth of who's side I really was on.`)).toBe(14);
    });

    test('unexpected text fails before it can dispatch a stage', () => {
        expect(() => stageFromJournal('This is another quest journal.')).toThrow('Could not identify the Regicide journal stage');
    });
});
