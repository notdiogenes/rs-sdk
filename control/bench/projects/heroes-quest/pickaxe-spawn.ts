// Read-only observer. Only normal Lite pickups and the engine lifecycle can change this object.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_PICKAXE_ACTOR: actor, HEROES_PICKAXE_WORLD: config, HEROES_PICKAXE_DIR: dir,
    NODE_PROFILE, LOGIN_SERVER } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config || !dir) throw new Error('Expected an isolated pickaxe race.');
const { kind, x, z, level, itemId } = JSON.parse(config);
if (kind !== 'spawn-release' || ![1265,1267,1269].includes(itemId)) throw new Error('Invalid map trial.');
const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');
const { EntityLifeCycle } = await import(engine + '/engine/entity/EntityLifeCycle');
const rival = 'rp' + actor.slice(2);
let phase = "waiting", owner: object | undefined;
let original: { x: number; z: number; level: number; type: number; isActive: boolean; lifecycleTick: number; lastLifecycleTick: number };
const watch = setInterval(() => {
    if (World.getTotalPlayers() > 2) throw new Error('Unexpected player in private race.');
    const hero = World.getPlayerByUsername(actor);
    if (!hero) {
        if (phase !== 'waiting') throw new Error('Lost quest player during race.');
        return;
    }
    const opponent = World.getPlayerByUsername(rival);
    const stage = hero.getVar(188);
    if (stage !== 1 || (owner && owner !== hero)) throw new Error('Changed quest player or stage.');
    const visible = World.getObj(x, z, level, itemId, hero.hash64);
    if (phase === 'waiting') {
        if (!visible || visible.lifecycle !== EntityLifeCycle.RESPAWN || visible.receiver64 !== -1n ||
            visible.count !== 1) throw new Error('Expected a single public map respawn.');
        owner = hero;
        original = visible;
    }
    if (visible && visible !== original) throw new Error('Unrelated ground item at contested tile.');
    const held = hero.invTotal(InvType.INV, itemId);
    const other = opponent?.invTotal(InvType.INV, itemId);
    const nearby = hero.level === level && Math.max(Math.abs(hero.x - x), Math.abs(hero.z - z)) <= 2;
    function trace(event: string) {
        phase = event;
        console.log('[heroes-pickaxe] ' + JSON.stringify({ name: 'heroes-pickaxe-respawn', event, tick: World.currentTick,
            x: original.x, z: original.z, level: original.level, itemId: original.type, stage, held, other, nearby,
            active: original.isActive, available: visible === original, left: original.lifecycleTick,
            lifecycleTick: original.lastLifecycleTick }));
    }
    if (phase === 'waiting') {
        trace('public');
    } else if (phase === 'public' && opponent) {
        if (!nearby || !visible || held || other || !existsSync(join(dir, 'claim')))
            throw new Error('Unexpected contest entry.');
        trace('rival-ready');
    } else if (phase === 'rival-ready' && !visible) {
        if (!nearby || held || other !== 1 || original.lifecycleTick < 1) throw new Error('Unattributed claim.');
        trace('contested');
    } else if (phase === 'contested') {
        if (visible || held) throw new Error('No failed attempt before respawn.');
        if (existsSync(join(dir, 'miss'))) {
            if (!nearby || original.lifecycleTick < 1) throw new Error('Invalid miss.');
            trace('absent');
        }
    } else if (phase === 'absent' && visible) {
        if (held || !nearby) throw new Error('Player left before public respawn.');
        trace('respawned');
    } else if (phase === 'respawned' && !visible) {
        if (!nearby || held !== 1 || original.lifecycleTick < 1) throw new Error('Unattributed second claim.');
        trace('acquired');
        clearInterval(watch);
    }
}, 15);
watch.unref();
export {};
