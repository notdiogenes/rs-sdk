// Isolated N02 stimulus. Let the real movement packet pass validation, then
// interrupt that route once. Every subsequent movement uses the unmodified path.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_ACTOR: actor } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor)) throw Error('Expected a disposable local world');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: Handler } = await import(src + '/network/game/client/handler/MoveClickHandler');
const move = Handler.prototype.handle;
let stalled = false;
type Move = { opClick: boolean; path: { x: number; z: number }[] };
type Walker = {
    username: string; x: number; z: number; level: number;
    userPath: number[]; clearWaypoints(): void;
};
Handler.prototype.handle = function (message: Move, player: Walker) {
    const accepted = move.call(this, message, player);
    if (!accepted || message.opClick || player.username !== actor) return accepted;
    if (World.getTotalPlayers() !== 1) throw Error('Unexpected extra player');
    const target = message.path.at(-1)!;
    if (target.x === player.x && target.z === player.z) return accepted;
    console.log('FALADOR_MOVE ' + JSON.stringify({ tick: World.currentTick, tile: [player.x, player.z, player.level],
        target: [target.x, target.z], result: stalled ? 'open' : 'interrupted' }));
    if (!stalled) {
        stalled = true;
        player.userPath = [];
        player.clearWaypoints();
    }
    return accepted;
};
