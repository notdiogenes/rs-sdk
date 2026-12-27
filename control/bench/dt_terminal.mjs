// Observe only the private script-project engine. Do not change its clock.
const env = process.env;
const actor = env.RS_BENCH_TERMINAL_ACTOR;
const ports = [env.NODE_PORT, env.WEB_PORT, env.WEB_MANAGEMENT_PORT, env.HISCORES_WEB_PORT].map(Number);
if (env.LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(env.NODE_PROFILE ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || env.NODE_TICKRATE !== '400' ||
    ports.some(p => !Number.isInteger(p) || p < 1024 || p > 65535) || new Set(ports).size !== ports.length ||
    ports.join(',') !== env.RS_BENCH_TERMINAL_PORTS) throw Error('Expected a private 400 ms script-project world');

const { default: World } = await import(process.cwd() + '/src/engine/World');
let first;
const timer = setInterval(() => {
    if (!World.getPlayerByUsername(actor) || World.getTotalPlayers() !== 1) return;
    if (!first) first = { tick: World.currentTick, at: Date.now() };
    if (World.currentTick <= first.tick) return;
    clearInterval(timer);
    console.log('DT_CLOCK ' + JSON.stringify({ first: first.tick, tick: World.currentTick,
        elapsedMs: Date.now() - first.at, tickMs: World.tickRate, simulation: Boolean(env.RS_BENCH_SIM) }));
}, 15);
timer.unref();
