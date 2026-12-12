// LocalGame only. Invoke the native lost-head event once, then observe its
// chosen landing tile and the hero's own pickup without modifying any items.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const { HEROES_PICKAXE_ACTOR: actor, HEROES_PICKAXE_WORLD: config, HEROES_PICKAXE_DIR: dir,
    NODE_PROFILE, LOGIN_SERVER } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config || !dir) throw new Error('Local loose-head test only');
const { kind, itemId, tool } = JSON.parse(config);
const tier = [480, 482, 484, 486, 488, 490].indexOf(itemId);
if (tier < 0 || kind !== 'loose-head' || [1265,1267,1269,1273,1271,1275][tier] !== tool)
    throw new Error('Wrong lost head');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
let phase = 'waiting', owner: object | undefined;
let ground: { x: number; z: number } | undefined;
const watch = setInterval(() => {
    if (!existsSync(join(dir, 'release-head'))) return;
    const p = World.getPlayerByUsername(actor);
    if (!p || (owner && owner !== p) || World.getTotalPlayers() !== 1 || p.getVar(188) !== 1 ||
        p.getVar(101) !== 55 || p.level !== 0 || !p.levels[3]) throw new Error('Unexpected mining account');
    const count = (id: number) => p.invTotal(InvType.INV, id);
    function trace(event: string) {
        phase = event;
        console.log('[heroes-pickaxe] ' + JSON.stringify({ name: 'heroes-head-event', event, tick: World.currentTick,
            itemId, tool, x: p.x, z: p.z, ground, fixed: count(tool), head: count(itemId), handle: count(466) }));
    }
    if (phase === 'waiting') {
        const script = ScriptProvider.getByName('[proc,macro_event_lost_pickaxe_spawn]');
        if (!script || p.x !== 2807 || p.z !== 3441 || count(tool) !== 1 || count(itemId) || count(466))
            throw new Error('Wrong original tool or tile');
        owner = p;
        trace('intact');
        p.executeScript(ScriptRunner.init(script, p), false, true);
    } else if (phase === 'intact') {
        for (let x = 2800; x <= 2814; x++) {
            for (let z = 3434; z <= 3448; z++) {
                const obj = World.getObj(x, z, 0, itemId, p.hash64);
                if (!obj) continue;
                if (obj.count !== 1 || count(tool) || count(itemId) || count(466) !== 1)
                    throw new Error('Unexpected landing');
                ground = { x, z };
                trace('landed');
                return;
            }
        }
    } else if (ground && !World.getObj(ground.x, ground.z, 0, itemId, p.hash64)) {
        if (count(tool) || count(itemId) !== 1 || count(466) !== 1)
            throw new Error('Loose head disappeared without pickup');
        trace('recovered');
        clearInterval(watch);
    }
}, 15);
watch.unref();
