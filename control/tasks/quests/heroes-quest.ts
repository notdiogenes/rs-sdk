import { auditEvent, auditState } from '../../../sdk/audit-trace';
import { executionContext, executionWait, throwIfExecutionAborted } from '../../../sdk/execution-context';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState } from '../../../sdk/types';
import { freshHeroesState, visibleHeroesPlayer } from './heroes-quest/state';
import { continueDialog, journalText, questPhase, travel, type QuestContext } from './shared';

const journal = 7363;
// quest_hero/scripts/quest_hero.rs2 checks these completed quests and QP.
// Later skill checks belong to the corresponding item routes.
const required = [
    [7345, 'shield', 'Shield of Arrav'], [7367, 'lost-city', 'Lost City'],
    [7368, 'merlin', "Merlin's Crystal"], [7383, 'dragon', 'Dragon Slayer'],
] as const;

export function heroesEntry({ questJournal: quests, questPoints: points }: Pick<BotWorldState, 'questJournal' | 'questPoints'>) {
    const progress = quests?.[journal];
    if (!progress || points === undefined) return;
    if (progress === 'complete') return { step: 'complete' } as const;
    if (progress === 'in-progress') return { step: 'resume' } as const;
    if (required.some(([id]) => !quests?.[id])) return;
    if (points < 55) return { step: 'blocked', reason: 'points', need: '55 quest points' } as const;
    for (const [id, reason, need] of required) {
        if (quests?.[id] !== 'complete') return { step: 'blocked', reason, need } as const;
    }
    return { step: 'eligible' } as const;
}

// The first checkpoint is read-only. Never interpret a partial login frame
// as an unmet requirement or an earlier life as permission to proceed.
export async function checkHeroesEntry({ sdk }: QuestContext) {
    questPhase('heroes-preflight', 'Checking Heroes’ Quest entry requirements');
    let previous = await sdk.waitForReady();
    auditEvent('check', 'heroes-entry', { state: auditState(previous) });
    for (;;) {
        const state = await sdk.waitForStateUpdate();
        const alive = state.inGame && state.player && !state.player.isDead && state.player.hp > 0;
        const fresh = alive && previous.inGame && previous.player && !previous.player.isDead &&
            state.player?.lifeId === previous.player.lifeId && state.tick > previous.tick && sdk.getStateAge() < 2000;
        previous = state;
        const decision = fresh ? heroesEntry(state) : undefined;
        if (!decision) continue;
        auditEvent(decision.step === 'blocked' ? 'failure' : 'milestone', 'heroes-preflight-result', {
            ...decision, tick: state.tick, questPoints: state.questPoints, journal: state.questJournal?.[journal],
            state: auditState(state),
        });
        return decision;
    }
}

const apply = /^I'm a hero, may I apply to join\?$/i;
const leave = /^I'll start looking for all those things then\.$/i;
const guild = [2904, 3510] as const;

export function heroesObjectives(page: string) {
    return /Entranan firebird feather/i.test(page) && /cooked lava eel/i.test(page) &&
        /master thief's armband/i.test(page);
}

// A melee swing can close the journal even when the player takes no damage
// (npc_combat_melee.rs2, playerhit_n_melee). Reopen only the read on a
// resumed quest. Never replay the application or treat a click as proof.
export async function readResumedHeroesJournal(ctx: QuestContext) {
    let prior = await freshHeroesState(ctx);
    let shift = 0;
    for (;;) {
        try {
            return await journalText(ctx, journal, /^Heroes' Quest$/i);
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out' ||
                prior.questJournal?.[journal] !== 'in-progress') throw error;
            // Reopen immediately once. If combat keeps closing the same frame,
            // alternate one and two advancing ticks before the next read.
            let s = await freshHeroesState(ctx);
            if (!prior.player.combat?.inCombat && !s.player.combat?.inCombat) throw error;
            const retryAt = s.tick + shift;
            for (;;) {
                if (s.tick <= prior.tick || s.player.lifeId !== prior.player.lifeId ||
                    s.questJournal?.[journal] !== 'in-progress' || s.questPoints !== prior.questPoints ||
                    s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1) throw error;
                if (s.tick >= retryAt) break;
                await executionWait<void>(resolve => ctx.sdk.onStateUpdate(() => resolve()));
                s = await freshHeroesState(ctx);
            }
            throwIfExecutionAborted();
            auditEvent('setback', 'heroes-journal-retry', { component: journal, previous: prior.tick, shift,
                tick: s.tick, lifeId: s.player.lifeId, journal: s.questJournal?.[journal],
                questPoints: s.questPoints, reason: error.message, state: auditState(s) });
            prior = s;
            shift = shift === 1 ? 2 : 1;
        }
    }
}

