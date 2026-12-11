import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { ensureBread, ensureFood, ensureMerlinGear, ensureMerlinTool, ensureBatBones } from '../supply-requirements';
import { eligibleMerlinMaces, hasMerlinGear as weapon } from '../merlin-gear';
import { mealCount, mealWithdrawals } from '../food';
import { questFood, questSkill } from './quest-combat';
import { prepareQuestStep, questPhase, type QuestContext } from './shared';

export { nearMerlinsBeehives, merlinsWaxPage } from '../merlin-tools';
export { nearMerlinsBatGround } from '../merlin-bones';

const bank = [2809, 3441] as const;
const catherbyCoinSource = [2803, 3431] as const;
export const merlinsTinderboxId = 590;
const tinderboxItem = { id: merlinsTinderboxId, name: 'Tinderbox' };
const kitItems = /^(?:Coins|Bread|Bucket|Insect repellent|Tinderbox|.* mace|.* longsword|.* platebody|.* platelegs|.* full helm|.* kiteshield|Bat bones|(?:Lit )?Black candle|Excalibur)$/i;
const keep = new RegExp(kitItems.source + '|' + questFood.source, 'i');
const armour = [
    { id: 1123, name: 'Adamant platebody' }, { id: 1073, name: 'Adamant platelegs' },
    { id: 1161, name: 'Adamant full helm' }, { id: 1199, name: 'Adamant kiteshield' },
];
const items = [
    { id: 2309, name: 'Bread' }, { id: 1925, name: 'Bucket' },
    { id: 28, name: 'Insect repellent' }, tinderboxItem,
];
const minimumFood = 3;
const keepForBones = new RegExp(`${keep.source}|^Bucket of wax$`, 'i');
const count = ({ sdk }: QuestContext, id: number) => sdk.getInventory()
    .reduce((total, item) => total + (item.id === id ? item.count : 0), 0);
const foodCount = ({ sdk }: QuestContext) => mealCount(sdk.getInventory());
const hasCarriedMace = (ctx: QuestContext) => eligibleMerlinMaces(ctx).some(item => count(ctx, item.id) > 0);

function readyExceptBread(ctx: QuestContext) {
    return weapon(ctx) && foodCount(ctx) >= minimumFood && items.every(item => item.id === 2309 || count(ctx, item.id) >= 1);
}

export function merlinsLoadoutReady(ctx: QuestContext) {
    return readyExceptBread(ctx) && count(ctx, 2309) >= 1;
}

async function prepareBankLoadout(ctx: QuestContext) {
    const { sdk } = ctx;
    const startInventory = sdk.getInventory();
    const entry = auditFrame(sdk.getState());
    let remaining: ReadonlyMap<number, number> | undefined;
    const bankOptions = { bank, keep };
    const missing = items.filter(item => !count(ctx, item.id));
    const needsFood = Math.max(0, minimumFood - foodCount(ctx));
    const needGear = !weapon(ctx) && !hasCarriedMace(ctx);
    const eligible = eligibleMerlinMaces(ctx);
    const requested = missing.map(item => ({ ...item, count: 1 }));
    if (needGear && eligible.length) requested.push({ id: eligible[0]!.id, name: eligible[0]!.name, count: 1 });
    await prepareQuestStep(ctx, {
        ...bankOptions,
        slots: missing.length + needsFood + Number(needGear),
        withdraw: requested,
        selectWithdrawals: stock => {
            const result = missing.map(item => ({ ...item, count: 1 }));
            const existing = sdk.getEquipment();
            let slots = 28 - sdk.getInventory().length - missing.length - needsFood;
            if (needGear) {
                const preferred = eligible.find(item => stock.some(entry => entry.id === item.id && entry.count > 0));
                if (preferred) result.push({ id: preferred.id, name: preferred.name, count: 1 });
                slots--;
            }
            for (const item of armour) {
                if (slots <= 0 || count(ctx, item.id) || existing.some(entry => entry.id === item.id)) continue;
                if (stock.some(entry => entry.id === item.id && entry.count > 0)) {
                    result.push({ ...item, count: 1 });
                    slots--;
                }
            }
            result.push(...mealWithdrawals(sdk.getInventory(), stock, minimumFood));
            return result;
        },
        observeBank: stock => {
            remaining = new Map(stock.map(item => [item.id, item.count]));
            const carried = sdk.getInventory();
            const observed = new Set([...startInventory, ...carried].map(item => item.id));
            auditEvent('check', 'merlins-crystal-preparation-bank', {
                freeSlots: 28 - carried.length,
                inventory: [...observed].map(id => ({ id, carried: count(ctx, id),
                    banked: stock.filter(item => item.id === id).reduce((total, item) => total + item.count, 0) })),
            });
        },
    });
    if (remaining) {
        const record = (goal: string, itemId?: number) => {
            const acquired = Number(itemId !== undefined && count(ctx, itemId) > 0);
            auditEvent(acquired ? 'milestone' : 'setback', 'requirement-source-outcome', {
                goal, itemId, source: 'bank', path: [{ goal, source: 'bank' }], target: 1, requested: 1,
                before: 0, after: acquired, acquired, remaining: 1 - acquired, state: entry,
                resultState: auditFrame(sdk.getState()), outcome: acquired ? 'complete' : 'failed',
                reason: acquired ? undefined : 'No eligible item after combined withdrawal', coinsSpent: 0,
            });
        };
        if (needGear) record('mace', eligible.find(item => count(ctx, item.id))?.id);
        for (const [id, goal] of [[590, 'tinderbox'], [1925, 'bucket'], [28, 'repellent']] as const) {
            if (missing.some(item => item.id === id)) record(goal, id);
        }
    }
    if (remaining && needsFood) {
        const before = mealCount(startInventory), after = foodCount(ctx);
        const acquired = after - before, deficit = Math.max(0, minimumFood - after);
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            goal: 'food', source: 'bank', path: [{ goal: 'food', source: 'bank' }], target: minimumFood,
            before, requested: needsFood, after, acquired, remaining: deficit, state: entry, resultState: auditFrame(sdk.getState()),
            outcome: !deficit ? 'complete' : acquired > 0 ? 'partial' : 'failed',
            reason: deficit ? 'Combined withdrawal did not fill the meal deficit' : undefined, coinsSpent: 0,
        });
    }
    return remaining;
}

