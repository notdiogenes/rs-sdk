// Displace the character upstairs by a real staircase interaction only after
// producing the output. The normal controller owns all recovery and banking.
const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '') || RS_BENCH_STOP !== 'deposit') {
    throw Error('Use only from the local Falador deposit bench');
}
const { BotActions } = await import(process.cwd() + '/sdk/actions.ts');
type TravelArgs = Parameters<import('../../../../sdk/actions').BotActions['travelTo']>;
const original = BotActions.prototype.travelTo;
let departed = false;
BotActions.prototype.travelTo = async function (destination: TravelArgs[0], options: TravelArgs[1]) {
    if (!departed && destination.x === 3012 && destination.z === 3355 && destination.level === 0) {
        departed = true;
        const sdk = this.sdk;
        const start = sdk.getState();
        if (start?.player?.level !== 0 || !start.inventory.some((item: { id: number }) => [2, 2353].includes(item.id)))
            throw Error('No outgoing product at the furnace');
        await this.dismissBlockingUI();
        // Conversion can still hold a short action lock. Wait for actual game
        // ticks on this life, then use the same travel recovery as the task.
        // A loc interaction uses a two-tile approach; forcing one tile can
        // reject a legal arrival while the next movement is still settling.
        const settled = await sdk.waitForCondition(s => s.player?.lifeId !== start.player.lifeId ||
            s.player?.isDead || s.tick >= start.tick + 4, Infinity);
        if (!settled.player || settled.player.isDead || settled.player.lifeId !== start.player.lifeId)
            throw Error('Original life lost before upstairs stimulus');
        const approach = await original.call(this, { x: 2971, z: 3370, level: 0 }, { tolerance: 2 });
        if (!approach.success) throw Error('Could not approach the upstairs stimulus: ' + approach.message);
        await this.dismissBlockingUI();
        const upstairs = await sdk.interactUntil(() => {
            const now = sdk.getState();
            const stair = now?.nearbyLocs.find(loc => loc.x === 2971 && loc.z === 3370 && loc.id === 1722 &&
                loc.optionsWithIndex.some(option => option.opIndex === 1 && /climb-up/i.test(option.text)));
            if (!stair || now?.player?.lifeId !== start.player.lifeId || now.player.level !== 0)
                throw Error('Upstairs stimulus no longer available on the original life');
            return sdk.sendInteractLoc(stair.x, stair.z, stair.id, 1);
        }, s => s.player?.level === 1 && s.player.lifeId === start.player.lifeId);
        const p = upstairs.player;
        if (!p || p.level !== 1 || p.lifeId !== start.player.lifeId) throw Error('No upstairs landing');
        console.log('FALADOR_UPSTAIRS ' + JSON.stringify({ tick: upstairs.tick, tile: [p.worldX, p.worldZ, p.level],
            life: p.lifeId, inventory: upstairs.inventory.map(({ id, count }: { id: number; count: number }) => ({ id, count })) }));
    }
    return original.call(this, destination, options);
};
