// LocalGame only. Select bounded RANDOM results for the named account and exact script.
// Casket processing, credit, drops, pickup, prices and inventory remain engine operations.
import { writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
const { HEROES_PICKAXE_ACTOR: actor, HEROES_PICKAXE_WORLD: config, NODE_PROFILE, LOGIN_SERVER } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config) throw new Error('Requires an isolated Heroes roll fixture.');
const { kind, itemId, casket } = JSON.parse(config) as {kind: string; itemId: number; casket?: number};
const crab = kind === 'rock-crab', rival = 'rp' + actor.slice(2), dir = process.env.HEROES_PICKAXE_DIR;
const iron = kind === 'possessed' && itemId === 1267;
const race = crab || iron;
if (race && !dir) throw new Error('Missing isolated race directory.');
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { default: InvType } = await import(src + '/cache/config/InvType');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { ScriptOpcode: op } = await import(src + '/engine/script/ScriptOpcode');
const handlers = ScriptRunner.HANDLERS;
type Player = {username: string; hash64: bigint; modalMain: number; getVar(id:number): number;
    invTotal(inv:number, id:number): number};
type Ground = {type:number; x:number; z:number; level:number; count:number; receiver64:bigint; isActive:boolean};
type Context = {
    _activePlayer: Player | null; _activeNpc: {type:number; nid:number; x:number; z:number; level:number} | null;
    _activeObj: Ground | null; script:{name:string}; intStack:number[]; isp:number; popInt():number; pushInt(v:number):void;
};
let owner: Player | undefined;
function eligible(p: Player | null): p is Player {
    if (!p || p.username !== actor) return false;
    const players = World.getTotalPlayers();
    const isolated = players === 1 || (race && players === 2 && World.getPlayerByUsername(rival));
    if (!isolated || p.getVar(188) !== 1 || (owner && owner !== p))
        throw new Error('Not the original active quest account.');
    owner = p;
    return true;
}
function trace(event: string, p: Player, data:object) {
    console.log('[heroes-pickaxe] ' + JSON.stringify({name:'heroes-pickaxe-roll', event, kind, itemId,
        tick: World.currentTick, stage:p.getVar(188), carried:p.invTotal(InvType.INV,itemId), ...data}));
}
const random = handlers[op.RANDOM];
function select(s:Context, p:Player, bound:number, selected:number, extra:object={}) {
    const rolled = s.popInt();
    if (rolled < 0 || rolled >= bound || selected < 0 || selected >= bound) throw new Error('Out-of-range roll.');
    s.pushInt(selected);
    trace('roll',p,{script:s.script.name, bound, rolled, selected, ...extra});
}

