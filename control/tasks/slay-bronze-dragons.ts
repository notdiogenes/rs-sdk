import { provisionCombatFood, cookedSharkId } from './combat-food';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { executionContext } from '../../sdk/execution-context';
import { Spells } from '../../sdk/spells';
import { PRAYER_INDICES } from '../../sdk/types';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { reportTaskActivity } from '../dashboard-task-activity';
import { inspectSlayerAssignment } from './inspect-slayer-assignment';

const food = /^shark$/i;
const potion = /^prayer potion\([1-4]\)$/i;
const shieldId = 1540;
const overhead = PRAYER_INDICES.protect_from_melee;

export async function slayBronzeDragons(ctx: ScriptContext, targetLevel?: number) {
    const {sdk, bot} = ctx;
    await sdk.waitForReady();
    const initial = sdk.getState();
    if (!initial?.inGame || !initial.player || initial.player.isDead || initial.player.combat.inCombat || sdk.getStateAge() > 10000 || initial.player.hp < 75)
        throw new Error('Start with a healthy, fresh player outside combat at a bank');
    const life = initial.player.lifeId;
    const player = () => {
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10000)
            throw new Error('No fresh living player state');
        return s.player;
    };
    const count = (pattern: RegExp) => sdk.countInventoryItems(pattern);
    const shield = () => sdk.getEquipment().some(i => i.id === shieldId);
    const prayer = () => sdk.getPrayerState();
    const teleportRunes = () => count(/^air rune$/i) >= 3 && count(/^fire rune$/i) >= 1 && count(/^law rune$/i) >= 1;
    async function escape() {
        if (!teleportRunes()) throw new Error('Emergency teleport runes missing');
        await bot.closeInterface();
        const sent = await sdk.sendClickComponent(Spells.VARROCK_TELEPORT);
        if (!sent.success) throw new Error(`Teleport failed: ${sent.message}`);
        const arrived = await sdk.waitForCondition(s => !!s.player && s.player.worldZ < 5000 && s.player.worldX >= 3200 && s.player.worldX <= 3225 && s.player.worldZ >= 3410 && s.player.worldZ <= 3440, 12000, {expectedTimeout:true});
        if (!arrived) throw new Error('Emergency teleport arrival was not observed');
        auditEvent('milestone','bronze-teleport',{state:auditFrame(sdk.getState())});
    }
    async function drink() {
        const before = prayer()?.prayerPoints ?? 0;
        const item = sdk.findInventoryItem(potion);
        const op = item?.optionsWithIndex.find(o => /^drink$/i.test(o.text));
        if (!item || !op) return false;
        const sent = await sdk.sendUseItem(item.slot, op.opIndex);
        if (!sent.success) return false;
        const restored = await sdk.waitForCondition(s => s.prayers.prayerPoints > before, 5000, {expectedTimeout:true});
        return !!restored;
    }
    async function protect() {
        while (!prayer()?.activePrayers[overhead]) {
            if ((prayer()?.prayerPoints ?? 0) < 35 && !await drink()) throw new Error('Not enough prayer or prayer potions');
            const enabled = await bot.activatePrayer('protect_from_melee');
            if (enabled.success && prayer()?.activePrayers[overhead]) return;
            if (enabled.reason === 'level_too_low' || enabled.reason === 'no_prayer_points') throw new Error(enabled.message);
            if (player().combat.inCombat) { await escape(); throw new Error('Prayer could not be restored during combat'); }
            auditEvent('setback','bronze-prayer-retry',{message:enabled.message,prayer:prayer(),skill:sdk.getSkill('Prayer'),messages:sdk.getState()?.gameMessages.filter(m=>!m.sender).slice(-8).map(m=>m.text),state:auditFrame(sdk.getState())});
            await sdk.waitForTicks(4);
        }
    }
    async function stopPrayer() {
        if (prayer()?.activePrayers[overhead]) await bot.deactivatePrayer('protect_from_melee');
    }
    async function replenish() {
        if (player().combat.inCombat) throw new Error('Cannot bank while in combat');
        await stopPrayer();
        const opened = await bot.openBank();
        if (!opened.success) throw new Error(opened.message);
        const withdraw = async (name: string, minimum: number) => {
            const rx = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`, 'i');
            const missing = minimum - count(rx);
            if (missing <= 0) return;
            const item = sdk.findBankItem(rx);
            if (!item || item.count < missing) throw new Error(`Bank needs ${missing} ${name}`);
            const result = await bot.withdrawItem(item, missing);
            if (!result.success) throw new Error(result.message);
        };
        try {
            const gems = count(/^enchanted gem$/i);
            if (gems > 1) await bot.depositItem(/^enchanted gem$/i, gems-1);
            if (!shield() && !sdk.findInventoryItem(/^dragonfire shield$/i)) await withdraw('Dragonfire shield',1);
        } finally { await bot.closeBank(); }
        if (!shield()) {
            const equipped = await bot.equipItem(/^dragonfire shield$/i);
            if (!equipped.success || !shield()) throw new Error('Dragonfire shield could not be equipped');
        }
        const bank2 = await bot.openBank(); if (!bank2.success) throw new Error(bank2.message);
        try {
            if (sdk.findInventoryItem(/^rune kiteshield$/i)) await bot.depositItem(/^rune kiteshield$/i,-1);
            if (sdk.findInventoryItem(/^vial$/i)) await bot.depositItem(/^vial$/i,-1);
            await withdraw('Enchanted gem',1);
            await withdraw('Rune axe',1);
            await withdraw('Coins',5000);
            await withdraw('Air rune',100);
            await withdraw('Fire rune',20);
            await withdraw('Law rune',20);
            const existingPotions = count(potion);
            if (existingPotions < 3) {
                const available = sdk.findBankItem(/^prayer potion\(3\)$/i);
                const amount = Math.min(3-existingPotions, available?.count ?? 0, 28-sdk.getInventory().length);
                if (amount > 0 && available) await bot.withdrawItem(available,amount);
            }
            await provisionCombatFood(ctx, { missing: Math.max(0, 18 - count(food)),
                acceptable: item => item.id === cookedSharkId, reserveCoins: 5000 });
            await withdraw('Shark',18);
        } finally { await bot.closeBank(); }
        while (player().hp <= 90) {
            const eaten = await bot.eatFood(food); if (!eaten.success) throw new Error('Could not restore health');
        }
        if (!shield() || !teleportRunes() || count(food) < 14 || count(potion) < 2) throw new Error('Combat supplies were not verified');
        auditEvent('milestone','bronze-loadout',{food:count(food),potions:count(potion),state:auditFrame(sdk.getState())});
    }
    async function guardedTravel(x:number,z:number,needsPrayer=false) {
        for (;;) {
            if (needsPrayer) await protect();
            else await stopPrayer();
            const controller = new AbortController();
            const parent = executionContext.getStore();
            let done = false; let outcome: {success:boolean;message:string}|undefined; let err:unknown;
            const running = executionContext.run({...parent,signal:controller.signal}, () => bot.travelTo({x,z,level:0},{tolerance:1}))
                .then(r => {outcome=r;done=true;}, e => {err=e;done=true;});
            let reason = '';
            while (!done) {
                const p = player();
                if (!shield() || !teleportRunes() || p.hp <= 65 || count(food) < 4) reason='emergency';
                else if (p.hp <= 80) reason='eat';
                else if (needsPrayer && ((prayer()?.prayerPoints ?? 0) < 25 || !prayer()?.activePrayers[overhead])) reason='prayer';
                if (reason) { controller.abort(new Error(reason)); break; }
                await sdk.waitForTicks(1);
            }
            await running;
            if (reason === 'emergency') { await escape(); throw new Error('Returned to Varrock after travel safety gate'); }
            if (reason === 'eat') { const e=await bot.eatFood(food); if (!e.success) { await escape(); throw new Error('Could not eat during travel'); } continue; }
            if (reason === 'prayer') { if ((prayer()?.prayerPoints ?? 0) < 25 && !await drink()) { await escape(); throw new Error('Could not restore prayer during travel'); } continue; }
            if (err || !outcome?.success) {
                await sdk.waitForTicks(2);
                const p = player();
                if (p.level === 0 && Math.max(Math.abs(p.worldX-x), Math.abs(p.worldZ-z)) <= 1) {
                    auditEvent('milestone','bronze-late-arrival',{destination:{x,z},state:auditFrame(sdk.getState())});
                    return;
                }
                if (p.level === 1 && p.worldX >= 2772 && p.worldX <= 2778 && p.worldZ >= 3231 && p.worldZ <= 3237 && p.hp > 80) {
                    auditEvent('setback','bronze-ship-handoff-retry',{message:String(err ?? outcome?.message),state:auditFrame(sdk.getState())});
                    await bot.dismissBlockingUI();
                    await sdk.waitForTicks(4);
                    continue;
                }
                await escape(); throw new Error(`Travel did not finish: ${String(err ?? outcome?.message)}`);
            }
            return;
        }
    }
    async function task() {
        const a = await inspectSlayerAssignment(ctx);
        if (a.remaining && !/^bronze dragons$/i.test(a.target ?? '')) throw new Error(`Unexpected assignment: ${a.target}`);
        return a;
    }
    let assignment = await task();
    if (!assignment.remaining) return;
    process.env.NAV_TELEPORTS = '0';
    for (;;) {
        reportTaskActivity('Preparing for bronze dragons');
        const prepared = shield() && teleportRunes() && count(food) >= 14 && count(potion) >= 2 &&
            count(/^coins$/i) >= 875 && !!sdk.findInventoryItem(/^rune axe$/i);
        if (!prepared) {
            const at = player();
            if (at.worldZ < 5000 && at.worldX >= 3170 && at.worldX <= 3260 && at.worldZ >= 3400 && at.worldZ <= 3450) {
                const bank = await bot.travelTo({x:3185,z:3436,level:0},{tolerance:2});
                if (!bank.success) throw new Error('Could not reach Varrock bank: '+bank.message);
            }
            await replenish();
        }
        const start = player();
        if (start.worldX >= 3140 && start.worldX <= 3270 && start.worldZ >= 9536 && start.worldZ < 9600) await escape();
        const surface = player();
        if (surface.worldX >= 3170 && surface.worldX <= 3260 && surface.worldZ >= 3400 && surface.worldZ <= 3450 && count(/^air rune$/i) >= 8 && count(/^law rune$/i) >= 2) {
            await sdk.waitForTicks(5);
            const sent = await sdk.sendClickComponent(Spells.CAMELOT_TELEPORT);
            if (sent.success) {
                const landed = await sdk.waitForCondition(s => !!s.player && s.player.worldX >= 2750 && s.player.worldX <= 2765 && s.player.worldZ >= 3470 && s.player.worldZ <= 3485, 12000, {expectedTimeout:true});
                auditEvent('check','bronze-camelot-teleport',{outcome:landed?'complete':'unconfirmed',state:auditFrame(sdk.getState())});
            }
        }
        reportTaskActivity('Travelling to bronze dragons with protection');
        await guardedTravel(2683,3272);
        await guardedTravel(2772,3234);
        await guardedTravel(2743,3153);
        await guardedTravel(2720,9482,true);
        const startXp = sdk.getSkillXp('Slayer');
        if (startXp === null) { await escape(); throw new Error('Slayer XP unavailable'); }
        let previousKills = 0; let lastAttackTick = -100;
        reportTaskActivity('Fighting bronze dragons');
        for (;;) {
            const p = player(); const s = sdk.getState()!;
            if (!shield() || !teleportRunes() || p.hp <= 65 || count(food) < 4) { await escape(); break; }
            if (p.hp <= 85) { const e=await bot.eatFood(food); if (!e.success) { await escape(); break; } await sdk.waitForTicks(1); continue; }
            if ((prayer()?.prayerPoints ?? 0) < 25) { if (!await drink()) { await escape(); break; } }
            if (!prayer()?.activePrayers[overhead]) { const a=await bot.activatePrayer('protect_from_melee'); if (!a.success) { await escape(); break; } }
            const xp = sdk.getSkillXp('Slayer') ?? startXp;
            const kills = Math.floor((xp-startXp)/1220);
            if (kills > previousKills) { previousKills=kills; auditEvent('milestone','bronze-kill-credit',{kills,slayerXp:xp,state:auditFrame(s)}); }
            if (kills >= assignment.remaining || (targetLevel !== undefined && (sdk.getSkill('Slayer')?.baseLevel ?? 0) >= targetLevel)) { await escape(); break; }
            const target = s.nearbyNpcs.find(n => n.id === 1590 && n.index === p.combat.targetIndex && n.hp !== 0)
                ?? s.nearbyNpcs.filter(n=>n.id===1590 && n.hp!==0 && n.reachable!==false && !n.inCombat).sort((a,b)=>a.distance-b.distance)[0];
            if (target && (!p.combat.inCombat || p.combat.targetIndex !== target.index) && s.tick-lastAttackTick>=8) {
                const op = target.optionsWithIndex.find(o => /^attack$/i.test(o.text));
                if (op) { await sdk.sendInteractNpc(target.index,op.opIndex); lastAttackTick=s.tick; }
            }
            await sdk.waitForTicks(1);
        }
        await stopPrayer();
        while (player().combat.inCombat) await sdk.waitForTicks(2);
        assignment = await task();
        auditEvent('milestone','bronze-progress',{...assignment,state:auditFrame(sdk.getState())});
        const bank = await bot.travelTo({x:3253,z:3420,level:0},{tolerance:3});
        if (!bank.success) throw new Error('Could not reach Varrock bank: '+bank.message);
        if (targetLevel !== undefined && (sdk.getSkill('Slayer')?.baseLevel ?? 0) >= targetLevel) return;
        if (!assignment.remaining) { auditEvent('milestone','bronze-task-complete',{state:auditFrame(sdk.getState())}); return; }
    }
}
if (import.meta.main) { const r=await runScript(slayBronzeDragons,{printState:false}); if(!r.success) process.exitCode=1; }
