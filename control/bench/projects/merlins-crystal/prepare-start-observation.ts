import { BotSDK } from '../../../../sdk';
import { auditEvent, auditPrefix } from '../../../../sdk/audit-trace';
import type { BotWorldState } from '../../../../sdk/types';

export const prepareStartPair = process.env.RS_MERLINS_PREPARE_START === '1';
export let observedPreparation = false;

if (prepareStartPair) {
    let latest: BotWorldState | null = null;
    const getState = BotSDK.prototype.getState;
    BotSDK.prototype.getState = function () {
        latest = getState.call(this);
        return latest;
    };

    const log = console.log.bind(console);
    console.log = (...args: unknown[]) => {
        const [line] = args;
        if (typeof line === 'string' && line.startsWith(auditPrefix)) {
            const event = JSON.parse(line.slice(auditPrefix.length));
            if (event.kind === 'check' && event.name === 'merlins-crystal-handoff' && event.step === 'prepare') {
                const state = latest;
                if (!state?.player || state.tick !== event.tick || state.revision !== event.evidence.state.revision) {
                    throw new Error('The preparation handoff has no matching live state.');
                }
                const { worldX, worldZ, level, lifeId, isDead } = state.player;
                const { isOpen, isWaiting } = state.dialog;
                auditEvent('check', 'merlins-crystal-pair-prepared', {
                    tick: state.tick, revision: state.revision,
                    player: { worldX, worldZ, level, lifeId, isDead },
                    dialog: { isOpen, isWaiting }, modalInterface: state.modalInterface,
                    inventory: state.inventory.map(({ id, count }) => ({ id, count })),
                    equipment: state.equipment.map(({ id, count }) => ({ id, count })),
                    questPoints: state.questPoints, questJournal: state.questJournal,
                    skills: state.skills.filter(skill => skill.name === 'Fletching')
                        .map(({ name, experience }) => ({ name, experience })),
                });
                observedPreparation = true;
            }
        }
        log(...args);
    };
}
