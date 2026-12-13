// LocalGame-only oil/rod interruptions and native recovery markers.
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
    !/^eel-(kit|oil|rod)$/.test(stop ?? '') || stop !== RS_HEROES_STOP ||
    !/^((oil|rod)-(target|zero|rejected|bank|stale|restart|death|pile)|kit-death|rod-recoat|oil-pile-second|oil-jatix|oil-glider|oil-druid-miss|rod-harry)$/.test(fault ?? '') ||
    (fault?.endsWith('-death') && (!/^[12]$/.test(deaths ?? '') || !/^[01]$/.test(skull ?? ''))))
    throw new Error('Expected an isolated Heroes’ eel preparation fixture.');

const oil = fault?.startsWith('oil-');
const inputs = oil ? [1581, 97] : [1582, 307], output = oil ? 1582 : 1585;
const held = (s: BotWorldState, id: number) => s.inventory.some(i => i.id === id);
function frame(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.questPoints !== 55 ||
        s.questJournal?.[7363] !== 'in-progress' || !held(s, 1583))
        throw new Error('Expected a live J1 account carrying a fire feather.');
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}
function record(s: BotWorldState | null, detail: object) {
    const before = frame(s);
    auditEvent('setback', 'heroes-eel-fault', { ...before, fault, dispatched: false, ...detail });
    return before;
}
let attempt = 0;
function interrupt(s: BotWorldState, detail: object) {
    frame(s);
    writeFileSync(join(dir!, 'eel-' + (++attempt)), String(s.tick), { flag: 'wx' });
    if (attempt > Number(deaths)) return;
    record(s, { ...detail, attempt, skull: skull === '1' });
    return executionWait<never>(() => () => {});
}

