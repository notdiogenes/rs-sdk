import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { continueDialog, questPhase, travel, type QuestContext } from '../shared';
import { resolveEelBank } from './eel-kit';
import { heroesGangProgress, readHeroesGangPage } from './gang-journal';
import { inHeroesHideout, leaveHeroesStraven } from './phoenix-routes';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState } from './state';

const journal = 7363, scroll = 297;
const objectives = [1583, 2149, 1579] as const;
type Objective = typeof objectives[number];
type Recovery = 'fire-feather' | 'eel-cook' | 'straven' | 'katrine';
type State = Awaited<ReturnType<typeof freshHeroesState>>;
const counts = (s: State) => objectives.map(id => countItems(s.inventory, id));
const possessions = (s: State) => JSON.stringify([
    ...[s.inventory, s.equipment].map(items => items.map(i => [i.id, i.slot, i.count]).sort()),
    s.skills.map(i => [i.name, i.experience]).sort(),
]);
const frame = (s: State) => ({ tick: s.tick, lifeId: s.player.lifeId, questPoints: s.questPoints,
    journal: s.questJournal?.[journal], counts: counts(s), state: auditState(s) });
const busy = (s: State) => s.modalOpen || s.modalInterface !== -1 || s.dialog.isOpen || s.dialog.isWaiting;
const atGuild = ({ player: p }: State) => p.level === 0 && Math.max(Math.abs(p.worldX-2904), Math.abs(p.worldZ-3510)) <= 6;

// hero_journal.rs2 checks the bank as well as the backpack. The gang lines
// survive item loss, whereas the last sentence disappears on loss.
export function hasHeroesReward(page: string) {
    const stage = heroesGangProgress(page);
    return (stage === 6 || stage === 13) && /I have all required items\. I should give them to Achietties/i
        .test(page.replace(/@[a-z0-9]{3}@/gi, '').replace(/[\s|]+/g, ' '));
}

export class MissingHeroesReward extends Error {
    constructor(readonly step: Recovery, readonly itemId: Objective) {
        super('Missing Heroes’ Quest item ' + itemId + ' for Achietties. Resume ' + step + '.');
    }
}

async function read(ctx: QuestContext, life: number) {
    const s = await freshHeroesState(ctx);
    throwIfExecutionAborted();
    if (s.player.lifeId !== life) throw new Error('Life changed during the Heroes’ Quest reward.');
    return s;
}

// A completed login may still have the scroll or a later dialogue. Require
// two clean advancing ticks and never select an option on this path.
async function finish(ctx: QuestContext, before: State, source: 'claim' | 'rerun' | 'resume') {
    const points = before.questPoints!;
    const expected = points + (source === 'rerun' ? 0 : 1);
    const amounts = counts(before), life = before.player.lifeId;
    const original = source === 'rerun' ? possessions(before) : undefined;
    let s = await read(ctx, life);
    let clean: number | undefined, closed = false;
    for (;;) {
        if (s.questJournal?.[journal] !== 'complete') throw new Error('Lost Heroes’ Quest completion.');
        if (source === 'rerun' && s.questPoints !== points) throw new Error('Unexpected Heroes’ Quest point change.');
        if (source === 'rerun' && possessions(s) !== original)
            throw new Error('Items or XP changed during the completed Heroes’ Quest rerun.');
        if (busy(s) || ctx.sdk.isBankOpen()) {
            clean = undefined;
            closed ||= s.modalInterface === scroll;
            const result = await ctx.sdk.sendCloseModal();
            auditEvent('check', 'heroes-reward-close', { ...frame(s), success: result.success, source });
        } else {
            clean ??= s.tick;
            if (s.tick >= clean + 2) break;
        }
        await observeHeroesTick(ctx, s.tick);
        s = await read(ctx, life);
    }
    // Quest tab, backpack and points can arrive in different publications.
    // Validate their joint effect on the stable frame after the scroll closes.
    if (s.questPoints !== expected) throw new Error('Unexpected Heroes’ Quest point change.');
    if (source === 'claim' && !counts(s).every((n, i) => n === amounts[i]! - 1))
        throw new Error('Achietties did not take exactly one of each required item.');
    const result = { ...frame(s), source, next: 'complete' as const, itemIds: objectives,
        before: amounts, pointsBefore: points, delta: s.questPoints - points, closedScroll: closed };
    auditEvent('milestone', source === 'rerun' ? 'heroes-rerun-ready' : 'heroes-reward-ready', result);
    return result;
}

