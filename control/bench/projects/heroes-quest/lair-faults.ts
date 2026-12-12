// LocalGame-only setup and faults. No generated game state or controller receipts.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait } from '../../../../sdk/execution-context';
import { BotSDK } from '../../../../sdk/index';
import type { BotWorldState } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_STOP, RS_HEROES_LAIR_FAULT: fault,
    RS_LITE_CACHE_DIR: cache, RS_HEROES_LAIR_DEATHS: deaths } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !cache || RS_HEROES_STOP !== 'ice-lair' ||
    !/^(hidden|stale|zero|rejected|late|restart|death|movement|ground|teleport-bank|no-pick)$/.test(fault ?? '')) {
    throw new Error('Requires a local Heroes’ ice lair fixture.');
}

function verify(s: BotWorldState | null) {
    if (!s?.inGame || !s.player || s.player.level !== 0 || s.player.hp <= 0 || s.player.isDead ||
        s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== 55) {
        throw new Error('Unexpected lair fixture state.');
    }
    return { tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) };
}

if (fault === 'teleport-bank' || fault === 'no-pick') {
    const scan = BotSDK.prototype.scanGroundItems;
    BotSDK.prototype.scanGroundItems = async function (radius) {
        const rows = await scan.call(this, radius);
        if (radius === 10) {
            BotSDK.prototype.scanGroundItems = scan;
            const reachable = rows.filter(i => i.reachable === true && [1265, 1267, 1269, 1273, 1271, 1275].includes(i.id));
            auditEvent('check', 'heroes-lair-ground-scan', { ...verify(this.getState()), reachable });
        }
        return rows;
    };
}

