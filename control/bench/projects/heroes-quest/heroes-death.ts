// Engine preload for a single disposable LocalGame. Interrupt the server's actual
// dialogue. Never move the player, change journal state or supply replacement kit.
const { HEROES_DEATH_ACTOR: actor, HEROES_DEATH_COUNT: count, HEROES_DEATH_SKULL: skull,
    NODE_PROFILE: profile, LOGIN_SERVER: login } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(profile ?? '') ||
    login !== 'false' || !/^[12]$/.test(count ?? '') || !/^[01]$/.test(skull ?? '0')) {
    throw new Error('Expected one isolated Heroes’ Quest bench account and one or two deaths.');
}

// Resolve the same World singleton as the engine even with separate engine and candidate checkouts.
const src = process.cwd() + '/src';
const { default: World } = await import(`${src}/engine/World`);
const { default: InvType } = await import(`${src}/cache/config/InvType`);
const { default: VarPlayerType } = await import(`${src}/cache/config/VarPlayerType`);
const { default: ScriptState } = await import(`${src}/engine/script/ScriptState`);
const { default: ScriptRunner } = await import(`${src}/engine/script/ScriptRunner`);
const { default: ScriptProvider } = await import(`${src}/engine/script/ScriptProvider`);

let attempt = 0;
let awaitingRespawn = false;
let awaitingReturn = false;
let originalPlayer: unknown;
const observe = setInterval(() => {
    const player = World.getPlayerByUsername(actor);
    if (!player) return;
    if (World.getTotalPlayers() > 1) throw new Error('C01 requires a private world.');
    if (World.getTotalPlayers() !== 1) return;
    originalPlayer ??= player;
    if (player !== originalPlayer) throw new Error('Player reloaded during C01 recovery.');
    const stage = player.getVar(188);
    const hp = () => player.levels[3];
    const items = (id: number) => player.getInventory(id).items.filter(Boolean);
    const trace = (event: string) => console.log('[heroes-death] ' + JSON.stringify({
        event, attempt, tick: World.currentTick, stage, qp: player.getVar(101), hp: hp(),
        x: player.x, z: player.z, level: player.level, npc: player.activeScript?._activeNpc?.type,
        script: player.activeScript?.script.name, skulled: player.getVar(78) > 0,
        inventory: items(InvType.INV), equipment: items(InvType.WORN),
    }));
    if (awaitingRespawn) {
        if (hp() === 0) return;
        // player/scripts/death.rs2 uses map_findsquare around 0_50_50_21_18.
        if (stage !== 0 || player.level !== 0 || Math.abs(player.x - 3221) > 2 || Math.abs(player.z - 3218) > 2) {
            throw new Error('Expected a living Lumbridge respawn before accepting the quest.');
        }
        trace('respawn');
        awaitingRespawn = false;
        awaitingReturn = true;
        return;
    }
    if (stage !== 0) {
        if (stage !== 1 || awaitingReturn || attempt !== Number(count)) {
            throw new Error('Quest advanced before all required dialogue interruptions and recoveries.');
        }
        trace('accepted');
        clearInterval(observe);
        return;
    }
    // chatnpc in speak_achietties pauses for the player to continue. The first
    // page on each visit proves the controller actually returned after death.
    const dialog = player.activeScript;
    if (dialog?.execution !== ScriptState.PAUSEBUTTON || dialog._activeNpc?.type !== 796 || hp() <= 0) return;
    if (awaitingReturn) {
        trace('return');
        awaitingReturn = false;
    }
    if (attempt >= Number(count)) return;
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death) throw new Error('This disposable engine lacks the death test procedure.');
    if (skull === '1') player.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    attempt++;
    trace('death');
    player.executeScript(ScriptRunner.init(death, player), false, true);
    if (hp() !== 0) throw new Error('Server death did not reduce HP to zero.');
    trace('zero-hp');
    awaitingRespawn = true;
}, 15);
observe.unref();