export async function continueHeroesReward(ctx: QuestContext, recover?: (step: Recovery) => Promise<void>) {
    const { sdk } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId: life } = entry.player;
    const points = entry.questPoints;
    if (points === undefined) throw new Error('Missing quest points before the Heroes’ Quest reward.');
    const done = entry.questJournal?.[journal] === 'complete';
    questPhase(done ? 'heroes-rerun' : 'heroes-reward', frame(entry), done
        ? 'Checking the completed Heroes’ Quest' : 'Returning the three quest items to Achietties');
    if (done) return finish(ctx, entry, 'rerun');
    if (entry.questJournal?.[journal] !== 'in-progress') throw new Error('Heroes’ Quest must be active.');

    // achietties.rs2 removes the items and schedules hero_quest_complete.
    // Let the pending queue advance before interpreting an empty pack as a loss.
    await observeHeroesTick(ctx, entry.tick);
    const current = () => read(ctx, life);
    const active = (s: State) => {
        if (s.player.lifeId !== life || s.questJournal?.[journal] !== 'in-progress' || s.questPoints !== points)
            throw new Error('Quest changed before the Heroes’ Quest reward.');
    };
    let s = await current();
    if (s.questJournal?.[journal] === 'complete') return finish(ctx, entry, 'resume');
    active(s);
    if (busy(s) || sdk.isBankOpen()) {
        await sdk.sendCloseModal();
        await observeHeroesTick(ctx, s.tick);
        s = await current();
        if (s.questJournal?.[journal] === 'complete') return finish(ctx, entry, 'resume');
        active(s);
    }
    const first = await readHeroesGangPage(ctx).catch(async error => {
        throwIfExecutionAborted();
        if ((await current()).questJournal?.[journal] !== 'complete') throw error;
        return undefined;
    });
    if (!first) return finish(ctx, entry, 'resume');
    active(first.state);
    if (first.stage !== 6 && first.stage !== 13)
        throw new Error('Obtain the master thief’s armband before visiting Achietties.');
    for (const id of objectives) {
        s = await current();
        active(s);
        const carried = countItems(s.inventory, id);
        const route = id === 1583 ? 'fire-feather' : id === 2149 ? 'eel-cook'
            : first.stage === 6 ? 'straven' : 'katrine';
        let source: 'held' | 'bank' | Recovery = 'held';
        if (!carried) {
            const stocked = await resolveEelBank(ctx, [id]);
            s = await current();
            active(s);
            if (stocked === id) source = 'bank';
            else {
                source = route;
                auditEvent('setback', 'heroes-reward-missing', { ...frame(s), itemId: id, source });
                if (!recover) throw new MissingHeroesReward(source, id);
                await recover(source);
                s = await current();
                active(s);
            }
        }
        const count = countItems(s.inventory, id);
        if (!count || (source === 'bank' && count !== 1)) throw new MissingHeroesReward(route, id);
        auditEvent('check', 'heroes-reward-item', { ...frame(s), itemId: id, source, before: carried, count });
    }
    const ready = hasHeroesReward(first.page) ? first : await readHeroesGangPage(ctx, first.stage);
    if (!hasHeroesReward(ready.page)) throw new Error('Missing journal confirmation of all three required items.');
    let dispatched: State | undefined;
    for (;;) {
        s = await current();
        if (s.questJournal?.[journal] === 'complete')
            return dispatched ? finish(ctx, dispatched, 'claim') : finish(ctx, entry, 'resume');
        active(s);
        // Straven hands over the armband underground. His ladder is a
        // quest crossing, including when recovering a replacement armband.
        if (first.stage === 6 && inHeroesHideout(s)) {
            await leaveHeroesStraven(ctx);
            continue;
        }
        if (!atGuild(s)) {
            await travel(ctx, 2904, 3510, 2);
            await observeHeroesTick(ctx, s.tick);
            continue;
        }
        if (dispatched && (s.dialog.isOpen || s.dialog.isWaiting)) break;
        if (busy(s) || sdk.isBankOpen() || counts(s).some(n => !n))
            throw new Error('Heroes’ Quest reward prerequisites changed before speaking to Achietties.');
        if (!dispatched || s.tick >= dispatched.tick + 8) {
            const npc = s.nearbyNpcs.find(n => n.id === 796 && /^Achietties$/i.test(n.name) && n.reachable !== false &&
                n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)));
            if (npc) {
                dispatched = s;
                const sent = await sdk.sendTalkToNpc(npc.index);
                auditEvent('check', 'heroes-reward-talk', { ...frame(s), id: npc.id, index: npc.index,
                    x: npc.x, z: npc.z, optionIndex: 1, success: sent.success, stage: first.stage });
            }
        }
        await observeHeroesTick(ctx, s.tick);
    }

    // The final dialogue has only Continue pages. Once it opens, never
    // reissue a talk, bank, or replacement action while reconciling credit.
    let error: unknown;
    try {
        await continueDialog(ctx);
    } catch (e) {
        throwIfExecutionAborted();
        error = e;
    }
    s = await current();
    const prior = counts(dispatched);
    auditEvent('check', 'heroes-reward-observed', { ...frame(s), before: prior,
        itemIds: objectives, error: error && String(error) });
    const settled = s.tick + 2;
    while (s.questJournal?.[journal] !== 'complete') {
        if (s.tick >= settled && (s.questJournal?.[journal] !== 'in-progress' ||
            (s.questPoints !== points && s.questPoints !== points + 1) ||
            counts(s).some((n, i) => n !== prior[i]! - 1)))
            throw error ?? new Error('No verified Heroes’ Quest reward exchange.');
        await observeHeroesTick(ctx, s.tick);
        s = await current();
    }
    return finish(ctx, dispatched, 'claim');
}
