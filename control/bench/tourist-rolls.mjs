// A private engine may lose the rolls. It may never turn failure into success.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_TOURIST_ACTOR: actor } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || !process.env.RS_BENCH_SIM) {
    throw Error('Expected a disposable lockstep world');
}
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { ScriptOpcode } = await import(src + '/engine/script/ScriptOpcode');
const random = ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM];
const rolls = { smithing: 0, fletching: 0 };
ScriptRunner.HANDLERS[ScriptOpcode.STAT_RANDOM] = state => {
    // quest_desertrescue.rs2, experimental_anvil and make_prototype_dart.
    const player = state._activePlayer;
    if (player?.username !== actor) return random(state);
    const [skill, low, high] = state.intStack.slice(state.isp - 3, state.isp);
    const kind = skill === 13 && high === 245 ? 'smithing' : skill === 9 && high === 254 ? 'fletching' : null;
    random(state);
    if (!kind || low !== 61 || World.getTotalPlayers() !== 1 ||
        player.getVar(197) !== (kind === 'smithing' ? 13 : 14)) return;
    const attempt = ++rolls[kind];
    const original = state.popInt();
    const forced = attempt <= 13;
    state.pushInt(forced ? 0 : original);
    console.log('DT_ROLL ' + JSON.stringify({ kind, tick: World.currentTick, attempt, original, forced }));
};

// Record the real inventory changes independently of the controller audit.
const cycle = World.cycle;
let previous;
World.cycle = function () {
    const player = World.getPlayerByUsername(actor);
    if (player && World.getTotalPlayers() === 1) {
        const stock = { bars: player.invTotal(93, 2349), feathers: player.invTotal(93, 314),
            tips: player.invTotal(93, 1853), darts: player.invTotal(93, 1849) };
        if (!previous || Object.keys(stock).some(key => stock[key] !== previous[key])) {
            console.log('DT_STOCK ' + JSON.stringify({ tick: World.currentTick, ...stock }));
            previous = stock;
        }
    }
    return cycle.call(this);
};
