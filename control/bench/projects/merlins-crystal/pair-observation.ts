import { BotSDK } from '../../../../sdk';
import { auditEvent, auditPrefix } from '../../../../sdk/audit-trace';

export const pairHandoff = process.env.RS_MERLINS_PAIR_HANDOFF;
export let observedHandoff = false;

const snapshots: Record<string, string> = {
    prepare: 'merlins-crystal-pair-prepared',
    start: 'merlins-crystal-pair-accepted',
    gawain: 'merlins-crystal-pair-gawain',
    lancelot: 'merlins-crystal-pair-lancelot',
    'board-outbound': 'merlins-crystal-pair-boarded',
    'land-keep': 'merlins-crystal-pair-landed-keep',
    'reach-mordred': 'merlins-crystal-pair-reached-mordred',
    'spare-mordred': 'merlins-crystal-pair-spared-mordred',
    'leave-keep-door': 'merlins-crystal-pair-left-keep',
    'board-return': 'merlins-crystal-pair-boarded-return',
    'land-catherby': 'merlins-crystal-pair-landed-catherby',
    'collect-bat-bones': 'merlins-crystal-pair-collected-bones',
    'request-candle': 'merlins-crystal-pair-requested-candle',
    'collect-wax': 'merlins-crystal-pair-collected-wax',
    'trade-wax': 'merlins-crystal-pair-traded-wax',
    'light-candle': 'merlins-crystal-pair-lit-candle',
    'request-excalibur': 'merlins-crystal-pair-requested-excalibur',
    'climb-jeweller': 'merlins-crystal-pair-climbed-jeweller',
    'give-bread': 'merlins-crystal-pair-exchanged-bread',
    'read-altar': 'merlins-crystal-pair-read-altar',
    'bind-thrantax': 'merlins-crystal-pair-bound-thrantax',
    'free-merlin': 'merlins-crystal-pair-freed-merlin',
};
const snapshot = pairHandoff && snapshots[pairHandoff];

if (snapshot) {
    let client: BotSDK | undefined;
    const getState = BotSDK.prototype.getState;
    BotSDK.prototype.getState = function () {
        client = this;
        return getState.call(this);
    };

    const log = console.log.bind(console);
    console.log = (...args: unknown[]) => {
        const [line] = args;
        if (typeof line === 'string' && line.startsWith(auditPrefix)) {
            const event = JSON.parse(line.slice(auditPrefix.length));
            if (event.kind === 'check' && event.name === 'merlins-crystal-handoff' && event.step === pairHandoff) {
                const state = client && getState.call(client);
                if (!state?.player || state.tick !== event.tick || state.revision !== event.evidence.state.revision) {
                    throw new Error(`The ${pairHandoff} handoff has no matching live state.`);
                }
                const { worldX, worldZ, level, lifeId, isDead, hp, respawnCount } = state.player;
                const { isOpen, isWaiting } = state.dialog;
                auditEvent('check', snapshot, {
                    tick: state.tick, revision: state.revision,
                    player: { worldX, worldZ, level, lifeId, isDead, hp, respawnCount },
                    dialog: { isOpen, isWaiting }, modalInterface: state.modalInterface,
                    inventory: state.inventory.map(({ id, name, count }) => ({ id, name, count })),
                    equipment: state.equipment.map(({ id, count, slot }) => ({ id, count, slot })),
                    nearbyNpcs: state.nearbyNpcs.filter(({ id }) => id === 247 || id === event.evidence.npcId)
                        .map(({ id, index }) => ({ id, index })),
                    questPoints: state.questPoints, questJournal: state.questJournal,
                    skills: state.skills.filter(skill => skill.name === 'Fletching')
                        .map(({ name, experience }) => ({ name, experience })),
                });
                observedHandoff = true;
            }
        }
        log(...args);
    };
}
