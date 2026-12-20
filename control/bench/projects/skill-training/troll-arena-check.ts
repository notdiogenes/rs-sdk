import { runScript } from '../../../../sdk/runner';
import { crossDadArenaExit } from '../../../tasks/quests/troll-stronghold';
import { equipQuestMeleeWeapon } from '../../../tasks/quests/quest-combat';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '')) throw Error('Local only');
const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    if (!await equipQuestMeleeWeapon(ctx)) throw Error('No claws equipped');
    const direct = await ctx.sdk.sendInteractLoc(2916,3629,3785);
    if (direct.success || direct.reason !== 'portal_unavailable') throw Error('Expected conservative gate: '+JSON.stringify(direct));
    await crossDadArenaExit(ctx);
    const state = ctx.sdk.getState()!;
    console.log('ARENA_PROOF', state.player?.worldX, state.player?.worldZ, state.questJournal?.[191], state.equipment.find(i => i.slot === 3)?.name);
    if (state.player?.worldZ !== 3629 || state.questJournal?.[191] !== 'in-progress') throw Error('Gate not confirmed');
}, { printState: false, timeout: 60000 });
process.exitCode = result.success ? 0 : 1;
