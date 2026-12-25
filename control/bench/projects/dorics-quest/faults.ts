// Only a private bench engine can load this fixture. The controller must
// discover all effects through normal play. Never edit the save on recovery.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_ACTOR: actor, RS_BENCH_FAULT: fault } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || !fault ||
    !['accept-twice','mine-death','pre-credit','post-credit','iron','drop','receipt'].includes(fault))
    throw Error('Expected a disposable Doric fixture');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const { miningResources } = await import(process.cwd() + '/tools/lockstep/resources');
const cycle = World.cycle;
let fired = 0;
World.cycle = function () {
    const player = World.getPlayerByUsername(actor);
    if (player && World.getTotalPlayers() === 1 && fired < (fault === 'accept-twice' ? 2 : 1)) {
        const stage = player.getVar(31);
        const loc = player.target;
        const ore = loc && [2092,2093].includes(loc.type) && loc.isActive && !loc.isChanged();
        const dialogue = player.activeScript && player.modalChat > 0;
        const paid = stage === 100 && player.invTotal(93, 995) === 180;
        const trigger = fault === 'iron' || fault === 'mine-death' ? ore :
            fault === 'post-credit' || fault === 'receipt' ? paid :
            dialogue && stage === (fault === 'pre-credit' ? 10 : 0);
        if (trigger) {
            const event = { fault, tick: World.currentTick, attempt: ++fired, stage,
                coins: player.invTotal(93, 995), tile: [player.x, player.z, player.level],
                modal: player.modalChat, rock: ore ? [loc.type,loc.x,loc.z] : undefined };
            if (fault === 'drop' || fault === 'receipt') {
                player.client.terminate();
            } else if (fault === 'iron') {
                const rule = miningResources().get(loc.type);
                if (!rule) throw Error('Missing iron rock');
                World.changeLoc(loc, rule.next, loc.shape, loc.angle, World.scaleByPlayerCount(rule.respawn));
                if (loc.type !== rule.next) throw Error('Depletion failed');
            } else {
                const death = ScriptProvider.getByName('[debugproc,death]');
                if (!death) throw Error('Missing death procedure');
                if (fault === 'mine-death' || fault === 'pre-credit')
                    player.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
                player.executeScript(ScriptRunner.init(death, player), false, true);
            }
            console.log('DORIC_FAULT ' + JSON.stringify(event));
        }
    }
    return cycle.call(this);
};
export {};