async function accept(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const before = await freshHeroesState(ctx);
    questPhase('heroes-accept', { state: auditState(before) }, 'Applying to the Heroes’ Guild');
    const atGuild = () => {
        const p = sdk.getState()?.player;
        return p?.level === 0 && Math.max(Math.abs(p.worldX - guild[0]), Math.abs(p.worldZ - guild[1])) <= 6;
    };
    const started = () => sdk.getState()?.questJournal?.[journal] === 'in-progress';
    if (before.dialog.isOpen || before.dialog.isWaiting) {
        await sdk.sendCloseModal();
        await sdk.waitForCondition(s => !s.dialog.isOpen && !s.dialog.isWaiting, 5000);
    }
    if (sdk.getState()?.modalOpen) await bot.closeInterface();
    while (!started()) {
        throwIfExecutionAborted();
        const state = await freshHeroesState(ctx);
        if (state.questJournal?.[journal] === 'in-progress') break;
        if (!atGuild()) {
            const p = state.player;
            if (p.level === 0 && Math.abs(p.worldX - 3221) <= 3 && Math.abs(p.worldZ - 3218) <= 3) {
                const direct = await bot.walkTo(...guild, 2);
                auditEvent('check', 'heroes-lumbridge-return', { success: direct.success, state: auditState(await freshHeroesState(ctx)) });
                if (!atGuild()) await travel(ctx, ...guild, 2);
            } else {
                await travel(ctx, ...guild, 2);
            }
            if (!atGuild()) {
                auditEvent('setback', 'heroes-approach-missing', { state: auditState(await freshHeroesState(ctx)) });
                await sdk.waitForTicks(1);
                continue;
            }
        }
        if (sdk.getStateAge() >= 2000) {
            await sdk.waitForStateUpdate();
            continue;
        }
        const npc = sdk.findNearbyNpc(/^Achietties$/i);
        if (!npc || npc.id !== 796) {
            questPhase('heroes-find-achietties', 'Waiting for Achietties at the guild');
            await sdk.waitForTicks(2);
            continue;
        }
        if (started()) break;
        if (!sdk.getDialog()?.isOpen) {
            const result = await bot.talkTo(npc);
            auditEvent('check', 'heroes-apply-talk', { id: npc.id, index: npc.index, success: result.success,
                opened: sdk.getDialog()?.isOpen, tick: sdk.getState()?.tick });
        }
        await continueDialog(ctx, [apply, leave]);
        if (!started()) {
            auditEvent('setback', 'heroes-application-unconfirmed', { state: auditState(await freshHeroesState(ctx)) });
            await sdk.waitForTicks(2);
        }
    }
    const page = before.questJournal?.[journal] === 'in-progress'
        ? await readResumedHeroesJournal(ctx)
        : await journalText(ctx, journal, /^Heroes' Quest$/i);
    const after = await freshHeroesState(ctx);
    if (after.questJournal?.[journal] !== 'in-progress' || !heroesObjectives(page) || after.questPoints !== before.questPoints ||
        after.dialog.isOpen || after.modalInterface !== -1) {
        throw new Error('Could not verify Heroes’ Quest objectives, points and closed interfaces.');
    }
    auditEvent('milestone', 'heroes-accepted', { tick: after.tick, state: auditState(after),
        lifeId: after.player?.lifeId, objectives: page, journal: after.questJournal?.[journal] });
    return page;
}

// Choose the first unverified handoff for this life. Earlier checkpoint
// runs still stop on their own side of the slide.
async function reachEntrana(ctx: QuestContext, page: string, stop?: string) {
    // Load later stages only after their incoming handoff. The bench observes
    // the same entry point and recovery paths as a normal run.
    const { prepareHeroesIceKit } = await import('./heroes-quest/ice-kit');
    const state = await freshHeroesState(ctx);
    if (process.env.RS_HEROES_STOP === 'ice-kit' || stop === 'ice-kit') return prepareHeroesIceKit(ctx, page);
    const { crossHeroesRockslide, heroesRockslideSide } = await import('./heroes-quest/rockslide');
    async function reachEast() {
        const side = heroesRockslideSide(state);
        if (side !== 'east' && side !== 'crossing') {
            const kit = await prepareHeroesIceKit(ctx, page);
            throwIfExecutionAborted();
            if (kit.next !== 'rockslide') return kit;
        }
        const slide = await crossHeroesRockslide(ctx);
        throwIfExecutionAborted();
        return slide;
    }
    if (process.env.RS_HEROES_STOP === 'rockslide' || stop === 'rockslide') return reachEast();
    const { continueHeroesIceLair, heroesIceLairStep } = await import('./heroes-quest/ice-lair');
    const inLair = heroesIceLairStep(state);
    async function reachLair() {
        if (!inLair) {
            const slide = await reachEast();
            if (slide.next !== 'ice-lair') return slide;
        }
        const lair = await continueHeroesIceLair(ctx);
        throwIfExecutionAborted();
        return lair;
    }
    if (process.env.RS_HEROES_STOP === 'ice-lair' || stop === 'ice-lair') return reachLair();
    async function reachGloves() {
        const lair = await reachLair();
        if (lair.next !== 'ice-gloves') return lair;
        const { continueHeroesIceGloves } = await import('./heroes-quest-gloves');
        return continueHeroesIceGloves(ctx);
    }
    if (process.env.RS_HEROES_STOP === 'ice-gloves' || stop === 'ice-gloves') return reachGloves();

    // At the guild, resolve the first objective through the ice kit, even if
    // the journal reports banked gloves. Away from the guild a saved voyage
    // can resume directly. A life without gloves still needs the mountain.
    const p = state.player;
    const atGuild = p.level === 0 && Math.max(Math.abs(p.worldX - guild[0]), Math.abs(p.worldZ - guild[1])) <= 6;
    const side = heroesRockslideSide(state);
    const resume = !atGuild && !inLair && side !== 'east' && side !== 'crossing' &&
        state.questJournal?.[journal] === 'in-progress' && !state.inventory.some(i => i.id === 1583) &&
        /I obtained ice gloves from the Ice Queen/i.test(page);
    if (!resume) {
        const kit = await reachGloves();
        throwIfExecutionAborted();
        if (kit.next !== 'entrana') return kit;
    }
    const { continueHeroesEntrana } = await import('./heroes-quest/entrana');
    throwIfExecutionAborted();
    return continueHeroesEntrana(ctx);
}

export async function runHeroesIceRoute(ctx: QuestContext, page: string, stop = process.env.RS_HEROES_STOP) {
    const mountain = () => reachEntrana(ctx, page, stop);
    if (process.env.RS_HEROES_STOP === 'ice-kit' || stop === 'ice-kit') return mountain();
    if (process.env.RS_HEROES_STOP === 'rockslide' || stop === 'rockslide') return mountain();
    if (process.env.RS_HEROES_STOP === 'ice-lair' || stop === 'ice-lair') return mountain();
    if (process.env.RS_HEROES_STOP === 'ice-gloves' || stop === 'ice-gloves') return mountain();
    if (process.env.RS_HEROES_STOP === 'entrana' || stop === 'entrana') return mountain();

    const { continueHeroesFireFeather, onHeroesEntrana } = await import('./heroes-quest/fire-feather');
    const { continueHeroesSarimReturn, LostFireFeather, sarimReturnPosition } = await import('./heroes-quest/sarim-return');
    const initial = await freshHeroesState(ctx);
    const hasFeather = initial.inventory.some(i => i.id === 1583);
    if (!onHeroesEntrana(initial.player) &&
        !(hasFeather && (sarimReturnPosition(initial.player) || initial.player.level !== 0))) {
        const route = await reachEntrana(ctx, page, stop);
        throwIfExecutionAborted();
        // A mainland bank recovery has already bypassed the island.
        if (route.next === 'eel-kit') {
            if (stop === 'fire-feather') return route;
            await travel(ctx, 3048, 3234, 0);
        } else if (route.next !== 'fire-feather') return route;
    }
    for (;;) {
        const s = await freshHeroesState(ctx);
        if (initial.player.lifeId !== s.player.lifeId) throw new Error('Life changed on the fire feather route.');
        if (stop === 'fire-feather' || !s.inventory.some(i => i.id === 1583)) {
            const feather = await continueHeroesFireFeather(ctx);
            throwIfExecutionAborted();
            if (stop === 'fire-feather') return feather;
        }
        try {
            return await continueHeroesSarimReturn(ctx);
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof LostFireFeather)) throw error;
            const now = await freshHeroesState(ctx);
            if (now.player.lifeId !== s.player.lifeId || !onHeroesEntrana(now.player) ||
                now.inventory.some(i => i.id === 1583)) throw error;
            auditEvent('setback', 'heroes-sarim-feather-lost', { lifeId: now.player.lifeId,
                tick: now.tick, itemId: 1583, state: auditState(now) });
        }
    }
}

