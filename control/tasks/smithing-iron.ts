import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import type { NearbyLoc } from '../../sdk/types';

export const ironOre = 440, ironBar = 2351;

// Match Player.getExpByLevel in the engine. XP exposed by the SDK is in whole points.
export function smithingXpForLevel(level: number) {
    let sum = 0;
    for (let i = 1; i < level; i++) sum += Math.floor(i + 300 * 2 ** (i / 10));
    return Math.floor(sum / 4);
}

/** One iron interaction. Ore can disappear without producing a bar or XP. */
export async function smeltIronOre({ bot, sdk }: ScriptContext, furnace: NearbyLoc) {
    const life = sdk.getState()?.player?.lifeId;
    const xp = () => {
        const skill = sdk.getSkill('Smithing');
        if (!skill) throw new Error('Missing Smithing XP for the furnace.');
        return skill.experience;
    };
    const count = (id: number) => countItems(sdk.getInventory(), id);
    await bot.dismissBlockingUI();
    const state = sdk.getState();
    if (!state?.player || state.player.lifeId !== life || state.player.isDead) throw new Error('Lost player before smelting iron.');
    const ore = sdk.getInventory().find(i => i.id === ironOre);
    if (!ore) throw new Error('No iron ore for the furnace.');
    if (count(453) >= 2) throw new Error('Bank coal before smelting iron to avoid making steel.');
    const before = count(ironOre), bars = count(ironBar), start = xp();
    const tick = state.tick;
    try {
        const result = await sdk.sendUseItemOnLoc(ore.slot, furnace.x, furnace.z, furnace.id);
        if (!result.success && result.reason !== 'timeout' && !/timed out|timeout/i.test(result.message)) {
            throw new Error(result.message);
        }
    } catch (error) {
        throwIfExecutionAborted();
        if (!(error instanceof Error) || !/timed out|timeout/i.test(error.message)) throw error;
    }
    const impure = () => sdk.getState()?.gameMessages?.some(message =>
        message.type === 0 && message.tick > tick && /ore is too impure/i.test(message.text));
    const consumed = () => count(ironOre) === before - 1;
    const success = () => count(ironBar) === bars + 1 && xp() > start;
    const lost = () => sdk.getState()?.player?.lifeId !== life || sdk.getState()?.player?.isDead;
    if (!consumed() || (!success() && !impure())) {
        await sdk.waitForCondition(() => !!lost() || consumed() && (success() || !!impure()), 12_000,
            { expectedTimeout: true }).catch(error => {
            throwIfExecutionAborted();
            if (error?.message !== 'waitForCondition timed out') throw error;
        });
    }
    if (lost()) throw new Error('Lost player while smelting iron.');
    // A missing reply is not an ore loss. Re-observe a new game tick before retrying.
    if (count(ironOre) === before && count(ironBar) === bars && xp() === start) {
        if (sdk.getState()?.tick === tick) await sdk.waitForTicks(1);
        if (lost()) throw new Error('Lost player while rechecking the furnace.');
        if (count(ironOre) === before && count(ironBar) === bars && xp() === start) {
            auditEvent('setback', 'smithing-iron-retry', { tick, before });
            return { outcome: 'retry', xp: 0 };
        }
    }
    const outcome = consumed() && success() ? 'bar' :
        consumed() && impure() && count(ironBar) === bars && xp() === start ? 'impure' : 'unconfirmed';
    auditEvent(outcome === 'bar' ? 'milestone' : 'setback', 'smithing-iron-smelt', {
        outcome, tick, before, remaining: count(ironOre), bars: count(ironBar) - bars, xp: xp() - start,
    });
    if (outcome === 'unconfirmed') throw new Error('Iron conversion did not confirm ore, bar and XP changes or an impure ore message.');
    return { outcome, xp: xp() - start };
}
