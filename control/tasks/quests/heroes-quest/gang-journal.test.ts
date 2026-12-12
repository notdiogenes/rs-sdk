import { expect, test } from 'bun:test';
import { heroesGangProgress } from './gang-journal';

test('Heroes journal selects the latest gang entry, even with earlier crossed-out paragraphs', () => {
    const phoenix = [
        '@dbl@I worked with the @dre@Phoenix Gang@dbl@ when I was searching for the|@dre@Shield of Arrav@dbl@.',
        'I spoke to Straven about the Master Thieves Armband.',
        "Then I told Alfonse the password 'Gherkin'.",
        "Charlie told me about a secret door into Scarface Pete's",
        'killed Grip and got the Treasure Room key for them.',
        "I gave Straven Scarface Pete's candlestick, and in reward",
    ];
    const black = [
        '@dre@Katrine@dbl@ (the leader of the @dre@Black Arm Gang@dbl@ in @dre@south-west|@dre@Varrock@dbl@) can help me.',
        "I spoke to Katrine about the master thief's armband. She",
        'I used the Black Arm password to enter the Brimhaven Black',
        'Trobert, the Brimhaven Black Arm leader, told me that the',
        'I managed to pass myself off as Hartigen the Black',
        'I presented myself to Grip, who has the key to the',
        'With the help of a Phoenix Gang member who killed Grip',
        "I gave Scarface Pete's candlestick to Katrine, and in",
    ];
    for (const pages of [phoenix, black]) {
        pages.forEach((_, i) => {
            const page = pages.slice(0, i + 1).join('|@str@');
            expect<number | undefined>(heroesGangProgress(page)).toBe(i === 0 ? 1 : i + (pages === phoenix ? 1 : 6));
        });
    }
});

test('Heroes journal rejects possession-only or unrelated hints', () => {
    for (const page of ['', "3) A master thief's armband - I now have one!", 'I worked with the Phoenix Gang',
        'Katrine', 'Shield of Arrav', 'I obtained ice gloves from the Ice Queen.']) {
        expect(heroesGangProgress(page)).toBeUndefined();
    }
});