export async function runHeroesObjectives(ctx: QuestContext, page: string, stop = process.env.RS_HEROES_STOP) {
    const island = () => runHeroesIceRoute(ctx, page, stop);
    if (process.env.RS_HEROES_STOP === 'ice-kit' || stop === 'ice-kit') return island();
    if (process.env.RS_HEROES_STOP === 'rockslide' || stop === 'rockslide') return island();
    if (process.env.RS_HEROES_STOP === 'ice-lair' || stop === 'ice-lair') return island();
    if (process.env.RS_HEROES_STOP === 'ice-gloves' || stop === 'ice-gloves') return island();
    if (process.env.RS_HEROES_STOP === 'entrana' || stop === 'entrana') return island();
    if (process.env.RS_HEROES_STOP === 'fire-feather' || stop === 'fire-feather') return island();
    if (process.env.RS_HEROES_STOP === 'sarim-return' || stop === 'sarim-return') return island();
    const start = await freshHeroesState(ctx);
    const { sarimReturnPosition } = await import('./heroes-quest/sarim-return');
    const position = sarimReturnPosition(start.player);
    if (!start.inventory.some(i => i.id === 1583) || position === 'aboard' || position === 'entrana') {
        const result = await runHeroesIceRoute(ctx, page, stop);
        throwIfExecutionAborted();
        if (result.next !== 'eel-kit') return result;
    }
    const { continueHeroesEelRoute } = await import('./heroes-quest/eel-route');
    return continueHeroesEelRoute(ctx, stop);
}

