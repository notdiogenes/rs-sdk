import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { carriedMiningPickaxe } from '../../sdk/mining-tools';
import { countItems } from '../../sdk/action-quantity';
import { activity, isActivity, onTutorial, type ActivityId } from '../dashboard-task-catalog';
import { reportTaskActivity } from '../dashboard-task-activity';
import { interruptedGnomeLap } from '../gnome-agility-course';
import { inGnomeStronghold } from './gnome-stronghold';
import { reconcileBankLoadout, type Loadout } from './loadout';
import { openNearestQuestBank } from './quests/shared';

/** Fresh quest contracts correspond to the existing controller's initial
 * requirements. Resumed quests must use their journal-specific checkpoint. */
const freshQuests = new Set<ActivityId>([
    'cooks-assistant', 'sheep-shearer', 'dorics-quest', 'romeo-and-juliet', 'restless-ghost',
]);

export function activityLoadoutOwner(task: ActivityId) {
    if (activity(task).script === 'train-agility-gnome.ts') return 'agility' as const;
    if (freshQuests.has(task)) return 'fresh-quest' as const;
    return 'checkpoint' as const;
}

export function freshActivityLoadout(ctx: ScriptContext, task: ActivityId): Loadout | undefined {
    const state = ctx.sdk.getState();
    if (!state) return;
    const held = (id: number) => countItems(state.inventory, id);
    const worn = (id: number) => state.equipment.some(item => item.id === id);
    const retain = new Map<number, number>();
    const keepWorn = new Set<number>();
    let freeSlots = 28;
    switch (task) {
        case 'train-agility-gnome': break;
        case 'cooks-assistant':
            for (const id of [1933, 1944, 1927]) retain.set(id, 1);
            if (!held(1933)) { retain.set(1931, 1); retain.set(1947, 1); }
            if (!held(1927)) retain.set(1925, 1);
            freeSlots = 23;
            break;
        case 'sheep-shearer':
            retain.set(1759, 20);
            retain.set(1737, Math.max(0, 20 - held(1759)));
            retain.set(1735, 1);
            retain.set(995, Infinity);
            freeSlots = 6;
            break;
        case 'dorics-quest': {
            retain.set(434, 6); retain.set(436, 4); retain.set(440, 2);
            const pick = carriedMiningPickaxe(state);
            if (pick && (held(434) < 6 || held(436) < 4 || held(440) < 2)) {
                if (worn(pick.id)) keepWorn.add(pick.id);
                else retain.set(pick.id, 1);
            }
            freeSlots = 15;
            break;
        }
        case 'romeo-and-juliet':
            for (const id of [753, 755, 756]) retain.set(id, 1);
            freeSlots = 25;
            break;
        case 'restless-ghost':
            if (worn(552)) keepWorn.add(552); else retain.set(552, 1);
            retain.set(553, 1);
            freeSlots = 26;
            break;
        default: return;
    }
    return { retain: id => retain.get(id) ?? 0, keepEquipment: item => keepWorn.has(item.id), freeSlots };
}

/** Every fleet-owned launch assesses observed loadout. Unknown or special
 * travel/stage requirements explicitly defer to the owning controller: a
 * missing declaration is not permission to remove a recovery/combat kit. */
export async function prepareManagedActivity(ctx: ScriptContext, task: string) {
    if (!isActivity(task)) throw new Error('Unknown managed loadout activity: ' + task);
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    const state = sdk.getState();
    if (!state?.inGame || !state.player || sdk.getStateAge() > 10_000 || state.player.isDead)
        throw new Error('Managed activity requires fresh living player state.');
    const player = state.player;
    const owner = activityLoadoutOwner(task);
    // Limit generic detours to the known eastern mainland or an already
    // confirmed bank. Other areas may need a boat, door, ladder or quest exit.
    const mainland = player.worldX >= 2900 && player.worldX <= 3300 &&
        player.worldZ >= 3100 && player.worldZ <= 3550;
    const safe = !player.combat?.inCombat && player.level === 0 && (mainland || state.bank.isOpen) &&
        !onTutorial(player.worldX, player.worldZ) && !interruptedGnomeLap(player) && !inGnomeStronghold(ctx) &&
        (player.hp > 0 && player.hp === player.maxHp);
    const journal = activity(task).journal;
    const fresh = journal === undefined || state.questJournal?.[journal] === 'not-started';
    const protectedJournal = !state.questJournal || Object.values(state.questJournal).includes('in-progress');
    const loadout = freshActivityLoadout(ctx, task);
    if (!loadout || !safe || protectedJournal || !fresh) {
        const reason = owner === 'checkpoint' ? 'activity-owned-checkpoint' : !safe ? 'unsafe-bank-detour' : 'protected-quest-journal';
        reportTaskActivity('Assess activity loadout', { outcome: reason === 'activity-owned-checkpoint'
            ? 'Banking belongs to the activity controller.' : 'Preserve the current kit until a legal checkpoint.' });
        auditEvent('decision', 'activity-loadout-assessment', { task, outcome: 'deferred-to-controller',
            reason,
            occupiedSlots: state.inventory.length, equipped: state.equipment.map(({id,slot})=>({id,slot})) });
        return;
    }
    try {
        await reconcileBankLoadout(ctx, loadout, () => openNearestQuestBank(ctx));
    } finally {
        if (sdk.isBankOpen()) {
            await bot.closeBank();
            if (sdk.isBankOpen()) throw new Error('Could not close the activity preparation bank.');
        }
    }
}
