import { auditEvent, auditFrame } from '../../../../sdk/audit-trace';
import { runScript } from '../../../../sdk/runner';

const knightId = 237;
const plane = Number(process.env.RS_MERLINS_JOURNAL_KNIGHT_PLANE ?? 1);

const run = await runScript(async ({ sdk }) => {
    const start = await sdk.waitForTicks(1);
    const knight = start.nearbyNpcs.filter(npc => npc.id === knightId && npc.reachable !== false && npc.hp !== 0)
        .sort((a, b) => a.distance - b.distance)[0];
    const attack = knight?.optionsWithIndex.find(option => /^attack$/i.test(option.text));
    if (!knight || !attack || start.player?.level !== plane) throw new Error('The fixture needs a reachable Knight on the starting floor.');
    const dispatched = await sdk.sendInteractNpc(knight.index, attack.opIndex);
    if (!dispatched.success) throw new Error(dispatched.message);
    const combat = await sdk.waitForCondition(state => state.player?.level === plane && state.player.combat.inCombat &&
        state.combatEvents.some(event => event.type === 'damage_taken' && event.sourceType === 'npc' &&
            event.sourceIndex === knight.index && event.tick >= start.tick), 12_000);
    auditEvent('check', 'merlins-crystal-knight-fixture-ready', {
        knightId, knightIndex: knight.index, state: auditFrame(combat),
    });
}, { printState: false });

if (!run.success) process.exitCode = 1;