if (kind === 'trail-award') {
    const trails:Record<number,[number,string,number,number,number,number]> = {
        1269:[2714,'easy',4,84,28,19], 1271:[2802,'medium',5,66,27,19], 1275:[2724,'hard',6,45,21,15],
    };
    const table = trails[itemId];
    if (!table || table[0] !== casket) throw new Error('Invalid trail casket.');
    const [id, tier, max, chance, size, hit] = table;
    const reward = '[proc,trail_clue_' + tier + '_reward]', normal = '[proc,trail_clue_' + tier + '_normal]';
    const summary = (p:Player) => ({progress:p.getVar(292) & 15, caskets:p.invTotal(InvType.INV,id),
        reward:p.invTotal(InvType.getId('trail_rewardinv'),itemId), modal:p.modalMain});
    let row = 0;
    handlers[op.RANDOM] = (s:Context) => {
        const bound = s.intStack[s.isp-1], name = s.script.name, p = s._activePlayer;
        random(s);
        if ((name !== reward && name !== normal) || !eligible(p)) return;
        if (name === reward && bound === 3) {
            if (row || summary(p).progress !== max || summary(p).caskets) throw new Error('Not a final casket.');
            // Minimum native number of rolls. Select one tool, then coins on later normal rows.
            select(s,p,bound,0,summary(p));
        } else if (name === reward && bound === chance) select(s,p,bound,1);
        else if (name === normal && bound === size) select(s,p,bound,row++ === 0 ? hit : 0);
    };
    const open = handlers[op.IF_OPENMAIN];
    handlers[op.IF_OPENMAIN] = (s:Context) => {
        const result = open(s), p = s._activePlayer;
        if (s.script.name === '[proc,trail_complete]' && eligible(p)) {
            trace('window',p,summary(p));
            handlers[op.RANDOM] = random;
            handlers[op.IF_OPENMAIN] = open;
        }
        return result;
    };
    const move = handlers[op.INV_MOVEFROMSLOT];
    handlers[op.INV_MOVEFROMSLOT] = (s:Context) => {
        const p = s._activePlayer;
        if (s.script.name !== '[queue,trail_give_reward]' || !eligible(p)) return move(s);
        const before = p.invTotal(InvType.INV,itemId);
        const result = move(s);
        if (p.invTotal(InvType.INV,itemId) === before + 1) {
            trace('transfer',p,{before,...summary(p)});
            handlers[op.INV_MOVEFROMSLOT] = move;
        }
        return result;
    };
} else {
    const dwarf = kind === 'dwarf';
    const script = crab ? '[label,rockcrab_drops]' : dwarf ? '[label,dwarf_drop_table]' : '[ai_queue3,possessed_pickaxe]';
    const ids = crab ? [1265,1267] : dwarf ? [118,120,121] : [1536], bound = dwarf || crab ? 128 : 500;
    const winning:Record<number,number> = {1267:0,1269:475,1273:485,1271:495,1275:499};
    if (crab ? !dir || !ids.includes(itemId) : dwarf ? itemId !== 1265 : kind !== 'possessed' || winning[itemId] === undefined)
        throw new Error('Unsupported credited drop.');
    const credit = handlers[op.NPC_FINDHERO], add = handlers[op.OBJ_ADD], take = handlers[op.OBJ_TAKEITEM];
    let attempt = 0, selected = false, loot:Ground | undefined, credited:Context | undefined;
    let contested: Ground | undefined, lost = false;
    let secondDefault: Ground | undefined;
    if (race && dir) {
        const reveal = World.revealObj;
        World.revealObj = function (this:object, obj:Ground) {
            const result = reveal.call(this,obj);
            if (obj !== contested || !owner) return result;
            if (!obj.isActive || obj.receiver64 !== -1n || obj.type !== itemId)
                throw new Error('Contested drop did not become public.');
            const tile = {x:obj.x,z:obj.z,level:obj.level,itemId};
            trace('public',owner,tile);
            writeFileSync(join(dir,'pending'),JSON.stringify(tile),{flag:'wx'});
            renameSync(join(dir,'pending'),join(dir,'public'));
            World.revealObj = reveal;
            return result;
        };
    }
    handlers[op.NPC_FINDHERO] = (s:Context) => {
        const result = credit(s);
        if (s.script.name !== script || s.intStack[s.isp-1] !== 1 || !eligible(s._activePlayer)) return result;
        if (race && attempt === 1 && !lost) return result;
        const npc = s._activeNpc;
        if (!npc || !ids.includes(npc.type) || ++attempt > 2) throw new Error('Unexpected credited kill.');
        credited = s;
        selected = false;
        trace('credit',s._activePlayer,{script, attempt, npcId:npc.type, index:npc.nid, x:npc.x,z:npc.z,level:npc.level});
        return result;
    };
    handlers[op.RANDOM] = (s:Context) => {
        const n = s.intStack[s.isp-1];
        random(s);
        if (s !== credited || selected || s.script.name !== script || n !== bound || !eligible(s._activePlayer)) return;
        const choice = crab ? (itemId === 1265 ? 0 : 6) : attempt === 1 ? (dwarf ? 13 : iron ? 475 : 0) : (dwarf ? 0 : winning[itemId]!);
        select(s,s._activePlayer,bound,choice,{attempt});
        selected = true;
    };
    handlers[op.OBJ_ADD] = (s:Context) => {
        const result = add(s);
        if (s !== credited || (!selected && !iron) || s.script.name !== script || !eligible(s._activePlayer)) return result;
        const obj = s._activeObj, p = s._activePlayer;
        if (!obj || !obj.isActive || obj.receiver64 !== p.hash64 || obj.count !== 1)
            throw new Error('No credited ground object.');
        const details = {attempt,dropId:obj.type,count:obj.count,x:obj.x,z:obj.z,level:obj.level};
        // Possessed pickaxes always add an iron pickaxe before the table roll.
        if (!selected) {
            if (obj.type !== 1267 || (attempt === 1 ? contested : secondDefault))
                throw new Error('Wrong default iron drop.');
            if (attempt === 1) contested = obj;
            else secondDefault = obj;
            trace('default',p,details);
            return result;
        }
        if (iron) {
            const guaranteed = attempt === 1 ? contested : secondDefault;
            if (!guaranteed || guaranteed === obj || !guaranteed.isActive ||
                obj.type !== (attempt === 1 ? 1269 : 1267))
                throw new Error('Expected two distinct possessed pickaxe drops.');
        }
        trace('drop',p,details);
        if (crab && attempt === 1) contested = obj;
        if (attempt === 2) {
            loot = obj;
            handlers[op.NPC_FINDHERO] = credit;
            handlers[op.RANDOM] = random;
            handlers[op.OBJ_ADD] = add;
        }
        credited = undefined;
        return result;
    };
    handlers[op.OBJ_TAKEITEM] = (s:Context) => {
        const p = s._activePlayer;
        // Both second-kill irons are separate native objects. Accept only one of these exact references.
        const target = loot && secondDefault && s._activeObj === secondDefault ? secondDefault : loot;
        if (contested && s._activeObj === contested && p && p.username === rival && owner) {
            const obj = contested;
            if (obj.receiver64 !== -1n || !obj.isActive || World.getTotalPlayers() !== 2)
                throw new Error('Rival did not encounter a public drop.');
            const before = p.invTotal(InvType.INV,itemId), result = take(s);
            trace('rival',owner,{before,after:p.invTotal(InvType.INV,itemId),x:obj.x,z:obj.z,
                level:obj.level,active:obj.isActive});
            lost = true;
            return result;
        }
        if (!target || s._activeObj !== target || !eligible(p)) return take(s);
        const before = p.invTotal(InvType.INV,itemId);
        const result = take(s);
        trace('pickup',p,{before,dropId:target.type,x:target.x,z:target.z,level:target.level,active:target.isActive,
            origin:iron ? (target === secondDefault ? 'default' : 'roll') : undefined});
        handlers[op.OBJ_TAKEITEM] = take;
        return result;
    };
}
export {};
