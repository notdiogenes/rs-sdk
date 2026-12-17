// Isolated LocalGame only. Interrupt the actual southern door or ladder.
// No grant, forced crossing, synthetic defeat or product insertion.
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
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || actor !== BOT_USERNAME || !dir ||
    !/^eel-(entry|jail|key)$/.test(stop ?? '') || stop !== RS_HEROES_STOP ||
    !/^((entry|jail|key)-(target|zero|rejected|walk|stale|restart|death)|withdraw|duke-dialog|velrak-dialog|jail-expiry|jail-loss|key-loss|key-spawn)$/.test(fault ?? '') ||
    (fault === 'key-spawn' && (stop !== 'eel-key' || item !== '1590')) ||
    (fault?.endsWith('-death') && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ dungeon fixture.');

function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || ![1583,1585].every(id => s.inventory.some(i => i.id === id)) ||
        s.inventory.some(i => i.id === 313) !== (fault !== 'key-spawn'))
        throw new Error('Expected a live J1 account with a feather, oily rod and the fixture’s bait balance.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}
function record(s: BotWorldState | null, detail: object) {
    const before = frame(s);
    auditEvent('setback','heroes-dungeon-fault',{ ...before, fault, dispatched: false, ...detail });
    return before;
}
const entry = fault?.startsWith('entry-'), jail = fault?.startsWith('jail-');
const at = (x: number, z: number, id: number) => entry ?
    (fault === 'entry-restart' ? x === 2889 && z === 9831 && id === 2143 : x === 2884 && z === 3397 && id === 1759) :
    x === 2931 && z === 9690 && id === 2631;
const side = (s: BotWorldState | null) => s?.player?.level === 0 &&
    s.player.worldX === (entry ? fault === 'entry-restart' ? 2888 : 2885 : 2931) &&
    s.player.worldZ === (entry ? fault === 'entry-restart' ? 9831 : 3397 : jail ? 9690 : 9689);
let attempt = 0;
async function interrupt(sdk: BotSDK, x: number, z: number, id: number, itemSlot?: number) {
    const s = sdk.getState();
    if (!s || !side(s) || !s.equipment.some(i => i.id === 1540 && i.slot === 5) ||
        (jail && !s.inventory.some(i => i.id === 1591 && i.slot === itemSlot)) ||
        (!entry && !jail && !s.inventory.some(i => i.id === 1590)))
        throw new Error('Unexpected Taverley crossing attempt.');
    frame(s);
    const detail = { id, x, z, itemSlot };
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
    if (fault?.endsWith('-loss')) {
        const itemId = jail ? 1591 : 1590;
        const key = s.inventory.find(i => i.id === itemId);
        if (!key || key.count !== 1) throw new Error('Expected one dungeon key.');
        const sent = await sdk.sendDropItem(key.slot);
        if (!sent.success) throw new Error(sent.message);
        const after = await sdk.waitForCondition(v => !v.inventory.some(i => i.id === itemId));
        const drop = (await sdk.scanGroundItems(3)).find(i => i.id === itemId && i.count === 1 &&
            i.x === after.player?.worldX && i.z === after.player?.worldZ);
        if (!drop || s.player?.lifeId !== after.player?.lifeId) throw new Error('Unconfirmed dungeon key loss.');
        record(s, { ...detail, itemId, slot: key.slot, after: frame(after),
            drop: { x: drop.x, z: drop.z, id: drop.id, count: drop.count } });
        return { success: false, message: 'Dungeon key lost before crossing' };
    }
    const success = fault?.endsWith('-zero') === true;
    record(s, { ...detail, success });
    return { success, message: 'Suppressed dungeon crossing', reason: success ? undefined : 'rejected' as const };
}

if (fault === 'key-spawn') {
    const pickup = BotSDK.prototype.sendPickup;
    BotSDK.prototype.sendPickup = async function (x,z,itemId) {
        if (itemId !== 1590) return pickup.call(this,x,z,itemId);
        const s = this.getState();
        if (x !== 2900 || z !== 9766 || !s?.player || s.player.level !== 0 ||
            s.player.worldX !== x || s.player.worldZ !== z ||
            !s.equipment.some(i => i.id === 1540 && i.slot === 5) || s.inventory.some(i => i.id === itemId))
            throw new Error('Unexpected dusty key pickup.');
        BotSDK.prototype.sendPickup = pickup;
        record(s,{x,z,itemId,success:false});
        return { success:false,message:'Suppressed the first dusty key pickup.' };
    };
} else if (fault === 'withdraw') {
    const withdraw = BotActions.prototype.withdrawItem;
    BotActions.prototype.withdrawItem = async function (target,count,options) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== Number(item))
            return withdraw.call(this,target,count,options);
        BotActions.prototype.withdrawItem = withdraw;
        record(this['sdk'].getState(), { itemId: target.id, count, success: true });
        return { success: true, message: 'Suppressed dungeon withdrawal', amountWithdrawn: 0 };
    };
} else if (fault === 'entry-walk') {
    const sendWalk = BotSDK.prototype.sendWalk;
    BotSDK.prototype.sendWalk = async function (x,z,running) {
        if (x !== 2888 || z !== 9831) return sendWalk.call(this,x,z,running);
        BotSDK.prototype.sendWalk = sendWalk;
        record(this.getState(), { x,z,success:true });
        return { success:true, message:'Suppressed the first prison approach walk' };
    };
} else if (fault?.endsWith('-walk')) {
    const walk = BotActions.prototype.walkTo;
    BotActions.prototype.walkTo = async function (x,z,tolerance,options) {
        const wanted = x === 2931 && z === (jail ? 9690 : 9685);
        if (!wanted) return walk.call(this,x,z,tolerance,options);
        BotActions.prototype.walkTo = walk;
        record(this['sdk'].getState(), { x,z,tolerance,success:true });
        return { success:true, message:'Suppressed a dungeon walk' };
    };
} else if (fault?.endsWith('-dialog')) {
    const click = BotSDK.prototype.clickDialogByText;
    const expected = fault === 'duke-dialog' ? "I seek a shield that will protect me from the dragon's breath." : 'Yes please!';
    BotSDK.prototype.clickDialogByText = async function (pattern) {
        const s = this.getState(), page = s?.dialog;
        const re = new RegExp(pattern, typeof pattern === 'string' ? 'i' : pattern.flags);
        const choice = page?.options.find(o => re.test(o.text));
        if (!page?.isOpen || page.isWaiting || !page.pageId || choice?.componentId === undefined ||
            choice.text !== expected) return click.call(this,pattern);
        BotSDK.prototype.clickDialogByText = click;
        record(s,{ option:choice.index,text:choice.text,pageId:page.pageId,componentId:choice.componentId,reason:'stale_dialog' });
        return { success:false,phase:'validation',reason:'stale_dialog',message:'Stale quest choice' };
    };
} else if (fault === 'jail-expiry') {
    const send = BotSDK.prototype.sendPickup;
    BotSDK.prototype.sendPickup = async function (x,z,itemId) {
        if (itemId !== 1591) return send.call(this,x,z,itemId);
        BotSDK.prototype.sendPickup = send;
        record(this.getState(),{x,z,itemId});
        while ((await this.scanGroundItems(15)).some(i => i.id === itemId && i.x === x && i.z === z))
            await this.waitForTicks(1);
        auditEvent('check','heroes-dungeon-expired',{ ...frame(this.getState()),x,z,itemId });
        return { success:false,message:'Jail key expired before dispatch' };
    };
} else if (fault?.endsWith('-target') || fault?.endsWith('-stale')) {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let tick: number | undefined;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this,radius);
        const loc = rows.find(l => at(l.x,l.z,l.id) && l.level === 0 && l.reachable !== false);
        const s = this.getState();
        if (radius !== 4 || !loc || !s || !side(s)) return rows;
        const detail = { id:loc.id,x:loc.x,z:loc.z };
        if (fault?.endsWith('-target')) {
            if (tick === undefined) {
                tick = record(s,detail).tick;
                return rows.filter(l => !at(l.x,l.z,l.id));
            }
            BotSDK.prototype.scanNearbyLocs = scan;
            auditEvent('check','heroes-dungeon-fresh',{...frame(s),...detail});
        } else {
            BotSDK.prototype.scanNearbyLocs = scan;
            const age = BotSDK.prototype.getStateAge;
            BotSDK.prototype.getStateAge = function () {
                const now = this.getState();
                tick ??= record(now,{...detail,ageMs:3000}).tick;
                if (!now || now.tick <= tick) return 3000;
                BotSDK.prototype.getStateAge = age;
                auditEvent('check','heroes-dungeon-fresh',{...frame(now),...detail});
                return age.call(this);
            };
        }
        return rows;
    };
} else if (jail) {
    const use = BotSDK.prototype.sendUseItemOnLoc;
    BotSDK.prototype.sendUseItemOnLoc = async function (slot,x,z,id) {
        if (!at(x,z,id)) return use.call(this,slot,x,z,id);
        const blocked = await interrupt(this,x,z,id,slot);
        BotSDK.prototype.sendUseItemOnLoc = use;
        return blocked ?? use.call(this,slot,x,z,id);
    };
} else {
    const send = BotSDK.prototype.sendInteractLoc;
    BotSDK.prototype.sendInteractLoc = async function (x,z,id,option) {
        if (!at(x,z,id) || option !== 1) return send.call(this,x,z,id,option);
        const blocked = await interrupt(this,x,z,id);
        BotSDK.prototype.sendInteractLoc = send;
        return blocked ?? send.call(this,x,z,id,option);
    };
}