export async function completeHeroesObjectives(ctx: QuestContext, page: string, stop = process.env.RS_HEROES_STOP) {
    const { heroesGangProgress } = await import('./heroes-quest/gang-journal');
    const stage = heroesGangProgress(page);
    const item = !stage || stage === 1 ? await runHeroesObjectives(ctx, page, stop) : undefined;
    throwIfExecutionAborted();
    // The bench enforces its final checkpoint on every life. Keep each return
    // explicit so the dependency analyzer can exclude later branches. A later
    // gang journal is not evidence that the requested item checkpoint ran.
    function atItem() {
        if (!item) throw new Error('Already past the requested Heroes’ Quest item stage ' + stop);
        return item;
    }
    if (process.env.RS_HEROES_STOP === 'ice-kit' || stop === 'ice-kit') return atItem();
    if (process.env.RS_HEROES_STOP === 'rockslide' || stop === 'rockslide') return atItem();
    if (process.env.RS_HEROES_STOP === 'ice-lair' || stop === 'ice-lair') return atItem();
    if (process.env.RS_HEROES_STOP === 'ice-gloves' || stop === 'ice-gloves') return atItem();
    if (process.env.RS_HEROES_STOP === 'entrana' || stop === 'entrana') return atItem();
    if (process.env.RS_HEROES_STOP === 'fire-feather' || stop === 'fire-feather') return atItem();
    if (process.env.RS_HEROES_STOP === 'sarim-return' || stop === 'sarim-return') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-kit' || stop === 'eel-kit') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-oil' || stop === 'eel-oil') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-rod' || stop === 'eel-rod') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-entry' || stop === 'eel-entry') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-jail' || stop === 'eel-jail') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-key' || stop === 'eel-key') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-gate' || stop === 'eel-gate') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-fish' || stop === 'eel-fish') return atItem();
    if (process.env.RS_HEROES_STOP === 'eel-cook' || stop === 'eel-cook') return atItem();
    if (item) {
        if (stop && !['phoenix', 'black-arm', 'gang'].includes(item.next)) return item;
        if (!['phoenix', 'black-arm', 'gang'].includes(item.next))
            throw new Error('Interrupted before the armband assignment at ' + item.next);
    }
    if ((stage !== 6 && stage !== 13) || (stage === 6 && stop === 'straven') ||
        (stage === 13 && stop === 'katrine')) {
        const { continueHeroesGang } = await import('./heroes-quest/gang-route');
        const boundary = await continueHeroesGang(ctx, page, stop);
        if (boundary) return boundary;
    }
    const { continueHeroesReward } = await import('./heroes-quest/reward');
    return continueHeroesReward(ctx, async missing => {
        throwIfExecutionAborted();
        if (missing === 'fire-feather') {
            await runHeroesIceRoute(ctx, await readResumedHeroesJournal(ctx), 'sarim-return');
        } else if (missing === 'eel-cook') {
            const { continueHeroesEelRoute } = await import('./heroes-quest/eel-route');
            await continueHeroesEelRoute(ctx, 'eel-cook');
        } else if (missing === 'straven') {
            await (await import('./heroes-quest/phoenix')).continueHeroesPhoenix(ctx, 'straven');
        } else {
            await (await import('./heroes-quest/black-arm')).continueHeroesBlackArm(ctx, 'katrine');
        }
    });
}

