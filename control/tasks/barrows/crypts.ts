import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { care, fight } from './combat';
import { BROTHERS, progress, requireRestock, type BarrowsContext } from './context';

// Hill centres, landing tiles and the associated sarcophagus from barrows_crypts.rs2.
const crypts = [
    [3564, 3289, 3557, 9703, 6821], [3574, 3297, 3556, 9718, 6771],
    [3577, 3282, 3534, 9704, 6773], [3566, 3276, 3546, 9684, 6822],
    [3554, 3282, 3568, 9683, 6772], [3557, 3297, 3578, 9706, 6823],
] as const;

export function nextCrypt(kills: number, tunnel: number) {
    // Face Dharok first, then work around the hills. Save the tunnel for last.
    return [1, 2, 3, 4, 5, 0].find(i => i !== tunnel && !(kills & (1 << i))) ?? tunnel;
}

export function underground(ctx: BarrowsContext) {
    const p = ctx.sdk.getState()?.player;
    return !!p && p.worldX >= 3520 && p.worldX < 3584 && p.worldZ >= 9664 && p.worldZ < 9728;
}

export async function enterTunnels(ctx: BarrowsContext) {
    const { sdk, bot, log } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function player() {
        throwIfExecutionAborted();
        const s = sdk.getState(), p = s?.player;
        if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.lifeId !== life || sdk.getStateAge() > 10_000)
            throw Error('Lost the living player during the Barrows crypt route.');
        return p;
    }
    async function until(check: () => boolean, ticks: number) {
        for (let t = 0; t < ticks && !check(); t++) await sdk.waitForTicks(1);
        return check();
    }
    async function use(id: number, name: string) {
        const loc = (await sdk.scanNearbyLocs(20)).find(l => l.id === id && l.level === player().level);
        const op = loc?.optionsWithIndex.find(o => o.text.toLowerCase() === name);
        if (!loc || !op) return false;
        return (await sdk.sendInteractLoc(loc.x, loc.z, id, op.opIndex)).success;
    }
    async function leave(i: number) {
        await care(ctx);
        for (let attempt = 0; attempt < 3 && underground(ctx); attempt++) {
            await use(6702 + i, 'climb-up');
            if (await until(() => player().level === 0 && !underground(ctx), 20)) {
                await sdk.waitForTicks(2);
                return;
            }
        }
        requireRestock('Could not leave the crypt of ' + BROTHERS[i]);
    }
    async function dig(i: number) {
        const [x, z] = crypts[i]!;
        const approach = await bot.walkTo(x, z, 1);
        if (Math.max(Math.abs(player().worldX - x), Math.abs(player().worldZ - z)) > 1)
            requireRestock('Cannot reach the mound of ' + BROTHERS[i] + '. ' + approach.message);
        for (let attempt = 0; attempt < 3 && !underground(ctx); attempt++) {
            const spade = sdk.getInventory().find(item => item.id === 952);
            const op = spade?.optionsWithIndex.find(o => /^dig$/i.test(o.text));
            if (!spade || !op) requireRestock('Missing spade for Barrows.');
            await sdk.sendUseItem(spade.slot, op.opIndex);
            if (await until(() => player().level === 3 && underground(ctx), 10)) {
                await sdk.waitForTicks(2);
                log('crypt', { brother: BROTHERS[i], ...progress(ctx) });
                return;
            }
        }
        requireRestock('Could not enter the crypt of ' + BROTHERS[i]);
    }
    async function search(i: number) {
        let tunnel = progress(ctx).tunnel === i;
        let searched = false;
        await care(ctx, tunnel ? undefined : i);
        for (let t = 0; t < 60; t++) {
            if (player().level === 0 && underground(ctx)) return;
            if (progress(ctx).kills & (1 << i) && !tunnel) return;
            const state = sdk.getState()!;
            if (ctx.standalone && searched && state.dialog.isOpen) {
                const { options, text, allComponents, isWaiting } = state.dialog;
                const yes = options.find(o => /fearless/i.test(o.text));
                const no = options.find(o => /that looks scary/i.test(o.text));
                if (yes && no) {
                    const before = progress(ctx);
                    if ((before.tunnel >= 0 && before.tunnel !== i) || before.kills & (1 << i))
                        throw Error('Conflicting Barrows tunnel entrance.');
                    ctx.standalone.tunnel = i;
                    tunnel = true;
                    const ready = (before.kills | (1 << i)) === 63;
                    await sdk.sendClickDialog(ready ? yes.index : no.index);
                    if (!ready && await until(() => !sdk.getState()?.dialog.isOpen, 8)) return;
                } else if (!isWaiting && /hidden tunnel/i.test([text, ...allComponents?.map(c => c.text) ?? []].join(' '))) {
                    await sdk.sendClickDialog(0);
                }
                await sdk.waitForTicks(1);
                continue;
            }
            if (!ctx.standalone && tunnel && state.dialog.isOpen) {
                const yes = state.dialog.options.find(o => /fearless/i.test(o.text));
                if (yes) await sdk.sendClickDialog(yes.index);
                else if (!state.dialog.isWaiting && state.dialog.options.length <= 1) await sdk.sendClickDialog(0);
                await sdk.waitForTicks(2);
                continue;
            }
            if (!tunnel) {
                const npc = state.nearbyNpcs.find(n => n.id === 2025 + i && n.hp !== 0 &&
                    !state.nearbyPlayers.some(p => p.index + 32768 === n.targetIndex) &&
                    (n.distance <= 3 || n.targetIndex >= 32768));
                if (npc) return fight(ctx, npc, i);
            }
            if (t % 20 === 0) searched = await use(crypts[i]![4], 'search') || searched;
            await sdk.waitForTicks(1);
        }
        requireRestock('Sarcophagus did not confirm ' + BROTHERS[i] + (tunnel ? ' tunnel entry.' : ' spawn.'));
    }

    // On reattachment identify the crypt by its nearest staircase, even if
    // the player walked away from the landing tile during a fight.
    if (underground(ctx) && player().level === 3) {
        const stairs = (await sdk.scanNearbyLocs(20)).filter(l => l.id >= 6702 && l.id <= 6707 && l.level === 3)
            .sort((a, b) => a.distance - b.distance)[0];
        if (!stairs) requireRestock('Unable to identify current Barrows crypt.');
        const i = stairs.id - 6702;
        if (i !== progress(ctx).tunnel && !(progress(ctx).kills & (1 << i))) await search(i);
        if (player().level === 0 && underground(ctx)) return;
        await leave(i);
    }
    for (let step = 0; step < 7; step++) {
        if (underground(ctx) && player().level === 0) return;
        const before = progress(ctx);
        const i = nextCrypt(before.kills, before.tunnel);
        if (i < 0) requireRestock('Barrows has no current tunnel.');
        await dig(i);
        const [, , x, z] = crypts[i]!;
        if (player().worldX !== x || player().worldZ !== z || (!ctx.standalone && progress(ctx).tunnel < 0))
            requireRestock('Unexpected landing in the crypt of ' + BROTHERS[i]);
        const p = progress(ctx);
        // The first dig initializes the layout, so it may reveal the tunnel.
        if (p.tunnel !== i || (p.kills | (1 << i)) === 63) await search(i);
        if (player().level === 0 && underground(ctx)) return;
        await leave(i);
    }
    requireRestock('Could not find the Barrows tunnel after visiting all crypts.');
}
