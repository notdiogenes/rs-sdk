// Same activity body for isolated workers and shared tasks.
import { closestNpc } from '../tasks/closest-npc';
import { BotSDK } from '../../sdk/index';
import { BotActions } from '../../sdk/actions';


type Channel = {
    env: Record<string, string | undefined>;
    send(message: object): boolean;
    subscribe(listener: (value: unknown) => void): () => void;
};

export async function runActivity(sdk: BotSDK, actions: BotActions, { env, send: notify, subscribe }: Channel) {
    const role = env.RS_BENCH_ROLE;
    if (!role || !/^ws:\/\/127\.0\.0\.1:\d+(?:\/gateway)?$/.test(env.GATEWAY_URL ?? '')) throw Error('Use active-fleet.ts');
    await sdk.waitForReady();
    const requiredSkills = ['attack', 'strength', 'defence', 'hitpoints'];
    const first = await sdk.waitForCondition(s => requiredSkills.every(name => s.skills.some(skill =>
        skill.name.toLowerCase() === name && skill.baseLevel === 99)), 15000).catch(error => {
        throw Error('Missing maxed melee baseline: ' + JSON.stringify(sdk.getState()?.skills), { cause: error });
    });
    const home = first.player!;
    const sustained = Number(env.RS_BENCH_DURATION || 0) > 0;
    const start = Promise.withResolvers<void>();
    subscribe((value) => {
        if (value === 'begin') start.resolve();
    });
    async function measure(action: string, run: () => Promise<{ success: boolean }>) {
        const startedAt = Date.now();
        const at = performance.now();
        const result = await run();
        notify({ action, startedAt, ok: result.success, ms: performance.now() - at });
        return result.success;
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
        if (sustained && (s.player?.isDead || s.player?.respawnCount !== home.respawnCount)) throw Error('Benchmark account died');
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
            if (fish && range && !s.bank.isOpen) await measure('useItemOnLoc', () => actions.useItemOnLoc(fish, range, { timeout: 3000 }));
            else if (sustained) {
                if (s.bank.isOpen) {
                    const used = s.inventory.find(i => i.id !== 383);
                    const stored = s.bank.items.find(i => i.id === 383);
                    if (used) await measure('depositCooked', () => actions.depositItem(used, -1));
                    else if (!fish && stored) await measure('withdrawRaw', () => actions.withdrawItem(stored, 26));
                    else await measure('closeBank', () => actions.closeBank());
                } else if (!fish) {
                    if (Math.max(Math.abs(s.player!.worldX - 2586), Math.abs(s.player!.worldZ - 3419)) > 3)
                        await measure('walkBank', () => actions.walkTo(2586, 3419, 3));
                    else await measure('openBank', () => actions.openBank());
                } else await measure('walkRange', () => actions.walkTo(home.worldX, home.worldZ, 0));
            }
        } else if (role === 'fish') {
            const npc = s.nearbyNpcs.find((n) => n.id === 313 && n.optionsWithIndex.some((o) => /harpoon/i.test(o.text)));
            const option = npc?.optionsWithIndex.find((o) => /harpoon/i.test(o.text));
            const caught = s.inventory.find(i => i.id !== 311);
            if (sustained && s.inventory.length >= 24 && caught) await measure('dropFish', () => sdk.sendDropItem(caught.slot));
            else if (npc && option) await measure('sendInteractNpc', () => sdk.sendInteractNpc(npc.index, option.opIndex));
        } else {
            const hero = closestNpc(s.nearbyNpcs, /^hero$/i, /pickpocket/i, false, npc => npc.id === 21);
            const food = s.inventory.find(i => i.id === 385);
            if (sustained && s.bank.isOpen) {
                const item = s.inventory.find(i => i.id !== 385);
                const stored = s.bank.items.find(i => i.id === 385);
                if (item) await measure('depositLoot', () => actions.depositItem(item, -1));
                else if (!food && stored) await measure('withdrawFood', () => actions.withdrawItem(stored, 26));
                else await measure('closeBank', () => actions.closeBank());
            } else if (sustained && food && s.player!.hp < 65) await measure('eatFood', () => actions.eatFood(food));
            else if (sustained && !food) {
                if (Math.max(Math.abs(s.player!.worldX - 2656), Math.abs(s.player!.worldZ - 3283)) > 3)
                    await measure('walkBank', () => actions.walkTo(2656, 3283, 3));
                else await measure('openBank', () => actions.openBank());
            } else if (hero) await measure('pickpocketNpc', () => actions.pickpocketNpc(hero));
            else if (sustained) await measure('returnToHero', () => actions.walkTo(home.worldX, home.worldZ, 2));
        }
        await sdk.waitForTicks(role === 'fish' ? 16 : 2);
    }
}

if (import.meta.main) {
    const env = process.env;
    if (!env.RS_BENCH_ROLE || !/^ws:\/\/127\.0\.0\.1:\d+(?:\/gateway)?$/.test(env.GATEWAY_URL ?? '')) throw Error('Use active-fleet.ts');
    const sdk = new BotSDK({
        botUsername: env.BOT_USERNAME!, password: env.PASSWORD!, gatewayUrl: env.GATEWAY_URL,
        autoReconnect: false, autoLaunchBrowser: false,
    });
    await sdk.connect();
    await runActivity(sdk, new BotActions(sdk), {
        env, send: value => process.send?.(value) ?? false,
        subscribe(listener) {
            process.on('message', listener);
            return () => process.off('message', listener);
        },
    });
}
