// Reproduce the observed NPC position beside the bed in a private lockstep world.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_CELL_ACTOR: actor } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(actor ?? '') || !process.env.RS_BENCH_SIM) throw Error('Expected a disposable world');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: NpcType } = await import(src + '/cache/config/NpcType');
const cycle = World.cycle;
let positioned = false;
World.cycle = function () {
    const player = World.getPlayerByUsername(actor);
    if (!positioned && player && World.getTotalPlayers() === 1 && player.getVar(302) === 6) {
        const npc = Array.from(World.npcs).find(n => n.type === 1048 && n.level === 2);
        if (!npc) throw Error('Expected Drezel in the temple');
        NpcType.get(1048).defaultmode = 0;
        npc.targetOp = 0;
        npc.clearWaypoints();
        npc.teleJump(3416, 3491, 2);
        positioned = true;
        console.log('PRIEST_CELL ' + JSON.stringify({ tick: World.currentTick, npc: [npc.x, npc.z, npc.level] }));
    }
    return cycle.call(this);
};
