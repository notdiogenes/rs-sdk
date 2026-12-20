import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { journalText, type QuestContext } from '../shared';
import { freshHeroesState } from './state';

// hero_journal.rs2 appends earlier entries, so inspect the most advanced
// evidence first. The possession headers change when an item is lost.
const progress = [
    [13, /I gave Scarface Pete's candlestick to Katrine/i],
    [12, /With the help of a Phoenix Gang member who killed Grip/i],
    [11, /I presented myself to Grip/i],
    [10, /I managed to pass myself off as Hartigen the Black/i],
    [9, /Trobert, the Brimhaven Black Arm leader/i],
    [8, /I used the Black Arm password to enter/i],
    [7, /I spoke to Katrine about the master thief's armband/i],
    [6, /I gave Straven Scarface Pete's candlestick/i],
    [5, /killed Grip and got the Treasure Room key for them/i],
    [4, /Charlie told me about a secret door into Scarface Pete's/i],
    [3, /Then I told Alfonse the password 'Gherkin'/i],
    [2, /I spoke to Straven about the Master Thieves Armband/i],
    [1, /Katrine \(the leader of the Black Arm Gang|I worked with the Phoenix Gang .*Shield of Arrav/i],
] as const;

export function heroesGangProgress(page: string) {
    const clean = page.replace(/@[a-z0-9]{3}@/gi, '').replace(/[\s|]+/g, ' ');
    return progress.find(([, pattern]) => pattern.test(clean))?.[0];
}

export async function readHeroesGangPage(ctx: QuestContext, expected?: number) {
    const entry = await freshHeroesState(ctx);
    if (entry.questJournal?.[7363] !== 'in-progress') throw new Error('Heroes’ Quest must be active.');
    const page = await journalText(ctx, 7363, /^Heroes' Quest$/i);
    const state = await freshHeroesState(ctx);
    throwIfExecutionAborted();
    const stage = heroesGangProgress(page);
    if (entry.player.lifeId !== state.player.lifeId || state.questPoints !== entry.questPoints ||
        state.questJournal?.[7363] !== 'in-progress' || !stage || (expected !== undefined && expected !== stage) ||
        state.dialog.isOpen || state.dialog.isWaiting || state.modalOpen || state.modalInterface !== -1 || ctx.sdk.isBankOpen())
        throw new Error('Could not verify Heroes’ Quest gang journal and closed interfaces.');
    auditEvent('check', 'heroes-gang-journal', { stage, page, tick: state.tick,
        lifeId: state.player.lifeId, state: auditState(state) });
    return { page, stage, state };
}