// Protect an exposed returning player before opening the quest journal.
async function protectBeforeJournal(ctx: QuestContext, lifeId: number) {
    if (process.env.RS_HEROES_STOP === 'accept') return;
    if (process.env.RS_HEROES_STOP === 'ice-kit') return;
    if (process.env.RS_HEROES_STOP === 'rockslide') return;
    const state = ctx.sdk.getState();
    if (visibleHeroesPlayer(state) && state.player.combat.inCombat &&
        state.equipment.some(item => item.slot === 5 && item.id === 1540)) {
        await (await import('./heroes-quest/eel-entry')).protectHeroesEelResume(ctx, lifeId);
    }
    await (await import('./heroes-quest/ice-lair')).protectHeroesCavernResume(ctx, lifeId);
}

async function runHeroes(ctx: QuestContext) {
    const { sdk } = ctx;
    const parent = executionContext.getStore();
    let previousLife: number | undefined;
    for (;;) {
        const result = await checkHeroesEntry(ctx);
        if (result.step === 'blocked') throw new Error('Heroes’ Quest requires ' + result.need);
        if (process.env.RS_HEROES_STOP === 'preflight') return;
        const current = sdk.getState();
        if (!visibleHeroesPlayer(current) || current.player.isDead || current.player.hp <= 0 || sdk.getStateAge() >= 2000) continue;
        const lifeId = current.player.lifeId;
        if (previousLife !== undefined) {
            if (lifeId === previousLife) continue;
            auditEvent('check', 'heroes-respawn', { previousLife, lifeId, state: auditState(current) });
        }
        const attempt = new AbortController();
        const died = new Error('Life changed during Heroes’ Quest');
        const cancel = () => attempt.abort(parent?.signal.reason);
        parent?.signal.addEventListener('abort', cancel, { once: true });
        const stop = sdk.onStateUpdate(state => {
            if (attempt.signal.aborted || !state.player || !state.inGame) return;
            if (state.player.isDead || state.player.lifeId !== lifeId) {
                previousLife = lifeId;
                auditEvent('setback', 'heroes-death', { lifeId, state: auditState(state) });
                attempt.abort(died);
            }
        });
        try {
            throwIfExecutionAborted();
            await executionContext.run({ ...parent, signal: attempt.signal }, async () => {
                if (result.step === 'complete') {
                    await (await import('./heroes-quest/reward')).continueHeroesReward(ctx);
                    return;
                }
                if (result.step === 'resume') await protectBeforeJournal(ctx, lifeId);
                const page = await accept(ctx);
                throwIfExecutionAborted();
                if (process.env.RS_HEROES_STOP === 'accept') return;
                await completeHeroesObjectives(ctx, page);
                throwIfExecutionAborted();
            });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            if (attempt.signal.reason !== died) throw error;
            questPhase('heroes-recover-life', 'Waiting for a new life before resuming Heroes’ Quest');
        } finally {
            stop();
            parent?.signal.removeEventListener('abort', cancel);
        }
    }
}

if (import.meta.main) {
    const run = await runScript(runHeroes, { printState: false });
    if (!run.success) {
        auditEvent('failure', 'heroes-exit', { message: run.error?.message, state: run.finalState && auditState(run.finalState) });
        process.exitCode = 1;
    }
}
