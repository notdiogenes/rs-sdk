import { provisionCombatFood, hasPendingCombatFood, cookedSharkId } from './combat-food';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { inspectSlayerAssignment } from './inspect-slayer-assignment';
import { availableQuestTarget, fightQuestNpc, planQuestFight, withQuestProtection } from './quests/quest-combat';
import { walk } from './quests/shared';

const gear = ['Dragon longsword', 'Rune platebody', 'Rune platelegs', 'Rune kiteshield'] as const;
const bank = { x: 3152, z: 9578 };
const field = { x: 3156, z: 9545 };
const fight = { name: 'Otherworldly being', hitpoints: 66, incomingHit: 5, meleeLevel: 45, minimumFood: 1 };
const shark = /^shark$/i;

export async function slayOtherworldlyBeings(ctx: ScriptContext, targetLevel?: number) {
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    const initial = sdk.getState();
    if (!initial?.inGame || !initial.player || initial.player.isDead || sdk.getStateAge() > 10_000)
        throw new Error('A fresh living player is required');
    if (initial.player.combat.inCombat) throw new Error('Start outside combat');
    const inZanaris = initial.player.level === 0 && initial.player.worldX >= 3136 && initial.player.worldX <= 3263 &&
        initial.player.worldZ >= 9536 && initial.player.worldZ < 9600;
    if (initial.player.maxHp <= 80 || (!inZanaris && !hasPendingCombatFood()))
        throw new Error('Start in Zanaris with more than 80 maximum Hitpoints');
    if (!inZanaris) {
        if (!initial.equipment.some(item => /^dramen staff$/i.test(item.name)))
            throw new Error('Interrupted Zanaris food order requires the Dramen staff for return.');
        const returned = await bot.travelTo({ ...bank, level: 0 }, { tolerance: 2 });
        if (!returned.success) throw new Error(returned.message);
    }
    const life = initial.player.lifeId;
    const player = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Waiting for a fresh, living player state');
        return state.player;
    };
    const hasGear = (name: string) => sdk.getEquipment().some(item => item.name.toLowerCase() === name.toLowerCase());
    const sharks = () => sdk.countInventoryItems(shark);
    const assignment = async () => {
        await bot.dismissBlockingUI();
        const result = await inspectSlayerAssignment(ctx);
        if (result.remaining > 0 && !/^otherworldly beings$/i.test(result.target ?? ''))
            throw new Error(`Unexpected Slayer target ${result.target}`);
        return result;
    };
    const stock = async () => {
        reportTaskActivity('Preparing gear and food at Zanaris Bank');
        await walk(ctx, bank.x, bank.z, 2);
        const opened = await bot.openBank();
        if (!opened.success) throw new Error(opened.message);
        try {
            const deficit = Math.max(0, 18 - sharks());
            if ((sdk.findBankItem(shark)?.count ?? 0) < deficit || hasPendingCombatFood()) {
                // Entering Zanaris again requires the staff to be worn. Keep
                // this temporary travel loadout through the production detour.
                if (!hasGear('Dramen staff')) {
                    if (!sdk.findInventoryItem(/^dramen staff$/i)) {
                        const staff = sdk.findBankItem(/^dramen staff$/i);
                        if (!staff) throw new Error('A Dramen staff is needed for the Zanaris food return route.');
                        const withdrawn = await bot.withdrawItem(staff, 1);
                        if (!withdrawn.success) throw new Error(withdrawn.message);
                    }
                    await bot.closeBank();
                    const equipped = await bot.equipItem(/^dramen staff$/i);
                    if (!equipped.success || !hasGear('Dramen staff')) throw new Error('Dramen staff was not equipped.');
                    const reopened = await bot.openBank();
                    if (!reopened.success) throw new Error(reopened.message);
                }
                await provisionCombatFood(ctx, { missing: deficit, acceptable: item => item.id === cookedSharkId });
            }
            for (const name of gear) {
                if (hasGear(name) || sdk.findInventoryItem(new RegExp(`^${name}$`, 'i'))) continue;
                const item = sdk.findBankItem(new RegExp(`^${name}$`, 'i'));
                if (!item) throw new Error(`Required equipment is missing: ${name}`);
                const result = await bot.withdrawItem(item, 1);
                if (!result.success) throw new Error(result.message);
            }
            const remaining = Math.max(0, 18 - sharks());
            if (remaining) {
                const food = sdk.findBankItem(shark);
                if (!food || food.count < remaining) throw new Error(`Need ${remaining} banked sharks`);
                const result = await bot.withdrawItem(food, remaining);
                if (!result.success) throw new Error(result.message);
            }
        } finally {
            await bot.closeBank();
        }
        for (const name of gear) {
            if (hasGear(name)) continue;
            const result = await bot.equipItem(new RegExp(`^${name}$`, 'i'));
            if (!result.success || !hasGear(name)) throw new Error(`Unable to equip ${name}: ${result.message}`);
        }
        while (player().hp <= 80) {
            const result = await bot.eatFood(shark);
            if (!result.success) throw new Error(`Unable to recover health: ${result.message}`);
        }
        auditEvent('milestone', 'slayer-loadout-ready', { food: sharks(), equipment: gear, state: auditFrame(sdk.getState()) });
    };
    let task = await assignment();
    if (!task.remaining) return;
    await stock();
    while (task.remaining > 0) {
        if (sharks() < 5 || player().hp <= 65 || !gear.every(hasGear)) await stock();
        reportTaskActivity('Fighting otherworldly beings in Zanaris');
        await walk(ctx, field.x, field.z, 4);
        const state = sdk.getState();
        if (!state || !gear.every(hasGear) || sharks() < 1 || player().hp <= 65)
            throw new Error('Combat safety checks did not pass');
        const target = availableQuestTarget(state, 126);
        if (!target) { await sdk.waitForTicks(2); continue; }
        const plan = planQuestFight(ctx, fight, { meals: shark });
        const before = task.remaining;
        await withQuestProtection(ctx, ['protect_from_melee'], () => fightQuestNpc(ctx, target, fight, plan, {
            retreat: () => walk(ctx, 3156, 9557, 2),
            protectedFromDamage: () => gear.every(hasGear) && sdk.getStateAge() <= 10_000 &&
                !!sdk.getState()?.player && (sdk.getState()!.player!.hp > 35) &&
                (sharks() > 0 || sdk.getState()!.player!.hp > 70),
            meals: shark, maxAttempts: Infinity, maxNoDamageChecks: Infinity,
        }));
        while (player().combat.inCombat) {
            if (player().hp <= 65) {
                if (!sharks()) {
                    await walk(ctx, 3156, 9557, 2);
                    throw new Error('No food while waiting for combat to clear');
                }
                const result = await bot.eatFood(shark);
                if (!result.success) throw new Error(`Unable to eat while waiting: ${result.message}`);
            }
            await sdk.waitForTicks(2);
        }
        if (targetLevel !== undefined && (sdk.getSkill('Slayer')?.baseLevel ?? 0) >= targetLevel) {
            await walk(ctx, bank.x, bank.z, 2);
            return;
        }
        task = await assignment();
        auditEvent('milestone', 'slayer-progress', { before, remaining: task.remaining, state: auditFrame(sdk.getState()) });
    }
    reportTaskActivity('Slayer assignment complete');
    auditEvent('milestone', 'slayer-task-complete', { state: auditFrame(sdk.getState()) });
    await walk(ctx, bank.x, bank.z, 2);
}

if (import.meta.main) {
    const result = await runScript(slayOtherworldlyBeings, { printState: false });
    if (!result.success) process.exitCode = 1;
}
