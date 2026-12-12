// One disposable SDK worker per account. All destinations are local to the benchmark.
import { BotSDK } from '../../sdk/index';
import { BotActions } from '../../sdk/actions';

const role = process.env.RS_BENCH_ROLE;
if (!role || !/^ws:\/\/127\.0\.0\.1:\d+(?:\/gateway)?$/.test(process.env.GATEWAY_URL ?? '')) throw Error('Use active-fleet.ts');
const sdk = new BotSDK({
    botUsername: process.env.BOT_USERNAME!,
    password: process.env.PASSWORD!,
    gatewayUrl: process.env.GATEWAY_URL,
    autoReconnect: false,
    autoLaunchBrowser: false,
});
const actions = new BotActions(sdk);
const notify = (message: object) => process.send?.(message);
await sdk.connect();
const first = await sdk.waitForReady();
const home = first.player!;
const start = Promise.withResolvers<void>();
process.on('message', (value: unknown) => {
    if (value === 'begin') start.resolve();
});
async function measure(action: string, run: () => Promise<{ success: boolean }>) {
    const at = performance.now();
    const result = await run();
    notify({ action, ok: result.success, ms: performance.now() - at });
}
let last = first.tick;
sdk.onStateUpdate((s) => {
    if (s.tick > last) {
        last = s.tick;
        notify({
            tick: last,
            x: s.player?.worldX,
            z: s.player?.worldZ,
            bank: s.bank?.isOpen,
            items: s.inventory.map((i) => i.id + '/' + i.count).join(','),
            xp: s.skills.reduce((n, v) => n + v.experience, 0),
        });
    }
});
notify({ ready: true });
await start.promise;
let step = 0;
for (;;) {
    const s = sdk.getState()!;
    if (role === 'walk') {
        await measure('sendWalk', () => sdk.sendWalk(home.worldX + (++step % 2), home.worldZ, false));
    } else if (role === 'bank') {
        if (!s.bank.isOpen) await measure('openBank', () => actions.openBank(3000));
        else {
            const item = s.inventory.find((i) => i.id === 385);
            const stored = s.bank.items.find((i) => i.id === 385);
            if (item) await measure('sendBankDeposit', () => sdk.sendBankDeposit(item.slot, 1));
            else if (stored) await measure('sendBankWithdraw', () => sdk.sendBankWithdraw(stored.slot, 1));
        }
    } else if (role === 'cook') {
        const fish = s.inventory.find((i) => i.id === 383);
        const range = s.nearbyLocs.find((l) => l.id === 2728);
        if (fish && range) await measure('useItemOnLoc', () => actions.useItemOnLoc(fish, range, { timeout: 3000 }));
    } else if (role === 'fish') {
        const npc = s.nearbyNpcs.find((n) => n.id === 313 && n.optionsWithIndex.some((o) => /harpoon/i.test(o.text)));
        const option = npc?.optionsWithIndex.find((o) => /harpoon/i.test(o.text));
        if (npc && option) await measure('sendInteractNpc', () => sdk.sendInteractNpc(npc.index, option.opIndex));
    } else {
        const hero = s.nearbyNpcs.find((n) => n.id === 21);
        if (hero) await measure('pickpocketNpc', () => actions.pickpocketNpc(hero));
    }
    await sdk.waitForTicks(role === 'fish' ? 16 : 2);
}
