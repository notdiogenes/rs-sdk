import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { joeInJail } from './prince-ali-jail';
import { collectPrinceSupply, princeAliBeer } from './prince-ali-supplies';
import { continueDialog, journalText, questPhase, type QuestContext, type QuestStepSupplies } from './shared';

export const princeAliJournal = 7342;
export const princeAliTitle = /^(?:prince ali rescue|the rescue of prince ali)$/i;
export const princeAliGuardReady = /deal with the Guard/i;
export const princeAliGuardDrunk = /by getting him drunk|deal with Lady Keli|I can now free Prince Ali/i;

export async function distractJoe(ctx: QuestContext, bank: QuestStepSupplies, approach: () => Promise<void>,
    retreat: () => Promise<void>, restoreGuardStage: () => Promise<void>) {
    const { bot, sdk } = ctx;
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
                if (princeAliGuardDrunk.test(text) || !princeAliGuardReady.test(text)) return text;
                if (!verifyTransfer || read > 1) return text;
                auditEvent('setback', 'prince-ali-joe-journal-retry', {
                    severity: 'warning', read, beers: beers(), message: 'The journal still shows the guard after three beers left the backpack.',
                    after: auditFrame(sdk.getState()),
                });
            } catch (error) {
                throwIfExecutionAborted();
                problem = error;
                auditEvent('setback', 'prince-ali-joe-journal-retry', {
                    severity: 'warning', read, beers: beers(), message: error instanceof Error ? error.message : String(error),
                    after: auditFrame(sdk.getState()),
                });
                if (read < 3) await retreat();
            }
        }
        throw new Error('Could not confirm Joe’s handoff from the quest journal.', { cause: problem });
    };

    questPhase('prince-ali-joe', 'Distracting Joe with three beers');
    let journalPending = true;
    let verifyTransfer = false;
    for (let attempt = 1; ; attempt++) {
        throwIfExecutionAborted();
        let before = sdk.getState();
        let beerBefore = beers();
        let step = 'recover';
        let problem = '';
        let text = '';
        try {
            if (attempt > 1) {
                if (before?.player && !before.player.isDead) await sdk.waitForTicks(3);
                else await sdk.waitForCondition(state => !!state.player && !state.player.isDead, 12_000, { expectedTimeout: true });
                await retreat();
                throwIfExecutionAborted();
            }
            if (journalPending) {
                step = 'journal';
                text = await readHandoff(verifyTransfer);
                if (princeAliGuardDrunk.test(text)) {
                    auditEvent('milestone', 'prince-ali-joe-journal-confirmed', { attempt, beers: beers() });
                    return text;
                }
                if (!princeAliGuardReady.test(text)) {
                    step = 'restore-guard-stage';
                    auditEvent('setback', 'prince-ali-joe-guard-stage-regressed', {
                        severity: 'warning', attempt, beers: beers(), next: 'speak to Leela and reread journal',
                        after: auditFrame(sdk.getState()),
                    });
                    await restoreGuardStage();
                    text = await readHandoff(verifyTransfer);
                    if (princeAliGuardDrunk.test(text)) return text;
                    if (!princeAliGuardReady.test(text)) throw new Error('Prince Ali’s journal is outside the guard stage.');
                }
                journalPending = false;
                verifyTransfer = false;
            }

            step = 'resupply';
            await collectPrinceSupply(ctx, 'beer', bank);
            step = 'isolate';
            await approach();
            const ready = requireState();
            before = ready;
            beerBefore = beers();
            const beer = sdk.getInventory().find(item => item.id === princeAliBeer.id);
            if (!beer || beerBefore < princeAliBeer.count) throw new Error('Beer was lost before reaching Joe.');
            const target = ready.nearbyNpcs.find(joeInJail);
            if (!target) throw new Error('Joe did not become reachable at the jail.');
            step = 'handoff';
            journalPending = true;
            try {
                const offer = await bot.useItemOnNpc(beer, target);
                if (!offer.success && !sdk.getDialog()?.isOpen) throw new Error(offer.message);
                await continueDialog(ctx);
            } catch (error) {
                throwIfExecutionAborted();
                problem = error instanceof Error ? error.message : String(error);
            }
            verifyTransfer = beerBefore - beers() >= princeAliBeer.count;
            if (!problem) step = 'journal';
            const observed = await readHandoff(verifyTransfer);
            text = observed;
            journalPending = !princeAliGuardReady.test(text) && !princeAliGuardDrunk.test(text);
        } catch (error) {
            throwIfExecutionAborted();
            problem = error instanceof Error ? error.message : String(error);
        }

        const after = sdk.getState();
        const beerAfter = beers();
        const committed = princeAliGuardDrunk.test(text);
        const hitDuringAttempt = (after?.player?.combat.lastDamageTick ?? -1) >
            (before?.player?.combat.lastDamageTick ?? -1);
        const message = problem || (hitDuringAttempt ? 'guard combat interrupted the handoff' :
            beerAfter < beerBefore ? 'only part of the beer was transferred' : 'journal stayed at the guard stage');
        const journal = journalPending ? 'unconfirmed' : 'guard-ready';
        auditEvent('check', 'prince-ali-joe-handoff', {
            attempt, outcome: committed ? 'complete' : 'failed',
            journal: committed ? 'guard-drunk' : journal, beerBefore, beerAfter,
            hitDuringAttempt, ...(committed ? {} : { step, message }),
            before: auditFrame(before), after: auditFrame(after),
        });
        if (committed) return text;
        auditEvent('setback', 'prince-ali-joe-recovery-warning', {
            severity: 'warning', attempt, step, message, beerBefore, beerAfter, journal, hitDuringAttempt,
            next: journalPending ? 'recover and reread journal' : 'recover, resupply and isolate Joe',
            after: auditFrame(after),
        });
    }
}
