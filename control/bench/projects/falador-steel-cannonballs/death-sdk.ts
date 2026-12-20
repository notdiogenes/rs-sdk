// Observe the true Lite frames and the SDK's outgoing messages. Do not rewrite either.
import type { BotWorldState } from '../../../../sdk/types';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(process.env.BOT_USERNAME ?? '')) throw Error('Expected a local bench client');
const { BotSDK } = await import(process.cwd() + '/sdk/index.ts');
const prototype = BotSDK.prototype;
const original = prototype.send;
let hooked = false;
function record(state: BotWorldState, action?: string) {
    const p = state?.player;
    if (!p) {
        if (action) throw Error('Dispatch without player state');
        return;
    }
    const totals = (items: readonly { id: number; count: number }[]) => {
        const stock: Record<number, number> = {};
        for (const { id, count } of items) stock[id] = (stock[id] ?? 0) + count;
        return stock;
    };
    console.log('FALADOR_LIFE ' + JSON.stringify({ tick: state.tick, life: p.lifeId, dead: p.isDead, hp: p.hp,
        tile: [p.worldX, p.worldZ, p.level], bag: totals(state.inventory), worn: totals(state.equipment),
        bank: state.bank.isOpen ? totals(state.bank.items) : undefined, action }));
}
prototype.send = function (message: { type: string; action?: { type: string } }) {
    if (message.type === 'sdk_action' && message.action) {
        if (!hooked) {
            this.onStateUpdate((state: BotWorldState) => record(state));
            hooked = true;
        }
        record(this.getState(), message.action.type);
    }
    return original.call(this, message);
};
