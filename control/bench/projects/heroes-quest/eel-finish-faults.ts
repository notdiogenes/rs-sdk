// LocalGame only. Never grant items, change a roll, move a player or forge a landing.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, HEROES_EEL_STOP: stop, HEROES_EEL_ITEM: item,
    HEROES_EEL_ACTOR: actor, HEROES_EEL_DIR: dir, HEROES_EEL_FAULT: fault,
    HEROES_DEATH_COUNT: deaths, HEROES_DEATH_SKULL: skull } = process.env;
const recook = /^(phoenix|black-arm)$/.test(stop ?? '') && fault === 'cook-loss' && item === '2149';
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || !dir ||
    (!recook && !/^eel-(gate|fish|cook)$/.test(stop ?? '')) || stop !== RS_HEROES_STOP ||
    !fault || !/^(withdraw|velrak-dialog|fish-web|(gate|fish|cook)-(walk|target|zero|rejected|restart|death|loss))$/.test(fault) ||
    (fault === 'fish-web' && item !== '946') ||
    (!recook && (fault === 'velrak-dialog' ? stop !== 'eel-gate' : fault !== 'withdraw' && !fault.startsWith(stop!.slice(4)+'-'))) ||
    (fault.endsWith('-death') && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ lava eel fixture.');

const gate = stop === 'eel-gate', fish = stop === 'eel-fish';
function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || !s.inventory.some(i => i.id === 1583))
        throw new Error('Expected J1 on a living account with a feather.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}
function record(s: BotWorldState | null, detail: object) {
    const before = frame(s);
    auditEvent('setback','heroes-dungeon-fault',{ ...before, fault, dispatched: false, ...detail });
    return before;
}

let attempt = 0;
function interrupt(s: BotWorldState, detail: object) {
    frame(s);
    if (fault?.endsWith('-death')) {
        writeFileSync(join(dir!, 'eel-' + (++attempt)), String(s.tick), { flag: 'wx' });
        if (attempt > Number(deaths)) return;
        record(s, { ...detail, attempt, skull: skull === '1' });
        return executionWait<never>(() => () => {});
    }
    if (fault?.endsWith('-restart')) {
        record(s, { ...detail, signal: 'SIGTERM' });
        process.kill(process.pid, 'SIGTERM');
        return new Promise<never>(() => {});
    }
    const success = fault?.endsWith('-zero') === true;
    record(s, { ...detail, success });
    return { success, message: 'Interrupted lava eel step', reason: success ? undefined : 'rejected' as const };
}

if (fault === 'fish-web') {
    const use = BotSDK.prototype.sendUseItemOnLoc;
    BotSDK.prototype.sendUseItemOnLoc = async function (slot,x,z,id) {
        if (id !== 733) return use.call(this,slot,x,z,id);
        const s = this.getState();
        if (x !== 3030 || z !== 3852 || s?.player?.level !== 0 || s.player.worldX !== 3029 ||
            s.player.worldZ !== z || !s.inventory.some(i => i.id === 946 && i.slot === slot && i.count === 1))
            throw new Error('Expected a held knife at the western Lava Maze web.');
        BotSDK.prototype.sendUseItemOnLoc = use;
        record(s,{ slot,x,z,id,itemId:946,success:false });
        return { success:false,message:'Suppressed first knife use at the web.' };
    };
} else if (fault === 'velrak-dialog') {
    const click = BotSDK.prototype.clickDialogByText;
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), page = s?.dialog;
        const match = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = page?.options.find(o => match.test(o.text));
        if (!page?.isOpen || page.isWaiting || !page.pageId || choice?.componentId === undefined ||
            choice.text !== 'Yes please!' || !s?.player || s.player.worldZ < 9683 || s.player.worldZ > 9689)
            return click.call(this,pattern);
        BotSDK.prototype.clickDialogByText = click;
        record(s,{ option:choice.index,text:choice.text,pageId:page.pageId,componentId:choice.componentId,reason:'stale_dialog' });
        return { success:false,phase:'validation',reason:'stale_dialog',message:'Stale quest choice' };
    };
} else if (fault === 'withdraw') {
    const withdraw = BotActions.prototype.withdrawItem;
    BotActions.prototype.withdrawItem = async function (target,count,options) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== Number(item))
            return withdraw.call(this,target,count,options);
        BotActions.prototype.withdrawItem = withdraw;
        record(this['sdk'].getState(), { itemId: target.id, count, success: true });
        return { success: true, message: 'Suppressed eel withdrawal', amountWithdrawn: 0 };
    };
} else if (fault.endsWith('-loss')) {
    const send = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (component) {
        const s = this.getState(), itemId = fish ? 2148 : 2149;
        const eel = s?.inventory.find(i => i.id === itemId);
        if (!s || component !== 7363 || !eel) return send.call(this,component);
        BotSDK.prototype.sendClickComponent = send;
        frame(s);
        const sent = await this.sendDropItem(eel.slot);
        if (!sent.success) throw new Error('Unable to drop eel before journal confirmation.');
        const after = await this.waitForCondition(v => !v.inventory.some(i => i.id === itemId));
        const drop = (await this.scanGroundItems(4)).find(i => i.id === itemId && i.count===1 &&
            i.x === after.player?.worldX && i.z === after.player?.worldZ);
        if (!drop || after.player?.lifeId !== s.player?.lifeId) throw new Error('Unconfirmed eel loss.');
        record(s,{ itemId, slot: eel.slot, after: frame(after), drop: { id: drop.id, x: drop.x, z: drop.z } });
        return send.call(this,component);
    };
} else if (fault.endsWith('-walk') && !gate && !fish) {
    const travel = BotActions.prototype.travelTo;
    BotActions.prototype.travelTo = async function (to,options) {
        const s = this['sdk'].getState();
        if (!s?.inventory.some(i => i.id === 2148) || s.player!.worldZ >= 4000)
            return travel.call(this,to,options);
        BotActions.prototype.travelTo = travel;
        record(s,{ x: to.x, z: to.z, tolerance: options?.tolerance, success: false });
        return { success: false, message: 'Interrupted range approach' };
    };
} else if (fault.endsWith('-walk')) {
    const walk = BotActions.prototype.walkTo;
    BotActions.prototype.walkTo = async function (x,z,tolerance,options) {
        if (gate ? x!==2924 || z!==9803 : x!==2889 || z!==9767)
            return walk.call(this,x,z,tolerance,options);
        BotActions.prototype.walkTo = walk;
        record(this['sdk'].getState(),{ x,z,tolerance,success:true });
        return { success:true, message:'Interrupted dungeon approach' };
    };
} else if (fault === 'fish-target') {
    const get = BotSDK.prototype.getState;
    let tick: number | undefined;
    BotSDK.prototype.getState = function () {
        const s = get.call(this);
        if (!s?.inGame || s.player?.worldX!==2889 || s.player.worldZ!==9767 ||
            !s.prayers.activePrayers.some(Boolean) || !s.inventory.some(i => i.id===313)) return s;
        const spot = s.nearbyNpcs.find(n => n.id===800 && n.reachable===true);
        if (!spot) return s;
        const detail = { id: spot.id, index: spot.index, x: spot.tileX ?? spot.x, z: spot.tileZ ?? spot.z };
        tick ??= record(s,detail).tick;
        if (s.tick < tick+3) return { ...s, nearbyNpcs: s.nearbyNpcs.filter(n => n.id!==800) };
        BotSDK.prototype.getState = get;
        auditEvent('check','heroes-finish-restored',{...frame(s),...detail});
        return s;
    };
} else if (fault.endsWith('-target')) {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hidden = false;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this,radius);
        const loc = rows.find(l => l.id === (gate ? 2623 : 2728) && l.level===0 && l.reachable!==false);
        if (radius!==(gate ? 4 : 8) || !loc) return rows;
        const detail = { id:loc.id,x:loc.x,z:loc.z };
        if (!hidden) {
            hidden = true;
            record(this.getState(),detail);
            return rows.filter(l => l.id!==loc.id);
        }
        BotSDK.prototype.scanNearbyLocs = scan;
        auditEvent('check','heroes-finish-restored',{...frame(this.getState()),...detail});
        return rows;
    };
} else if (fish) {
    const send = BotSDK.prototype.sendInteractNpc;
    BotSDK.prototype.sendInteractNpc = async function (index,option) {
        const s = this.getState();
        const spot = s?.nearbyNpcs.find(n => n.index===index && n.id===800);
        if (!s || !spot || option!==1) return send.call(this,index,option);
        const held = interrupt(s,{ id:spot.id,index,x:spot.tileX ?? spot.x,z:spot.tileZ ?? spot.z,option });
        if (!fault?.endsWith('-death') || !held) BotSDK.prototype.sendInteractNpc = send;
        return held ?? send.call(this,index,option);
    };
} else {
    const send = BotSDK.prototype.sendUseItemOnLoc;
    BotSDK.prototype.sendUseItemOnLoc = async function (slot,x,z,id) {
        const s = this.getState();
        const itemId = gate ? 1590 : 2148;
        if (!s || id!==(gate ? 2623 : 2728) || !s.inventory.some(i => i.id===itemId && i.slot===slot))
            return send.call(this,slot,x,z,id);
        const held = interrupt(s,{ id,x,z,slot,itemId });
        if (!fault?.endsWith('-death') || !held) BotSDK.prototype.sendUseItemOnLoc = send;
        return held ?? send.call(this,slot,x,z,id);
    };
}
