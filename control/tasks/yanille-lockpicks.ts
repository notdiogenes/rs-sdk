import type { ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { reportTaskActivity } from '../dashboard-task-activity';
import { defineFleetTask, taskEnv } from '../fleet-task';
import { reportBankStockTarget } from './bank-stock';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const PICK = 1523, KNIFE = 946, LOAD = 27;

export async function collect({ bot, sdk }: ScriptContext, requested?: number, clearBag = false, bankTarget?: number, checkpoint?: TaskCheckpoint) {
    if (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 1))
        throw Error('Expected a positive lockpick count');
    if (bankTarget !== undefined && (!Number.isSafeInteger(bankTarget) || bankTarget < 1 || bankTarget > 100_000))
        throw Error('Choose a lockpick bank total from 1 to 100,000');
    await sdk.waitForReady();
    const player = () => sdk.getState()!.player!;
    const x = () => player().worldX,
        z = () => player().worldZ;
    const held = () => sdk.getInventory().filter((i) => i.id === PICK).length;
    const stock = () => sdk.getBankItems().find((i) => i.id === PICK)?.count ?? 0;
    const log = (event: string, data = {}) => {
        const entry = { event, tick: sdk.getState()!.tick, x: x(), z: z(), held: held(), ...data };
        auditEvent('task-event', 'yanille-' + event, entry);
        if (!clearBag) console.log(JSON.stringify(entry));
    };
    const check = (result: { success: boolean; message: string }) => {
        if (!result.success) throw Error(result.message);
    };
    const walk = async (a: number, b: number, tolerance = 0) => check(await bot.walkTo(a, b, tolerance));
    async function cross(id: number, a: number, b: number, done: () => boolean) {
        for (let retry = 0; retry < 3 && !done(); retry++) {
            log('cross', { id, a, b, retry });
            await sdk.sendInteractLoc(a, b, id, 1);
            for (let i = 0; i < 20 && !done(); i++) await sdk.waitForTicks(1);
        }
        if (!done()) throw Error(`Failed to cross ${id} from ${x()},${z()}`);
        await sdk.waitForTicks(2);
    }
    async function cutWeb() {
        for (let i = 0; i < 20; i++) {
            if (!sdk.getNearbyLoc(2569, 3118, 733)) return;
            const knife = sdk.getInventory().find((i) => i.id === KNIFE);
            if (!knife) throw Error('Missing knife');
            await sdk.sendUseItemOnLoc(knife.slot, 2569, 3118, 733);
            await sdk.waitForTicks(4);
        }
        throw Error('Could not cut entrance web');
    }
    async function enter() {
        await walk(2569, 3117);
        await cutWeb();
        await cross(1733, 2569, 3122, () => z() === 9525);
        await walk(2580, 9520);
        await cross(2303, 2580, 9519, () => z() === 9512);
        await walk(2598, 9495);
        await cross(2321, 2597, 9494, () => z() === 9489);
        await walk(2620, 9496, 1);
        await cross(1728, 2620, 9497, () => z() === 9566);
        await walk(2615, 9571);
        log('spawn');
    }
    async function leave() {
        reportTaskActivity('Returning to Yanille bank');
        await walk(2620, 9566, 1);
        await cross(1729, 2620, 9562, () => z() === 9496);
        // Stop short so the walker does not cross and then try to come back.
        await walk(2606, 9486, 2);
        await cross(2559, 2601, 9482, () => z() === 9481);
        await cross(1734, 2603, 9478, () => z() === 3078);
    }
    if (clearBag) {
        if (sdk.getSkill('Agility')?.baseLevel !== 99)
            throw Error('Yanille lockpick collection requires 99 Agility');
        if (player().level === 0 && x() >= 2613 && x() <= 2623 && z() >= 9564 && z() <= 9571) await leave();
        else if (player().level !== 0 || x() < 2608 || x() > 2617 || z() < 3087 || z() > 3098)
            check(await bot.travelTo({ x: 2612, z: 3093, level: 0 }, { tolerance: 2 }));
    }
    await walk(2612, 3093, 2);
    check(await bot.openBank());
    if (clearBag) {
        reportTaskActivity('Banking backpack before collecting lockpicks');
        for (const id of new Set(sdk.getInventory().map(i => i.id))) {
            const item = sdk.getInventory().find(i => i.id === id);
            if (item) check(await bot.depositItem(item));
        }
        await sdk.waitForTicks(2);
        if (sdk.getInventory().length) throw Error('Backpack not empty after deposit');
        log('baseline', { bank: stock() });
    }
    // Keep any pre-existing picks out of the new collection count.
    const carried = sdk.getInventory().find((i) => i.id === PICK);
    if (carried) {
        check(await bot.depositItem(carried));
        if (held()) throw Error('Could not bank existing lockpicks');
    }
    const startingStock = stock();
    if (bankTarget !== undefined && startingStock >= bankTarget) {
        reportBankStockTarget(startingStock, bankTarget, { item: PICK });
        check(await bot.closeBank());
        return;
    }
    if (!sdk.getInventory().some((i) => i.id === KNIFE)) {
        const knife = sdk.getBankItems().find((i) => i.id === KNIFE);
        if (!knife) throw Error('Need a knife in inventory or bank');
        check(await bot.withdrawItem(knife, 1));
    }
    check(await bot.closeBank());
    const count = requested ?? 28 - sdk.getInventory().length;
    if (!count) throw Error('No backpack space');
    let banked = 0;
    let remaining = bankTarget === undefined ? count : bankTarget - startingStock;
    while (remaining > 0) {
        const target = Math.min(28 - sdk.getInventory().length, remaining);
        if (!target) throw Error('No backpack space');
        if (clearBag && sdk.getInventory().length !== 1) throw Error('Expected only the knife in the backpack');
        reportTaskActivity(`Travelling to Yanille for lockpicks — ${banked} banked`);
        await enter();
        let last = sdk.getState()!.tick;
        while (held() < target) {
            const pick = sdk.getGroundItems().find((i) => i.id === PICK && i.x === 2615 && i.z === 9571);
            if (sdk.getState()!.tick - last > 500) throw Error('No pickup in 500 ticks');
            if (!pick) {
                await sdk.waitForTicks(1);
                continue;
            }
            const before = held();
            await bot.pickupItem(pick);
            if (held() > before) {
                last = sdk.getState()!.tick;
                log('pickup', { banked });
                reportTaskActivity(`Yanille lockpicks — ${banked} banked and ${held()} carried`);
            } else await sdk.waitForTicks(2);
        }
        await leave();
        await walk(2612, 3093, 2);
        check(await bot.openBank());
        const before = stock();
        check(await bot.depositItem(sdk.getInventory().find((i) => i.id === PICK)!));
        await sdk.waitForTicks(2);
        if (held() || stock() !== before + target) throw Error('Bank count mismatch');
        banked += target;
        log('deposit', { before, after: stock(), banked });
        reportTaskActivity(`Yanille lockpicks — ${banked} banked`);
        const observedStock = stock();
        if (bankTarget !== undefined && observedStock >= bankTarget) {
            reportBankStockTarget(observedStock, bankTarget, { item: PICK });
            check(await bot.closeBank());
            return;
        }
        remaining = bankTarget === undefined ? count - banked : bankTarget - observedStock;
        check(await bot.closeBank());
        if (remaining > 0) await checkpoint?.();
    }
}

// The Managed plan supplies an absolute bank-stock target. An Agent launch
// without a target retains the original four-load behavior.
export const runFleetTask = defineFleetTask(withTaskUpdateCheckpoints((ctx, checkpoint) => {
    const target = taskEnv().RS_ACTIVITY_BANK_TARGET;
    return collect(ctx, 4 * LOAD, true, target ? Number(target) : undefined, checkpoint);
}), { printState: false });

if (import.meta.main) {
    const run = await runFleetTask();
    if (!run.success) process.exitCode = 1;
}
