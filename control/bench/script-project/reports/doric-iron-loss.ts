// Disposable world only. Take the first targeted iron rock at a tick boundary.
const { NODE_PROFILE: profile, LOGIN_SERVER: login, RS_BENCH_ACTOR: actor } = process.env;
if (!actor || !/^sp[a-f0-9]{9}$/.test(actor) || !/^sp[a-f0-9]{16}$/.test(profile ?? '') ||
    login !== 'false') throw Error('Expected a disposable local profile');
const { default: World } = await import(process.cwd() + '/src/engine/World');
const { miningResources } = await import(process.cwd() + '/tools/lockstep/resources');
const cycle = World.cycle;
let fired = false;
World.cycle = function () {
    if (!fired) {
        const player = World.getPlayerByUsername(actor);
        const loc = player?.target;
        if (loc && [2092, 2093].includes(loc.type) && loc.isActive && !loc.isChanged()) {
            const rock = loc.type;
            const stage = miningResources().get(rock);
            if (!stage) throw Error('No iron ore depletion rule');
            World.changeLoc(loc, stage.next, loc.shape, loc.angle, World.scaleByPlayerCount(stage.respawn));
            fired = true;
            console.log('IRON_LOSS ' + JSON.stringify({ tick: World.currentTick, rock,
                x: loc.x, z: loc.z, target: true, depleted: loc.type === stage.next }));
        }
    }
    return cycle.call(this);
};
