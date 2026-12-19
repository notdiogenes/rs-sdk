// Standalone diagnostics on a single disposable loopback world. Hold actual
// observations or a method return, never manufacture a game or inventory frame.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BotAction, InventoryItem } from '../../../../sdk/types';
import type { BotSDK } from '../../../../sdk/index';

type Observation = Parameters<BotSDK['waitForCondition']>;

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP: step, RS_LATE_EFFECT: log,
    RS_FALADOR_PRODUCT: product, RS_PLANNED } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !log || RS_PLANNED === '1' ||
    !['steel','cast','deposit'].includes(step ?? '') || !['steel','cannonballs'].includes(product ?? '')) {
    throw Error('Use only from the disposable Falador late-effect probe');
}
const sdk = (await import(resolve('sdk/index.ts'))).BotSDK.prototype;
const actions = (await import(resolve('sdk/actions.ts'))).BotActions.prototype;
const output = product === 'steel' ? 2353 : 2;

function counts(items: { id: number; count: number }[]) {
    const bag: Record<number, number> = {};
    for (const item of items) bag[item.id] = (bag[item.id] ?? 0) + item.count;
    return bag;
}
function record(event: string, client: any, extra = {}) {
    const s = client.getState();
    appendFileSync(log!, JSON.stringify({event, tick: s.tick, life: s.player.lifeId,
        tile: [s.player.worldX, s.player.worldZ, s.player.level], age: client.getStateAge(),
        bag: counts(s.inventory), bank: s.bank.isOpen ? counts(s.bank.items) : null,
        xp: s.skills.find((row: { name: string }) => row.name === 'Smithing')?.experience, ...extra}) + '\n');
}

let injected = false;
if (step === 'deposit') {
    const original = actions.depositItem;
    actions.depositItem = async function (item: InventoryItem | string | RegExp, amount?: number) {
        if (injected || typeof item === 'string' || item instanceof RegExp || item.id !== output) return original.call(this, item, amount);
        injected = true;
        const before = this.sdk.getState();
        const prior = counts(before.bank.items)[output] ?? 0;
        const held = counts(before.inventory)[output];
        record('dispatch', this.sdk, { itemId: output, held });
        const receipt = await original.call(this, item, amount);
        if (!receipt.success || !held || receipt.amountDeposited !== held) throw Error('No full output transfer');
        await this.sdk.waitForCondition((s: typeof before) => s.player?.lifeId !== before.player.lifeId ||
            !s.bank.isOpen || s.tick > before.tick && !counts(s.inventory)[output] &&
            counts(s.bank.items)[output] === prior + held, Infinity);
        const after = this.sdk.getState();
        if (!after.bank.isOpen || after.player.lifeId !== before.player.lifeId) throw Error('Bank or player changed');
        record('lost-deposit-reply', this.sdk, { itemId: output, transferred: receipt.amountDeposited });
        throw Error('Action timed out');
    };
} else {
    const receive = sdk.handleMessage;
    const dispatch = sdk.dispatchAction;
    const observe = sdk.waitForCondition;
    let held: string[] | undefined;
    let release = false;
    sdk.handleMessage = function (data: string) {
        if (held && ['sdk_state','sdk_state_patch'].includes(JSON.parse(data).type)) {
            held.push(data);
            if (!release) return;
            const pending = held;
            held = undefined;
            // Keep the original patch chain and all server timestamps intact.
            for (const frame of pending) receive.call(this, frame);
            record('release', this, { frames: pending.length });
            return;
        }
        return receive.call(this, data);
    };
    sdk.dispatchAction = async function (action: BotAction) {
        if (!injected && action.type === 'useItemOnLoc' && action.locId === 2781) {
            injected = true;
            held = [];
            record('dispatch', this);
            const receipt = await dispatch.call(this, action);
            if (!receipt.success) throw Error('Furnace dispatch was rejected');
            record('acknowledged', this);
            return receipt;
        }
        return dispatch.call(this, action);
    };
    sdk.waitForCondition = async function (predicate: Observation[0], timeout: Observation[1], options: Observation[2]) {
        if (!held || release || !options?.expectedTimeout) return observe.call(this, predicate, timeout, options);
        const began = performance.now();
        try {
            return await observe.call(this, predicate, timeout, options);
        } catch (error) {
            if (error instanceof Error && error.message === 'waitForCondition timed out') {
                record('observation-expired', this, { timeout, frames: held.length, elapsed: Math.round(performance.now()-began) });
                release = true;
            }
            throw error;
        }
    };
}