export async function prepareMerlinsCrystal(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const dialogue = sdk.getState()?.dialog;
    if (dialogue?.isOpen || dialogue?.isWaiting) {
        await sdk.sendCloseModal();
        await sdk.waitForCondition(state => !state.dialog.isOpen && !state.dialog.isWaiting, 5_000);
    }
    if (merlinsLoadoutReady(ctx)) return;
    questPhase('merlins-crystal-preparation', "Preparing for Merlin's Crystal");
    // When bread alone is missing the resolver owns the bank attempt too. An
    // inaccessible bank must leave the other bread routes available.
    if (readyExceptBread(ctx)) {
        await ensureBread(ctx, 1, { keep: keepForBones, bank: 'nearest', coinSpots: [catherbyCoinSource] });
        if (merlinsLoadoutReady(ctx)) return;
    }
    let checked: ReadonlyMap<number, number> | undefined;
    const restock = () => ensureFood(ctx, minimumFood, {
        keep: keepForBones, bank: 'nearest', coinSpots: [catherbyCoinSource], stock: () => checked,
        unavailable: checked ? new Map([['bank', 'Meals checked during preparation withdrawal']]) : undefined,
    });
    if (weapon(ctx) && items.every(item => count(ctx, item.id) > 0)) {
        await restock();
        if (merlinsLoadoutReady(ctx)) return;
    }
    for (let attempt = 1; ; attempt++) {
        const before = await sdk.waitForTicks(1);
        try {
            checked = await prepareBankLoadout(ctx);
            break;
        } catch (error) {
            throwIfExecutionAborted();
            const current = await sdk.waitForTicks(1);
            if (!current.player || current.player.isDead || current.player.lifeId !== before.player?.lifeId) {
                throw error;
            }
            if (attempt === 3) {
                auditEvent('setback', 'merlins-crystal-preparation-bank-unavailable', { attempt, reason: String(error) });
                break;
            }
            auditEvent('setback', 'merlins-crystal-preparation-bank-retry', {
                attempt, tick: current.tick, reason: String(error),
            });
        }
    }
    const neededMeals = () => Math.max(0, minimumFood - foodCount(ctx));
    const supply = {
        bank, keep: keepForBones, coinSpots: [catherbyCoinSource], stock: () => checked,
        unavailable: checked ? new Map([['bank', 'Already checked in the preparation withdrawal']]) : undefined,
    };
    if (!weapon(ctx)) await ensureMerlinGear(ctx, { ...supply, unavailable: undefined });
    for (const { id } of armour) {
        const carried = sdk.getInventory().find(item => item.id === id);
        if (carried && !sdk.getEquipment().some(item => item.id === id)) await bot.equipItem(carried);
    }
    for (const id of [28, merlinsTinderboxId, 1925] as const) {
        if (!count(ctx, id)) await ensureMerlinTool(ctx, id, supply);
    }

    if (neededMeals()) await restock();
    if (!count(ctx, 2309)) {
        await ensureBread(ctx, 1, { keep: keepForBones, coinSpots: [catherbyCoinSource],
            unavailable: checked ? new Map([['bank', 'No loaf after preparation withdrawal']]) : undefined });
    }
    // Bread recovery can use a meal. Check the bank again for this new deficit.
    checked = undefined;
    if (neededMeals()) await restock();
    if (!merlinsLoadoutReady(ctx)) throw new Error('Merlin’s Crystal preparation ended with an incomplete loadout.');
}

export async function recoverMerlinsTinderbox(ctx: QuestContext) {
    const { state, source } = await ensureMerlinTool(ctx, merlinsTinderboxId, { bank, keep: keepForBones });
    auditEvent('milestone', 'merlins-crystal-tinderbox-recovered', { source, state: auditFrame(state) });
    return state;
}

export async function collectMerlinsWax(ctx: QuestContext) {
    return (await ensureMerlinTool(ctx, 30, { bank, keep: keepForBones })).state;
}

export async function collectMerlinsBatBones(ctx: QuestContext, bankChecked = false) {
    return (await ensureBatBones(ctx, {
        bank: 'nearest', keep: keepForBones,
        unavailable: bankChecked ? new Map([['bank', 'Already checked during ritual recovery']]) : undefined,
        async prepareFight() {
            const supply = { bank: 'nearest' as const, keep: keepForBones, coinSpots: [catherbyCoinSource] };
            if (!weapon(ctx)) await ensureMerlinGear(ctx, supply);
            const defence = questSkill(ctx, 'Defence');
            const meals = defence < 35 ? 5 : defence < 60 ? 3 : 1;
            if (foodCount(ctx) < meals) await ensureFood(ctx, meals, supply);
        },
    })).state;
}