if (fault === 'ground' && import.meta.main) {
    // Drop a real tool on the source tile and exit before the quest invocation.
    const { runScript } = await import('../../../../sdk/runner');
    const result = await runScript(async ({ sdk }) => {
        const s = await sdk.waitForReady();
        const before = verify(s);
        const pick = s.inventory.find(i => i.id === 1275);
        if (!pick || pick.count !== 1 || s.equipment.some(i => i.id === 1275)) throw new Error('Expected one rune pick.');
        const sent = await sdk.sendDropItem(pick.slot);
        if (!sent.success) throw new Error(sent.message);
        const after = await sdk.waitForCondition(v => !v.inventory.some(i => i.id === 1275));
        const item = (await sdk.scanGroundItems(10)).find(i => i.id === 1275 && i.reachable === true &&
            i.x === after.player?.worldX && i.z === after.player?.worldZ);
        if (!item) throw new Error('Missing reachable drop after the inventory changed.');
        auditEvent('check', 'heroes-lair-drop', { before, after: verify(after), slot: pick.slot,
            drop: { id: item.id, x: item.x, z: item.z, reachable: item.reachable } });
    }, { printState: false });
    if (!result.success) throw result.error ?? new Error('Lair drop setup failed.');
} else if (fault === 'teleport-bank') {
    // Observe the actual Falador scatter and debit without altering the travel action.
    const click = BotSDK.prototype.sendClickComponent;
    BotSDK.prototype.sendClickComponent = async function (id) {
        if (id !== 1170) return click.call(this, id);
        BotSDK.prototype.sendClickComponent = click;
        const before = verify(this.getState());
        const stop = this.onStateUpdate(s => {
            const p = s.player;
            if (!p || p.level !== 0 || Math.max(Math.abs(p.worldX - 2965), Math.abs(p.worldZ - 3378)) > 2 ||
                s.inventory.some(i => [555, 556, 563].includes(i.id))) return;
            stop();
            auditEvent('check', 'heroes-lair-teleport', { id, before, after: verify(s) });
        });
        return click.call(this, id);
    };
} else if (fault === 'movement') {
    const walk = BotActions.prototype.walkTo;
    BotActions.prototype.walkTo = async function (x, z, tolerance, options) {
        const sdk = this['sdk'];
        const s = sdk.getState();
        if (s?.player?.worldX !== 2840 || s.player.worldZ !== 3516 || s.player.level !== 0)
            return walk.call(this, x, z, tolerance, options);
        BotActions.prototype.walkTo = walk;
        auditEvent('setback', 'heroes-lair-fault', { ...verify(s), fault, target: { x, z }, dispatched: false });
        return { success: true, message: 'Suppressed approach to the first ladder' };
    };
} else if (fault === 'hidden' || fault === 'stale') {
    const scan = BotSDK.prototype.scanNearbyLocs;
    let hiddenTick: number | undefined;
    BotSDK.prototype.scanNearbyLocs = async function (radius) {
        const result = await scan.call(this, radius);
        const ladder = result.find(l => l.id === 1759 && l.x === 2848 && l.z === 3513 && l.level === 0);
        const s = this.getState();
        if (!ladder || radius !== 4 || s?.player?.worldX !== 2849 || s.player.worldZ !== 3513) return result;
        // Do not release a hidden ladder on another UI frame from the same tick.
        if (hiddenTick !== undefined) {
            if (s.tick <= hiddenTick) return result.filter(l => l !== ladder);
            BotSDK.prototype.scanNearbyLocs = scan;
            auditEvent('check', 'heroes-lair-visible', verify(s));
            return result;
        }
        const tick = s.tick;
        auditEvent('setback', 'heroes-lair-fault', { ...verify(s), fault, id: ladder.id, dispatched: false });
        if (fault === 'hidden') {
            hiddenTick = tick;
            return result.filter(l => l !== ladder);
        }
        BotSDK.prototype.scanNearbyLocs = scan;
        const age = BotSDK.prototype.getStateAge;
        BotSDK.prototype.getStateAge = function () {
            const frame = this.getState();
            if (!frame || frame.tick <= tick) return 3000;
            BotSDK.prototype.getStateAge = age;
            auditEvent('check', 'heroes-lair-fresh', verify(frame));
            return age.call(this);
        };
        return result;
    };
} else if (fault !== 'no-pick') {
    const send = BotSDK.prototype.sendInteractLoc;
    const marker = join(cache, '..', 'ladder-');
    let attempts = 0;
    BotSDK.prototype.sendInteractLoc = async function (x, z, id, option) {
        const target = fault === 'restart' ? x === 2827 && z === 3510 : x === 2848 && z === 3513;
        if (!target || id !== 1759 || option !== 1) return send.call(this, x, z, id, option);
        const s = this.getState();
        if (s?.player?.worldX !== x + 1 || s.player.worldZ !== z) throw new Error('Expected east-face approach.');
        const attempt = ++attempts;
        const prior = { ...verify(s), fault, attempt, x, z, id, option };
        if (fault === 'death') {
            if (!/^[12]$/.test(deaths ?? '')) throw new Error('Missing death count');
            if (attempt > Number(deaths)) return send.call(this, x, z, id, option);
            auditEvent('setback', 'heroes-lair-fault', { ...prior, dispatched: false });
            writeFileSync(marker + attempt, 'Ladder', { flag: 'wx' });
            return executionWait<never>(() => () => {});
        }
        BotSDK.prototype.sendInteractLoc = send;
        if (fault === 'zero' || fault === 'rejected') {
            const success = fault === 'zero';
            auditEvent('setback', 'heroes-lair-fault', { ...prior, success, dispatched: false });
            return { success, message: 'Suppressed ladder dispatch', reason: success ? undefined : 'rejected' };
        }
        const sent = await send.call(this, x, z, id, option);
        if (!sent.success) throw new Error(sent.message);
        const arrived = await this.waitForCondition(v => v.player?.worldX === x + 1 && v.player.worldZ === z + 6400 &&
            v.player.level === 0 && v.player.lifeId === prior.lifeId);
        const after = verify(arrived);
        if (fault === 'late') await this.waitForTicks(7);
        auditEvent('setback', 'heroes-lair-fault', { ...prior, dispatched: true, after,
            released: verify(this.getState()), signal: fault === 'restart' ? 'SIGTERM' : undefined });
        if (fault === 'restart') {
            process.kill(process.pid, 'SIGTERM');
            return new Promise<never>(() => {});
        }
        return sent;
    };
}
