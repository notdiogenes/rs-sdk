import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { collectPrinceSupply, princeAliBeer } from './prince-ali-supplies';
import { journalText, questPhase, talk, type QuestContext, type QuestStepSupplies } from './shared';

export const princeAliJournal = 7342;
export const princeAliTitle = /^(?:prince ali rescue|the rescue of prince ali)$/i;
export const princeAliGuardReady = /deal with the Guard/i;
export const princeAliGuardDrunk = /by getting him drunk|deal with Lady Keli|I can now free Prince Ali/i;

const joe = /^joe$/i;
const maxAttempts = 4;
const quietTicks = 3;

export async function distractJoe(ctx: QuestContext, bank: QuestStepSupplies, approach: () => Promise<void>,
    retreat: () => Promise<void>) {
    const { sdk } = ctx;
    const beers = () => sdk.getInventory()
        .filter(item => item.id === princeAliBeer.id).reduce((sum, item) => sum + item.count, 0);
    const requireState = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player) throw new Error('Player state is unavailable during Joe’s handoff.');
        return state;
    };
    const readHandoff = async (verifyTransfer = false) => {
        let problem: unknown;
        for (let read = 1; read <= 3; read++) {
            try {
                const text = await journalText(ctx, princeAliJournal, princeAliTitle);
                if (princeAliGuardDrunk.test(text)) return text;
                if (!princeAliGuardReady.test(text)) throw new Error('Prince Ali’s journal is outside the guard stage.');
                if (!verifyTransfer || read > 1) return text;
                auditEvent('setback', 'prince-ali-joe-journal-retry', {
                    read, beers: beers(), message: 'The journal still shows the guard after three beers left the backpack.',
                    after: auditFrame(sdk.getState()),
                });
            } catch (error) {
                const state = requireState();
                problem = error;
                auditEvent('setback', 'prince-ali-joe-journal-retry', {
                    read, beers: beers(), message: error instanceof Error ? error.message : String(error),
                    after: auditFrame(state),
                });
                if (read < 3) await retreat();
            }
        }
        throw new Error('Could not confirm Joe’s handoff from the quest journal.', { cause: problem });
    };

    let text = await readHandoff();
    if (princeAliGuardDrunk.test(text)) return text;
    questPhase('prince-ali-joe', 'Distracting Joe with three beers');
    let lastProblem = 'journal stayed at the guard stage';
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (attempt > 1) await retreat();

        await collectPrinceSupply(ctx, 'beer', bank);
        let before = requireState();
        let beerBefore = beers();
        let problem = '';
        try {
            await approach();
            before = requireState();
            // A combat flag can outlast the hit that closed a dialogue. Look for a short quiet window at Joe.
            await sdk.waitForCondition(state => {
                const player = state.player;
                const hit = player?.combat.lastDamageTick ?? -1;
                return !!player && player.level === 0 && !player.isDead &&
                    state.nearbyNpcs.some(npc => joe.test(npc.name) && npc.reachable !== false) &&
                    (hit < 0 || state.tick - hit >= quietTicks);
            }, 6_000, { expectedTimeout: true }).catch(error => {
                const state = requireState();
                if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
                if (!state.nearbyNpcs.some(npc => joe.test(npc.name) && npc.reachable !== false)) {
                    throw new Error('Joe did not become reachable at the jail.');
                }
                throw new Error('Jail guards kept interrupting the approach to Joe.');
            });
            beerBefore = beers();
            if (beerBefore < princeAliBeer.count) throw new Error('Beer was lost before reaching Joe.');
            await talk(ctx, joe, [/i have some beer here, fancy one/i]);
        } catch (error) {
            requireState();
            problem = error instanceof Error ? error.message : String(error);
        }

        text = await readHandoff(beerBefore - beers() >= princeAliBeer.count);
        const after = requireState();
        const beerAfter = beers();
        const committed = princeAliGuardDrunk.test(text);
        const hitDuringAttempt = (after.player?.combat.lastDamageTick ?? -1) >
            (before.player?.combat.lastDamageTick ?? -1);
        lastProblem = problem || (hitDuringAttempt ? 'guard combat interrupted the handoff' :
            beerAfter < beerBefore ? 'only part of the beer was transferred' : 'journal stayed at the guard stage');
        auditEvent('check', 'prince-ali-joe-handoff', {
            attempt, outcome: committed ? 'complete' : 'failed',
            journal: committed ? 'guard-drunk' : 'guard-ready', beerBefore, beerAfter,
            hitDuringAttempt, ...(committed ? {} : { message: lastProblem }),
            before: auditFrame(before), after: auditFrame(after),
        });
        if (committed) return text;
    }

    throw new Error(`Joe’s beer handoff stalled after ${maxAttempts} attempts: ${lastProblem} (${beers()} beers held).`);
}