if (fault === 'oil-pile' || fault === 'oil-pile-second' || fault === 'oil-jatix' ||
    fault === 'rod-pile' || fault === 'rod-harry') {
    const id = Number(item);
    if (stop !== (oil ? 'eel-oil' : 'eel-rod') || !(oil ? id === 229 : id === 307 || (fault === 'rod-harry' && id === 313)))
        throw new Error('Wrong eel supply probe.');
    const first = { source: 'spawn-m43-52-0-56-15', x: 2808, z: 3343 };
    const second = { source: 'spawn-m43-52-0-57-14', x: 2809, z: 3342 };
    const rod = { source: 'spawn-m44-52-0-44-7', x: 2860, z: 3335 };
    // Adjacent vial tiles can be visible in the same scan. Only mark a
    // source unavailable when its own resolver reaches the real pile.
    const blocked = fault === 'oil-pile-second' ? [first] : fault === 'oil-jatix' ? [first, second] :
        fault === 'rod-harry' && id === 307 ? [rod] : [];
    if (blocked.length) {
        const scan = BotSDK.prototype.scanGroundItems;
        BotSDK.prototype.scanGroundItems = async function (radius) {
            const rows = await scan.call(this, radius);
            const site = blocked[0];
            if (radius !== 8 || !site) return rows;
            const target = rows.find(i => i.id === id && i.x === site.x && i.z === site.z && (oil || i.reachable) && i.count === 1);
            if (!target) return rows;
            const s = this.getState();
            if (s?.player?.level !== 0 || Math.max(Math.abs(s.player.worldX - site.x), Math.abs(s.player.worldZ - site.z)) > 2)
                throw new Error('Did not reach the unavailable pile.');
            auditEvent('setback', 'heroes-eel-unavailable', { ...frame(s), ...site, itemId: id,
                radius, count: target.count, reachable: target.reachable, dispatched: false });
            blocked.shift();
            if (!blocked.length) BotSDK.prototype.scanGroundItems = scan;
            return rows.filter(i => i !== target);
        };
    }
    if (fault === 'rod-harry') {
        const open = BotActions.prototype.openShop;
        BotActions.prototype.openShop = async function (target) {
            if (typeof target !== 'object' || !('id' in target) || target.id !== 558) return open.call(this, target);
            BotActions.prototype.openShop = open;
            auditEvent('setback', 'heroes-eel-unavailable', { ...frame(this['sdk'].getState()), itemId: id,
                source: 'shop-fishingshop', npcId: target.id, index: target.index,
                x: target.tileX ?? target.x, z: target.tileZ ?? target.z, dispatched: false });
            return { success: false, message: 'Gerrant unavailable.' };
        };
    }
    if (fault === 'oil-jatix' || fault === 'rod-harry') {
        const buy = BotActions.prototype.buyFromShop;
        BotActions.prototype.buyFromShop = async function (target, count) {
            if (typeof target !== 'object' || !('id' in target) || target.id !== id)
                return buy.call(this, target, count);
            BotActions.prototype.buyFromShop = buy;
            const s = this['sdk'].getState();
            if (blocked.length || !s?.shop.isOpen || count !== 1 || held(s, id) || target.count < 1 || target.buyPrice <= 0)
                throw new Error('Missing the live fallback offer.');
            record(s, { itemId: id, slot: target.slot, stock: target.count, price: target.buyPrice, count, success: false });
            return { success: false, message: 'Suppressed initial eel supply purchase.' };
        };
        const send = BotSDK.prototype.sendShopBuy;
        BotSDK.prototype.sendShopBuy = async function (slot, amount) {
            const s = this.getState();
            const row = s?.shop.shopItems.find(i => i.slot === slot);
            if (!s?.shop.isOpen || !row || row.id !== id || amount !== 1 || held(s, id))
                throw new Error('Unexpected fallback purchase.');
            auditEvent('check', 'heroes-eel-shop-order', { ...frame(s), itemId: row.id, slot, amount,
                stock: row.count, price: row.buyPrice });
            return send.call(this, slot, amount);
        };
    } else {
        const site = oil ? (fault === 'oil-pile' ? first : second) : rod;
        function suppress(sdk: BotSDK, x: number, z: number, itemId: number) {
            if (x !== site.x || z !== site.z || itemId !== id) return;
            if (blocked.length) throw new Error('Skipped an earlier pile.');
            record(sdk.getState(), { ...site, itemId, count: 1, success: false });
            return { success: false, message: 'Suppressed initial eel supply pickup.' };
        }
        if (oil) {
            const cast = BotSDK.prototype.sendSpellOnGroundItem;
            BotSDK.prototype.sendSpellOnGroundItem = async function (x, z, itemId, component) {
                const forced = component === 1168 && suppress(this, x, z, itemId);
                if (forced) BotSDK.prototype.sendSpellOnGroundItem = cast;
                return forced || cast.call(this, x, z, itemId, component);
            };
        } else {
            const pickup = BotSDK.prototype.sendPickup;
            BotSDK.prototype.sendPickup = async function (x, z, itemId) {
                const forced = suppress(this, x, z, itemId);
                if (forced) BotSDK.prototype.sendPickup = pickup;
                return forced ?? pickup.call(this, x, z, itemId);
            };
        }
    }
} else if (fault === 'oil-glider') {
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (component) {
        const s = this.getState();
        if (component !== 825 || s?.modalInterface !== 802) return click.call(this, component);
        BotSDK.prototype.sendClickComponent = click;
        record(s, { component, success: false });
        return { success: false, message: 'Suppressed the first glider departure.' };
    };
} else if (fault === 'oil-druid-miss') {
    const interact = BotSDK.prototype.sendInteractNpc;
    BotSDK.prototype.sendInteractNpc = async function (index, option) {
        const s = this.getState();
        if (option !== 2 || !s?.nearbyNpcs.some(n => n.index === index && n.id === 14))
            return interact.call(this, index, option);
        BotSDK.prototype.sendInteractNpc = interact;
        record(s, { npcId: 14, index, success: false });
        return { success: false, message: 'Suppressed the druid attack.' };
    };
} else if (fault === 'kit-death') {
    const send = BotSDK.prototype.sendTalkToNpc;
    BotSDK.prototype.sendTalkToNpc = async function (index) {
        const s = this.getState();
        if (!s?.nearbyNpcs.some(n => n.id === 558 && n.index === index)) return send.call(this, index);
        const forced = interrupt(s, { id: 558, index });
        if (!forced) BotSDK.prototype.sendTalkToNpc = send;
        return forced ?? send.call(this, index);
    };
} else if (fault?.endsWith('-bank')) {
    const withdraw = BotActions.prototype.withdrawItem;
    BotActions.prototype.withdrawItem = async function (target, count, options) {
        if (typeof target !== 'object' || !('id' in target) || target.id !== Number(item))
            return withdraw.call(this, target, count, options);
        BotActions.prototype.withdrawItem = withdraw;
        record(this['sdk'].getState(), { id: target.id, itemId: target.id, count, success: true });
        return { success: true, message: 'Suppressed withdrawal', amountWithdrawn: 0 };
    };
} else if (fault === 'oil-target') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const rows = await scan.call(this, radius);
        const target = rows.find(l => l.id === 879 && l.x === 3221 && l.z === 3226 && l.level === 0);
        if (radius !== 6 || !target) return rows;
        BotSDK.prototype.scanNearbyLocs = scan;
        record(this.getState(), { id: target.id, x: target.x, z: target.z, radius });
        return rows.filter(l => l !== target);
    };
} else if (fault === 'rod-target') {
    const scan = BotSDK.prototype.scanGroundItems;
    BotSDK.prototype.scanGroundItems = async function (radius) {
        const rows = await scan.call(this, radius);
        const target = rows.find(i => i.id === 307 && i.x === 2860 && i.z === 3335 && i.reachable && i.count > 0);
        if (radius !== 8 || !target) return rows;
        BotSDK.prototype.scanGroundItems = scan;
        record(this.getState(), { id: target.id, x: target.x, z: target.z, count: target.count, radius });
        return rows.filter(i => i.id !== 307 || i.x !== 2860 || i.z !== 3335);
    };
} else if (fault === 'rod-recoat') {
    // After the first coat the controller gets bait from the bank. Drop the
    // newly made rod only after the real withdrawal and a confirmed close.
    const close = BotActions.prototype.closeBank;
    BotActions.prototype.closeBank = async function (...args) {
        const result = await close.apply(this, args);
        const sdk = this['sdk'], s = sdk.getState();
        const rod = s?.inventory.find(i => i.id === 1585);
        if (!s || !rod || !held(s, 313) || sdk.isBankOpen()) return result;
        BotActions.prototype.closeBank = close;
        frame(s);
        const sent = await sdk.sendDropItem(rod.slot);
        if (!sent.success) throw new Error(sent.message);
        const after = await sdk.waitForCondition(v => !held(v, 1585));
        const drop = (await sdk.scanGroundItems(3)).find(i => i.id === 1585 && i.count === 1 &&
            i.x === after.player?.worldX && i.z === after.player?.worldZ);
        if (!drop || s.player?.lifeId !== after.player?.lifeId) throw new Error('Unconfirmed rod loss.');
        record(s, { itemId: 1585, slot: rod.slot, after: frame(after),
            drop: { x: drop.x, z: drop.z, id: drop.id, count: drop.count } });
        return result;
    };
} else if (fault?.endsWith('-stale')) {
    const age = BotSDK.prototype.getStateAge;
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (id) {
        const result = await click.call(this, id);
        if (id !== 7363 || !result.success) return result;
        BotSDK.prototype.sendClickComponent = click;
        let tick: number | undefined;
        BotSDK.prototype.getStateAge = function () {
            const s = this.getState();
            if (!s || s.modalInterface !== -1 || s.dialog.isOpen || !inputs.every(i => held(s, i)))
                return age.call(this);
            tick ??= record(s, { inputs, output, ageMs: 3000 }).tick;
            if (s.tick <= tick) return 3000;
            BotSDK.prototype.getStateAge = age;
            auditEvent('check', 'heroes-eel-fresh', { ...frame(s), inputs, output });
            return age.call(this);
        };
        return result;
    };
} else {
    const send = BotSDK.prototype.sendUseItemOnItem;
    BotSDK.prototype.sendUseItemOnItem = async function (a, b) {
        const s = this.getState();
        if (!s || ![a,b].every((slot, i) => s.inventory.find(v => v.slot === slot)?.id === inputs[i]))
            return send.call(this, a, b);
        const detail = { inputs, output, sourceSlot: a, targetSlot: b };
        if (fault?.endsWith('-death')) {
            const forced = interrupt(s, detail);
            if (forced) return forced;
            BotSDK.prototype.sendUseItemOnItem = send;
            return send.call(this, a, b);
        }
        BotSDK.prototype.sendUseItemOnItem = send;
        if (fault?.endsWith('-restart')) {
            const sent = await send.call(this, a, b);
            if (!sent.success) throw new Error(sent.message);
            const after = await this.waitForCondition(v => held(v, output));
            record(after, { ...detail, signal: 'SIGTERM', dispatched: true, before: frame(s) });
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        const success = fault?.endsWith('-zero') === true;
        record(s, { ...detail, success });
        return { success, message: 'Suppressed eel recipe', reason: success ? undefined : 'rejected' };
    };
}
