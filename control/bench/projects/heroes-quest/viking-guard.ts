// Loaded only by viking_guard.py's private copy of the meal engine preload.
const { HEROES_MEAL_ACTOR: actor, HEROES_MEAL_WORLD: config, LOGIN_SERVER, NODE_PROFILE } = process.env;
const fixture = JSON.parse(config ?? '{}');
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || fixture.guardPull !== true ||
    fixture.stallRoll?.loc !== 4277 || fixture.stallRoll?.raw !== 377) {
    throw new Error('Expected the private Viking guard diagnostic');
}

const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');
const { default: NpcType } = await import(engine + '/cache/config/NpcType');
const { default: Npc } = await import(engine + '/engine/entity/Npc');
const { EntityLifeCycle } = await import(engine + '/engine/entity/EntityLifeCycle');
const { default: ScriptRunner } = await import(engine + '/engine/script/ScriptRunner');
const { ScriptOpcode } = await import(engine + '/engine/script/ScriptOpcode');
const handlers = ScriptRunner.HANDLERS;
const { NPC_HUNTALL: hunt, NPC_SAY: say } = ScriptOpcode;
const nativeHunt = handlers[hunt], nativeSay = handlers[say];
type State = {
    script: { name: string };
    _activePlayer: { username: string } | null;
    _activeLoc: { type: number; x: number; z: number; level: number } | null;
    _activeNpc: { type: number; nid: number; isActive: boolean } | null;
    stringStack: (string | null)[];
    ssp: number;
};
let guard: State['_activeNpc'] = null;

let attempt = 0;
const guardCheck = '[proc,stealing_check_for_guard]';
const ownerCheck = '[proc,stealing_check_for_owner]';

function atStall(state: State) {
    const loc = state._activeLoc;
    return state._activePlayer?.username === actor &&
        loc?.type === 4277 && loc.x === 2638 && loc.z === 3672 && loc.level === 0;
}

function log(event: string, data: object) {
    console.log('[heroes-meals] ' + JSON.stringify({ name: 'heroes-meal-engine', event, tick: World.currentTick, ...data }));
}

// Spawn only after the first real interaction reaches the native visibility check.
// Do not replace its iterator, guard speech, retaliation, or return value.
handlers[hunt] = (state: State) => {
    if (state.script.name !== guardCheck || !atStall(state)) return nativeHunt(state);
    const player = World.getPlayerByUsername(actor);
    if (World.getTotalPlayers() !== 1 || !player || player !== state._activePlayer ||
        player.getVar(188) !== 1 || player.getVar(101) < 55 ||
        player.x !== 2637 || player.z !== 3672 || player.level !== 0) {
        throw new Error('Unexpected actor or Rellekka stand');
    }
    const fish = [331, 359, 377].map(id => player.invTotal(InvType.getId('inv'), id));
    attempt++;
    if (!guard) {
        const type = NpcType.get(1317);
        const npc = new Npc(0, 2637, 3671, type.size, type.size, EntityLifeCycle.DESPAWN,
            World.getNextNid(), type.id, type.blockwalk);
        World.addNpc(npc, 2);
        guard = npc;
        log('viking-pull', { attempt, guard: npc.nid, expired: !npc.isActive, fish });
    } else {
        // Keep observing every native hunt through the final pull in this disposable engine.
        log('viking-pull', { attempt, expired: !guard.isActive, fish });
    }
    return nativeHunt(state);
};

handlers[say] = (state: State) => {
    const npc = state._activeNpc;
    const role = state.script.name === guardCheck ? 'guard' : state.script.name === ownerCheck ? 'owner' : null;
    if (guard && npc && role && atStall(state) &&
        state.stringStack[state.ssp - 1] === 'Hey! Get your hands off there!') {
        const result = nativeSay(state);
        log('viking-caught', { attempt, guard: npc.nid, npc: npc.type, role, injected: npc === guard });
        return result;
    }
    return nativeSay(state);
};
export {};
