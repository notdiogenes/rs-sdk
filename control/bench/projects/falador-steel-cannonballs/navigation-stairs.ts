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
        const send = await sdk.sendInteractLoc(2971, 3370, 1722, 1);
        if (!send.success) throw Error('Failed to dispatch the upstairs stimulus');
        const upstairs = await sdk.waitForCondition((s: typeof start) =>
            s.player?.level === 1 || s.player?.lifeId !== start.player.lifeId ||
            s.opFeedback?.opRejectedCount > start.opFeedback?.opRejectedCount, Infinity);
        const p = upstairs.player;
        if (!p || p.level !== 1 || p.lifeId !== start.player.lifeId) throw Error('No upstairs landing');
        console.log('FALADOR_UPSTAIRS ' + JSON.stringify({ tick: upstairs.tick, tile: [p.worldX, p.worldZ, p.level],
            life: p.lifeId, inventory: upstairs.inventory.map(({ id, count }: { id: number; count: number }) => ({ id, count })) }));
    }
    return original.call(this, destination, options);
};
