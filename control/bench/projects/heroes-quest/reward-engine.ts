// Observe server-side XP in tenths and the exact J6/J13 -> J15 change.
// The only stimulus is native death on an interrupted, isolated client.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const { HEROES_REWARD_ACTOR: actor, HEROES_REWARD_DIR: dir, HEROES_REWARD_FAULT: fault,
    HEROES_DEATH_COUNT: count, HEROES_DEATH_SKULL: skull, NODE_PROFILE, LOGIN_SERVER } = process.env;
const dying = fault === 'before' || fault === 'after';
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !dir || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || (dying && (!/^[12]$/.test(count ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated reward engine.');

const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: Environment } = await import(src + '/util/Environment');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const { default: ScriptState } = await import(src + '/engine/script/ScriptState');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
let owner: unknown, previous = '', life = 1, dead = false;
const observe = setInterval(() => {
    const p = World.getPlayerByUsername(actor);
    if (!p) return;
    if (p.username !== actor || World.getTotalPlayers() !== 1) throw new Error('Expected one account.');
    if (owner && owner !== p) {
        clearInterval(observe);
        return;
    }
    owner = p;
    const items = (container: number) => p.getInventory(container).items.flatMap(
        (i: { id: number; count: number } | null, slot: number) => i ? [{ slot, id: i.id, count: i.count }] : []);
    const stats = () => ({ stage: p.getVar(188), qp: p.getVar(101), xp: Array.from(p.stats),
        inventory: items(InvType.INV), equipment: items(InvType.WORN), bank: items(InvType.getId('bank')) });
    const write = (event: string, value = stats()) => {
        previous = JSON.stringify(value);
        console.log('[heroes-reward] ' + JSON.stringify({ event, tick: World.currentTick, life, hp: p.levels[3],
            x: p.x, z: p.z, level: p.level, rate: Environment.node.xpRate, skulled: p.getVar(78) > 0,
            npc: p.activeScript?._activeNpc?.type, ...value }));
    };
    if (dead) {
        if (!p.levels[3]) return;
        if (p.level !== 0 || Math.max(Math.abs(p.x-3221), Math.abs(p.z-3218)) > 2)
            throw new Error('Expected a native Lumbridge respawn.');
        write('respawn');
        life++;
        dead = false;
        return;
    }
    const s = stats();
    if (!previous && s.qp !== (s.stage === 15 ? 56 : 55)) return;
    if (JSON.stringify(s) !== previous) write('state', s);
    if (!dying || life > Number(count) || !existsSync(join(dir, 'reward-'+life))) return;
    if (!p.levels[3] || p.getVar(78) > 0 || (fault === 'before'
        ? (![6,13].includes(s.stage) || p.activeScript?.execution !== ScriptState.PAUSEBUTTON ||
            p.activeScript?._activeNpc?.type !== 796 || ![1579,1583,2149].every(id => p.invTotal(InvType.INV,id) === 1))
        : (s.stage !== 15 || s.qp !== 56))) throw new Error('Invalid reward interruption.');
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death) throw new Error('Missing native death procedure.');
    if (skull === '1') p.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    write('death');
    p.executeScript(ScriptRunner.init(death,p), false, true);
    if (p.levels[3] !== 0) throw new Error('Missing native HP loss.');
    write('zero-hp');
    dead = true;
}, 15);
observe.unref();
export {};
