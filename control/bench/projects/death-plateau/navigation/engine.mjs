// Private world only. Observe native path progress independently of the SDK clock.
await import('../../../dt_terminal.mjs');
const { RS_BENCH_TERMINAL_ACTOR: actor, RS_BENCH_PLATEAU_NAV: mode } = process.env;
if (!['clean', 'north-miss'].includes(mode)) throw Error('Unknown north-door mode');
const src = process.cwd() + '/src';
const { default: world } = await import(src + '/engine/World');
const { canTravel } = await import(src + '/engine/GameMap');
const { default: protocol } = await import(src + '/network/game/client/ClientGameProt');
const { default: handlers } = await import(src + '/network/game/client/ClientGameProtRepository');
const handler = handlers.getHandler(protocol.OPLOC1);
const native = handler.handle;
const players = world.processPlayers;
let tracked, heldAt, released = false, landed = false, outside = false, stile = false;
const hut = ({ x, z }) => (z === 3554 && x >= 2819 && x <= 2821) ||
    ((z === 3555 || z === 3556) && x >= 2819 && x <= 2822) ||
    (z === 3557 && x >= 2820 && x <= 2821);
function eligible(p) {
    return world.getTotalPlayers() === 1 && world.getPlayerByUsername(actor) === p &&
        p.level === 0 && p.getVar(314) === 10 && p.getVar(316) === 51200 && p.invTotal(93, 3104) === 1;
}

function record(phase, detail = {}) {
    const p = tracked;
    console.log('PLATEAU_NAV ' + JSON.stringify({ phase, mode, tick: world.currentTick,
        tile: [p.x, p.z, p.level], stage: p.getVar(314), path: p.getVar(315), bits: p.getVar(316),
        map: p.invTotal(93, 3104), ...detail }));
}

function finish(phase) {
    record(phase);
    handler.handle = native;
    world.processPlayers = players;
}

handler.handle = function (message, p) {
    const { x, z, loc, op } = message;
    if (op !== 1 || loc !== 3746 || x !== 2820 || z !== 3557 || !eligible(p) ||
        p.getVar(315) !== 7 || (tracked && p !== tracked)) return native.call(this, message, p);
    if (landed) {
        const accepted = native.call(this, message, p);
        record('later-door', { accepted });
        return accepted;
    }
    if (released || !hut(p) || p.delayed || !world.getLoc(x, z, 0, loc)) {
        if (tracked) finish('invalid');
        return native.call(this, message, p);
    }
    tracked = p;
    const detail = { target: [x, z, loc, op],
        direct: canTravel(0, x, z, 0, 1, p.width, p.blockWalkFlag(), p.getCollisionStrategy()) };
    if (mode === 'north-miss' && heldAt === undefined) {
        // Let OpLocHandler perform its own validations and return its actual
        // acceptance. Suppress only scheduling the first north-door interaction.
        const original = p.setInteraction;
        let suppressed = 0;
        p.setInteraction = function (source, target, ...args) {
            if (target.type === loc && target.x === x && target.z === z) {
                suppressed++;
                return;
            }
            return original.call(this, source, target, ...args);
        };
        let accepted;
        try {
            accepted = native.call(this, message, p);
        } finally {
            p.setInteraction = original;
        }
        heldAt = world.currentTick;
        record('miss', { ...detail, accepted, suppressed });
        return accepted;
    }
    const accepted = native.call(this, message, p);
    released = true;
    record(mode === 'clean' ? 'native' : 'retry', { ...detail, accepted });
    return accepted;
};

world.processPlayers = function () {
    players.call(this);
    const p = tracked;
    if (!p) return;
    if (!eligible(p)) return finish('invalid');
    if (stile && p.getVar(315) === 8) return finish('scouted');
    if (p.getVar(315) !== 7 || (!released && !hut(p))) return finish('invalid');
    if (stile) return;
    if (!outside && p.z >= 3558) {
        if (!released || p.x !== 2820 || p.z !== 3558) return finish('invalid');
        record(landed ? 're-exit' : 'landed');
        outside = landed = true;
    } else if (outside && hut(p)) {
        outside = false;
        record('recross');
    }
    if (p.z >= 3564) {
        if (!outside || p.x !== 2817 || p.z !== 3564) return finish('invalid');
        record('stile');
        stile = true;
    }
};
