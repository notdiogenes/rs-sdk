import { resolveSkillDialogMakeX, resolveSkillDialogProduct } from '../../../sdk/action-quantity';
import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { fleetBanks } from '../../bank-locations';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { rankWoodcuttingGroves, woodcuttingTrees, type WoodcuttingSelection, type WoodcuttingTree } from '../../woodcutting-routes';
import { craftingMethods, type CraftingMethod } from '../../crafting-selection';
import { bowString as string, fletchingKnife as knife, cutProductName, fletchingBankItem, fletchingChoices, fletchingOutputIds, fletchingProductName, fletchingStringingRecipe, minimumFletchingLevel,
    type FletchingSelection } from '../../fletching-selection';
import { artisanBankGoal, backpackSpace, depositArtisanSurplus, hasArtisanSurplus, withArtisanBank, withdrawArtisanStock } from '../artisan-bank';
import { artisanShearsSources } from '../artisan-tools';
import { resolveItemSupply } from '../supply-sources';
import {
    axeEquipped, axes, carriedAxe, openWoodcuttingBank, tickLogReserve, trainWoodcuttingAtGroves, woodcuttingLoadout,
    workAtWoodcuttingGroves, type WoodcuttingBankCheck, type WoodcuttingGrove,
} from '../woodcutting-training';
import { findTickChopLog } from '../woodcutting-tick-chop';
import type { TaskCheckpoint } from '../update-checkpoint';
import { questSkill } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import {
    buyQuestSupply, changeFloor, groundItem, openNearestQuestBank, prepareQuestStep, questLoc, questPhase, travel, walk,
    type QuestContext, type QuestStepSupplies,
} from './shared';
import { collectWool } from './wool';

const seersBank = [2725, 3493] as const;
const draynorBank = [3092, 3243] as const;
const ardougneBank = [2615, 3331] as const;
const shears = { id: 1735, name: 'Shears' };
const wool = { id: 1737, name: 'Wool' };
const flax = { id: 1779, name: 'Flax' };
const unstrung = { id: 68, name: 'Yew shortbow (u)' };
const shortbow = 857;
// OpHeldU counts against the engine's five USER_EVENT inputs per tick.
const stringsPerTick = 5;

const trees = [
    { id: 1511, name: 'Logs', level: 1, short: 5, long: 10, locs: [1276, 1277, 1278, 1279, 1280], site: [2629, 3347], bank: ardougneBank },
    { id: 1521, name: 'Oak logs', level: 15, short: 20, long: 25, locs: [1281], site: [2631, 3346], bank: ardougneBank },
    { id: 1519, name: 'Willow logs', level: 30, short: 35, long: 40, locs: [1308], site: [2597, 3324], bank: ardougneBank },
    { id: 1517, name: 'Maple logs', level: 45, short: 50, long: 55, locs: [1307], site: [2727, 3501], bank: seersBank },
    { id: 1515, name: 'Yew logs', level: 60, short: 65, long: 70, locs: [1309], site: [2714, 3459], bank: seersBank },
] as const;
const yew = trees[4];
const fletchingTrees = trees.filter(tree => tree.id !== yew.id);
type Tree = typeof trees[number];
type Tile = readonly [number, number];
const lumbridgeWheel = { tile: [3209, 3213] as Tile, stairs: [3204, 3207] as Tile };
const seersWheel = { tile: [2712, 3471] as Tile, stairs: [2715, 3470] as Tile };
const seersFlaxPatch = [2742, 3444] as const;
type WheelSite = { tile: Tile; stairs: Tile };
type Item = { id: number; name: string };
type Skill = 'Woodcutting' | 'Fletching' | 'Crafting';
type Options = Pick<QuestStepSupplies, 'keep' | 'bankIfNeeded'> & {
    woodcuttingSite?: 'draynor' | 'ardougne';
    trainingPhases?: Partial<Record<Skill, string>>;
    checkpoint?: TaskCheckpoint;
};

type BowGoal = 'bow' | 'unstrung' | 'string' | 'yew-log' | 'Woodcutting' | 'Fletching' | 'Crafting';

export function nextYewBowRequirement(met: (goal: BowGoal) => boolean) {
    const sources: Record<BowGoal, RequirementSource<BowGoal, BowGoal>> = {
        bow: { id: 'string-yew-shortbow', requires: ['unstrung', 'string'], work: 'bow' },
        unstrung: { id: 'fletch-yew-shortbow', requires: ['Fletching', 'yew-log'], work: 'unstrung' },
        string: { id: 'spin-flax', requires: ['Crafting'], work: 'string' },
        'yew-log': { id: 'cut-yew', requires: ['Woodcutting'], work: 'yew-log' },
        Woodcutting: { id: 'train-woodcutting', work: 'Woodcutting' },
        Fletching: { id: 'train-fletching', work: 'Fletching' },
        Crafting: { id: 'train-crafting', work: 'Crafting' },
    };
    return nextRequirement('bow', { key: goal => goal, met, sources: goal => [sources[goal]] });
}

export function createArtisanTrainer(ctx: QuestContext, options: Options = {}) {
    const { sdk, bot } = ctx;
    const count = (id: number) => sdk.getInventory().reduce((sum, item) => sum + (item.id === id ? item.count : 0), 0);
    const find = (id: number) => sdk.getInventory().find(item => item.id === id);
    const level = (skill: Skill) => questSkill(ctx, skill);
    const xp = (skill: Skill) => sdk.getSkill(skill)?.experience ?? 0;
    const free = () => backpackSpace(ctx);
    const atDraynor = options.woodcuttingSite !== 'ardougne';
    const westOfMountain = () => (sdk.getState()?.player?.worldX ?? 3209) < 2850;
    const trainingKeep = new RegExp([options.keep?.source,
        /^(?:coins|.* axe|knife|flax|unstrung yew shortbow|yew shortbow \(u\)|yew logs)$/.source,
    ].filter(Boolean).join('|'), 'i');
    const keep = new RegExp([trainingKeep.source, /^(?:shears|wool|bow string)$/.source].join('|'), 'i');
    const bankOptions: Pick<QuestStepSupplies, 'keep' | 'bankIfNeeded'> = {
        keep,
        bankIfNeeded: item => item.id === string.id && count(string.id) > 1 || !!options.bankIfNeeded?.(item),
    };
    const trainingBankOptions = { ...bankOptions, keep: trainingKeep };
    const withdraw = (item: Item, target = 1) => ({ ...item, count: target });
    const batchSpace = (retained = trainingKeep) =>
        Math.max(1, 28 - sdk.getInventory().filter(item => retained.test(item.name)).length);

    async function checkpoint() {
        if (!options.checkpoint?.isRequested?.()) return;
        await bot.dismissBlockingUI();
        await options.checkpoint();
    }

    function announceTraining(skill: Skill, target: number) {
        const phase = options.trainingPhases?.[skill] ?? `artisan-${skill.toLowerCase()}`;
        const bounded = target < 99;
        questPhase(phase, bounded ? { target } : {}, bounded ? `Train ${skill} to ${target}` : `Train ${skill}`);
    }

    async function prepareToolPurchase(coins: number) {
        await ensureQuestCoins(ctx, coins, { ...bankOptions, bank: 'nearest' });
        await prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', slots: 1 });
    }

    async function buyTool(item: Item, tile: Tile, npc: RegExp, coins: number) {
        await prepareToolPurchase(coins);
        await travel(ctx, ...tile, 2);
        await buyQuestSupply(ctx, npc, item.name, coins);
        if (!count(item.id)) throw new Error(`Could not obtain ${item.name} for training.`);
    }

    const hasAxe = () => axeEquipped(ctx) || !!carriedAxe(ctx);
    const buyAxe = () => buyTool(axes[6]!, [3231, 3203], /^bob$/i, 25);

    async function withdrawAxe() {
        for (const axe of axes) {
            await withdrawArtisanStock(ctx, axe.id, 1);
            if (hasAxe()) return;
        }
    }

    async function ensureAxe(bankChecked = false) {
        const result = await resolveItemSupply(ctx, {
            name: 'Woodcutting axe', count: () => Number(hasAxe()), checkpoint, sources: [{
                id: 'bank',
                unavailable: () => bankChecked ? 'Woodcutting bank check complete' : undefined,
                acquire: () => prepareQuestStep(ctx, {
                    ...bankOptions, bank: 'nearest', withdrawAny: true, withdraw: axes.map(axe => withdraw(axe)),
                }),
            }, { id: 'bob', acquire: buyAxe }],
        });
        if (result.shortage) throw new Error('Could not obtain a Woodcutting axe.');
    }

    async function chop(tree: Tree, until: () => boolean, site: Tile = tree.site, mixed = false) {
        await travel(ctx, ...site, 4);
        const locs: readonly number[] = mixed
            ? trees.filter(entry => entry.level <= level('Woodcutting') && entry.level <= 30).flatMap(entry => entry.locs)
            : tree.locs;
        let misses = 0;
        while (!until() && free() > 0) {
            throwIfExecutionAborted();
            const target = (await sdk.scanNearbyLocs(12)).filter(loc => locs.includes(loc.id) && loc.reachable !== false)
                .sort((a, b) => Number(!tree.locs.some(id => id === a.id)) - Number(!tree.locs.some(id => id === b.id)) ||
                    a.distance - b.distance)[0];
            const before = xp('Woodcutting');
            const cut = target && await bot.chopTree(target);
            if (xp('Woodcutting') > before) {
                misses = 0;
                await checkpoint();
            } else if (++misses >= 6) throw new Error(`Could not verify Woodcutting XP near ${site.join(', ')}: ${cut?.message ?? 'no reachable tree'}`);
            else await sdk.waitForTicks(3);
        }
    }

    async function trainWoodcutting(target: number, selection?: WoodcuttingSelection, bankTarget?: number) {
        if (level('Woodcutting') >= target) return;
        announceTraining('Woodcutting', target);
        if (selection) {
            return trainWoodcuttingAtGroves(ctx, selection, target, checkpoint, {
                bankTarget,
                prepare: (tree, checkBank) => prepareWoodcutting(selection, tree, checkBank),
            });
        }
        await ensureAxe();
        while (level('Woodcutting') < target) {
            const tree = trees.findLast(entry => entry.level <= level('Woodcutting') && (!atDraynor || entry.level <= 30)) ?? trees[0];
            if (!free()) {
                await prepareQuestStep(ctx, { ...trainingBankOptions, bank: atDraynor ? draynorBank : tree.bank, slots: batchSpace() });
            }
            const nextLevel = trees.find(entry => entry.level > tree.level && (!atDraynor || entry.level <= 30))?.level ?? target;
            await chop(tree, () => level('Woodcutting') >= Math.min(target, nextLevel), atDraynor ? [3102, 3249] : tree.site, atDraynor);
        }
    }

    async function prepareWoodcutting(selection: WoodcuttingSelection, tree: WoodcuttingTree,
        checkBank?: WoodcuttingBankCheck) {
        const needsKnife = () => selection.tickManipulation === true && !count(knife.id);
        const keep = () => woodcuttingLoadout(ctx, selection.tickManipulation);
        if (!checkBank && hasAxe() && !needsKnife() && !hasArtisanSurplus(ctx, keep())) return;

        questPhase('woodcutting-prepare', 'Bank surplus items and prepare the Woodcutting backpack');
        const open = () => {
            const player = sdk.getState()?.player;
            if (selection.mode === 'bank' && player) {
                const site = rankWoodcuttingGroves(tree, selection.mode, { x: player.worldX, z: player.worldZ })[0];
                if (site) return openWoodcuttingBank(ctx, site);
            }
            return openNearestQuestBank(ctx);
        };

        let targetMet = false;
        await withArtisanBank(ctx, 'Woodcutting preparation', open, async () => {
            const retained = keep();
            // Keep purchase money available until the axe has been secured.
            const deposit = () => depositArtisanSurplus(ctx, id => id === 995 && !hasAxe() ? Infinity : retained(id));
            if (checkBank) targetMet = await checkBank(deposit);
            else await deposit();
            if (targetMet) return;
            if (!hasAxe()) await withdrawAxe();
            if (needsKnife()) await withdrawArtisanStock(ctx, knife.id, 1);
            // Reuse normal logs at an existing bank stop. Never draw down the target stock.
            if (selection.tickManipulation && tree !== 'normal' && hasAxe() && !needsKnife() && !findTickChopLog(sdk)) {
                await withdrawArtisanStock(ctx, woodcuttingTrees.normal.log, tickLogReserve);
            }
            if (hasAxe()) await depositArtisanSurplus(ctx, keep());
        });
        if (targetMet) return;
        try {
            if (!hasAxe()) await ensureAxe(true);
            if (needsKnife()) await ensureKnife(true);
        } catch (error) {
            throwIfExecutionAborted();
            throw new Error(`Woodcutting preparation: ${String(error)}`, { cause: error });
        }
        if (hasArtisanSurplus(ctx, keep())) {
            await withArtisanBank(ctx, 'Woodcutting preparation', open, () => depositArtisanSurplus(ctx, keep()));
        }
    }

    let fletchingLife: number | undefined;
    function fletchingPlayer() {
        throwIfExecutionAborted();
        const player = sdk.getState()?.player;
        const age = sdk.getStateAge();
        if (!player || player.isDead !== false || !Number.isInteger(player.lifeId) ||
            (fletchingLife !== undefined && player.lifeId !== fletchingLife) ||
            !Number.isFinite(age) || age > 10_000 || typeof player.combat?.inCombat !== 'boolean')
            throw new Error('Fletching requires fresh state from the same living player.');
        fletchingLife = player.lifeId;
        return player;
    }
    const inCombat = () => fletchingPlayer().combat.inCombat;

    function requireSafeFletchingAction() {
        if (inCombat()) throw new Error('Combat resumed before the Fletching action.');
    }

    let batchItem: number | undefined;
    let bankCloseTick: number | undefined;

    async function startBowBatch(item: number, title: string, decision: string) {
        // CloseModal is processed at the end of the tick. A same-tick knife
        // action can open a recipe which that pending close immediately removes.
        if (bankCloseTick !== undefined && sdk.getState()?.tick === bankCloseTick) {
            fletchingPlayer();
            await sdk.waitForTicks(1);
        }
        bankCloseTick = undefined;
        if (sdk.isBankOpen()) throw new Error('Bank still open before Fletching.');
        if (inCombat()) await clearFletchingCombat();
        await checkpoint();
        if (batchItem === item) return;
        batchItem = item;
        questPhase('fletching-batch', { item, explanation: { decision } }, title);
    }

    // A bounded skill goal can finish on the next operation. Keep the final level exact.
    const bowLimit = (target: number, stock: ReturnType<typeof artisanBankGoal>) =>
        stock?.remaining() ?? (level('Fletching') + 1 >= target ? 1 : Infinity);

    // A grove can keep yielding logs during combat even though the next
    // production dialog is interrupted. Never bank the load just to move it.
    async function clearFletchingCombat() {
        const start = fletchingPlayer();
        if (!start.combat.inCombat) return;
        batchItem = undefined;
        const distance = ({ x, z }: { x: number; z: number }) =>
            Math.max(Math.abs(x - start.worldX), Math.abs(z - start.worldZ));
        const nearby = [...fleetBanks].sort((a, b) => distance(a) - distance(b));
        for (const bank of nearby.slice(0, 2)) {
            if (!inCombat()) return;
            questPhase('fletching-retreat', { bank: bank.name, explanation: {
                decision: `In combat at tick ${sdk.getState()?.tick}. Retreat destination is ${bank.name}.`,
            } }, `Leave combat near ${bank.name} before resuming Fletching`);
            await bot.dismissBlockingUI();
            if (!inCombat()) break;
            try {
                await travel(ctx, bank.x, bank.z, 3);
            } catch (error) {
                throwIfExecutionAborted();
                auditEvent('setback', 'fletching-retreat-failed', { bank: bank.name, message: String(error) });
                continue;
            }
            if (inCombat()) await sdk.waitForCondition(state => state.player?.combat?.inCombat === false,
                8_000, { expectedTimeout: true }).catch(() => null);
            if (!inCombat()) break;
        }
        if (inCombat()) throw new Error('Still in combat after attempting both Fletching retreats.');
        auditEvent('milestone', 'fletching-combat-cleared', { tick: sdk.getState()?.tick });
    }

    async function fletchLog(logId: number, product: string, batch?: { item: number; limit: number }) {
        if (inCombat()) await clearFletchingCombat();
        await bot.dismissBlockingUI();
        requireSafeFletchingAction();
        const log = find(logId);
        const tool = find(knife.id);
        if (!log || !tool) throw new Error('The log or knife is missing for Fletching.');
        const before = xp('Fletching');
        const action = await sdk.sendUseItemOnItem(tool.slot, log.slot);
        if (!action.success) return false;
        const option = () => resolveSkillDialogProduct(sdk.getDialog()?.options ?? [], product);
        await sdk.waitForCondition(() => !!option(), 4_000, { expectedTimeout: true }).catch(() => null);
        const chosen = option();
        if (!chosen || inCombat()) return false;
        const logs = count(logId);
        const quantity = Math.min(logs, batch?.limit ?? 1);
        const makeX = quantity > 1 && resolveSkillDialogMakeX(sdk.getDialog()?.options ?? [], chosen);
        if (batch && makeX) {
            const initial = count(batch.item);
            if (!(await sdk.sendClickDialog(makeX.index)).success) return false;
            await sdk.waitForTicks(1);
            if (inCombat() || count(logId) !== logs || !find(knife.id)) return false;
            if (!(await sdk.sendCountDialog(quantity)).success) return false;
            return observeBowCuts(logId, logs, batch.item, initial, quantity);
        }
        if (!(await sdk.sendClickDialog(chosen.index)).success) return false;
        await sdk.waitForCondition(() => xp('Fletching') > before, 6_000, { expectedTimeout: true }).catch(() => null);
        return xp('Fletching') > before;
    }

    async function observeBowCuts(logId: number, logs: number, item: number, initial: number, quantity: number) {
        let last = logs;
        let idle = 0;
        while (logs - count(logId) < quantity && !inCombat()) {
            const dialog = sdk.getDialog();
            if (dialog?.isOpen && dialog.options.length <= 1) {
                // Level-up dialogs can cancel the queue. Give it a full cut cycle to
                // resume before the trainer replans from the remaining ingredients.
                await bot.dismissBlockingUI();
                await sdk.waitForTicks(4);
                if (count(logId) === last) break;
            } else {
                await sdk.waitForTicks(1);
            }
            const left = count(logId);
            idle = left === last ? idle + 1 : 0;
            last = left;
            if (idle >= 8) break;
        }
        fletchingPlayer();
        const made = count(item) - initial;
        if (made !== logs - count(logId) || made < 0 || made > quantity)
            throw new Error('Fletching log consumption and bow output disagree.');
        auditEvent('check', 'fletching-cut-batch', { item, quantity, made, remaining: count(logId) });
        return made > 0;
    }

    async function stringBow(unstrungId: number, bowId: number, limit = 1) {
        if (inCombat()) await clearFletchingCombat();
        await bot.dismissBlockingUI();
        requireSafeFletchingAction();
        const slots = (id: number) => sdk.getInventory().filter(item => item.id === id).map(item => item.slot);
        const bows = slots(unstrungId);
        const strings = slots(string.id);
        const quantity = Math.min(bows.length, strings.length, limit);
        if (!quantity) throw new Error('Bow stringing requires a matching unstrung bow and a bow string.');
        const before = count(bowId);
        let sent = 0;
        while (sent < quantity) {
            if (sent) {
                await sdk.waitForTicks(1);
                if (inCombat() || sdk.getDialog()?.isOpen || options.checkpoint?.isRequested?.()) break;
            }
            // Never select a slot twice while a previous group's inventory update is in flight.
            const group = bows.slice(sent, Math.min(sent + stringsPerTick, quantity));
            const inventory = new Map(sdk.getInventory().map(i => [i.slot, i.id]));
            if (group.some((slot, i) => inventory.get(slot) !== unstrungId || inventory.get(strings[sent + i]!) !== string.id)) break;
            const actions = await Promise.all(group.map((slot, i) => sdk.sendUseItemOnItem(strings[sent + i]!, slot)));
            sent += group.length;
            if (actions.some(action => !action.success)) break;
        }
        await sdk.waitForCondition(() => count(bowId) - before >= sent, 6_000, { expectedTimeout: true }).catch(() => null);
        fletchingPlayer();
        const made = count(bowId) - before;
        if (made < 0 || made > sent || bows.length - count(unstrungId) !== made || strings.length - count(string.id) !== made)
            throw new Error('Bow stringing inputs and finished bow output disagree.');
        auditEvent('check', 'fletching-string-batch', { bowId, quantity, sent, made });
        return made > 0;
    }

    async function pickUpKnife() {
        const site: Tile = atDraynor ? [3224, 3202] : [2700, 3407];
        await groundItem(ctx, /^knife$/i, ...site);
    }

    async function ensureKnife(bankChecked = false) {
        const result = await resolveItemSupply(ctx, {
            name: knife.name, itemId: knife.id, count: () => count(knife.id), checkpoint, sources: [{
                id: 'bank',
                unavailable: () => bankChecked ? 'Artisan bank check complete' : undefined,
                acquire: () => prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', withdraw: [withdraw(knife)] }),
            }, {
                id: atDraynor ? 'lumbridge-knife' : 'temple-knife',
                acquire: async () => {
                    if (!bankChecked) await prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', slots: 1 });
                    await pickUpKnife();
                },
            }],
        });
        if (result.shortage) throw new Error('Could not obtain a Knife for training.');
    }

    async function openFletchingBank(grove?: WoodcuttingGrove) {
        if (grove) {
            try {
                await openWoodcuttingBank(ctx, grove);
                return;
            } catch (error) {
                throwIfExecutionAborted();
                auditEvent('setback', 'fletching-grove-bank-unavailable', { bank: grove.bank.name, message: String(error) });
            }
        }
        await openNearestQuestBank(ctx);
    }

    // Only called after checking matching stock. The Woodcutting trainer owns
    // its loadout, so the caller must reload bow supplies on return.
    async function unlockFletchingTree(tree: WoodcuttingTree, selection: FletchingSelection) {
        const { label, level: required } = woodcuttingTrees[tree];
        if (level('Woodcutting') >= required) return;
        const objective = { type: 'level', skill: 'Woodcutting', level: required };
        auditEvent('decision', 'activity-objective', { objective, tree });
        await trainWoodcutting(required, { tree: 'auto', mode: selection.mode, tickManipulation: selection.tickManipulation });
        if (level('Woodcutting') < required) throw new Error(`Cutting ${label.toLowerCase()} trees requires Woodcutting ${required}.`);
        auditEvent('decision', 'activity-objective', { objective: 'finish' });
    }

    async function trainSelectedFletching(target: number, selection: FletchingSelection, bankTarget?: number) {
        const minimum = minimumFletchingLevel(selection);
        if (level('Fletching') < minimum) throw new Error(`This product requires Fletching ${minimum}.`);
        const outputIds = fletchingOutputIds(selection);
        const stock = artisanBankGoal(ctx, fletchingBankItem(selection), bankTarget);
        const outputs = () => new Set(sdk.getInventory().filter(item => outputIds.has(item.id)).map(item => item.id));
        let bankHasLogs = false;
        const checkedLogIds = new Set<number>();
        let grove: WoodcuttingGrove | undefined;
        let misses = 0;

        type Choices = ReturnType<typeof fletchingChoices>;

        const canGather = (tree: WoodcuttingTree) => woodcuttingTrees[tree].level <= level('Woodcutting');

        function loadout(choices: Choices) {
            const logIds = new Set<number>(choices.map(({ log }) => log));
            const axe = choices.some(({ tree }) => canGather(tree)) && !axeEquipped(ctx) ? carriedAxe(ctx)?.id : undefined;
            return (id: number) => logIds.has(id) ? Infinity : Number(id === knife.id || id === axe);
        }

        async function bankForFletching(choices: Choices, phase: string) {
            batchItem = undefined;
            bankCloseTick = await withArtisanBank(ctx, phase, () => openFletchingBank(selection.mode === 'bank' ? grove : undefined), async () => {
                const keep = loadout(choices);
                const deposit = () => depositArtisanSurplus(ctx, keep);
                if (stock) {
                    if (await stock.check(deposit)) return;
                } else await deposit();
                if (!count(knife.id)) {
                    if (!free()) {
                        const { log } = choices.find(({ log }) => count(log))!;
                        const retained = count(log) - 1;
                        await depositArtisanSurplus(ctx, id => id === log ? retained : keep(id));
                    }
                    await withdrawArtisanStock(ctx, knife.id, 1);
                }

                const knifeSlot = Number(!count(knife.id));
                for (const { log } of choices) {
                    checkedLogIds.add(log);
                    const needed = stock ? stock.remaining() - count(log) : Infinity;
                    await withdrawArtisanStock(ctx, log, Math.min(free() - knifeSlot, needed));
                }
                bankHasLogs = sdk.getBankItems().some(item => choices.some(({ log }) => item.id === log) && item.count > 0);
                if (!choices.some(({ log }) => count(log)) && choices.some(({ tree }) => canGather(tree)) && !hasAxe()) {
                    if (free() > knifeSlot) await withdrawAxe();
                }
            });
        }

        const initial = fletchingChoices(selection, level('Fletching'));
        if (stock || !count(knife.id) || !initial.some(({ log }) => count(log)) || hasArtisanSurplus(ctx, loadout(initial))) {
            questPhase('fletching-prepare', 'Bank surplus items and prepare the Fletching backpack');
            await bankForFletching(initial, 'Fletching preparation');
        }
        if (stock?.met()) {
            stock.report();
            return;
        }
        if (!count(knife.id)) {
            try {
                await ensureKnife(true);
            } catch (error) {
                throwIfExecutionAborted();
                throw new Error(`Fletching preparation: ${String(error)}`, { cause: error });
            }
        }

        while (!stock?.met() && level('Fletching') < target) {
            throwIfExecutionAborted();
            const choices = fletchingChoices(selection, level('Fletching'));
            if (stock?.readyToBank()) {
                await bankForFletching(choices, 'Fletching bank total');
                if (stock.met()) break;
            }
            const selected = choices.find(choice => count(choice.log));
            if (selected) {
                await startBowBatch(selected.item, 'Make ' + cutProductName(selected.tree, selected.product),
                    `Fletching ${level('Fletching')} · ${woodcuttingTrees[selected.tree].label} logs carried at batch start × ${count(selected.log)}`);
                const batch = selected.product === 'arrow shaft' ? undefined : { item: selected.item, limit: bowLimit(target, stock) };
                if (await fletchLog(selected.log, selected.product, batch)) {
                    misses = 0;
                    await checkpoint();
                } else if (++misses >= 3) throw new Error(`Could not confirm Fletching progress for ${selected.product}.`);
                else await sdk.waitForTicks(3);
                continue;
            }

            const bankProducts = selection.mode === 'bank';
            batchItem = undefined;
            if (!bankProducts && outputs().size) {
                questPhase('fletching-drop', 'Drop finished Fletching products');
                for (const id of outputIds) {
                    const item = find(id);
                    if (!item) continue;
                    const dropped = await bot.dropItem(item);
                    if (!dropped.success) throw new Error(dropped.message);
                }
            }
            await resolveItemSupply(ctx, {
                name: 'Fletching logs', count: () => choices.reduce((total, { log }) => total + count(log), 0),
                sources: [{
                    id: 'bank',
                    unavailable: () => bankHasLogs || choices.some(({ log }) => !checkedLogIds.has(log)) ||
                        bankProducts && outputs().size || !free() && hasArtisanSurplus(ctx, loadout(choices))
                        ? undefined : 'Eligible logs previously checked and banking not needed',
                    acquire: async () => {
                        questPhase('fletching-bank', { mode: selection.mode }, 'Bank products or withdraw logs for Fletching');
                        await bankForFletching(choices, 'Fletching restock');
                    },
                }, {
                    id: 'harvest',
                    unavailable: () => stock?.met() ? 'Bank stock goal reached' : undefined,
                    acquire: async () => {
                        const harvest = choices.find(({ tree }) => canGather(tree)) ?? choices[0]!;
                        if (!canGather(harvest.tree)) {
                            await unlockFletchingTree(harvest.tree, selection);
                            await bankForFletching(choices, 'Fletching after Woodcutting');
                            if (stock?.met()) return;
                            if (!count(knife.id)) await ensureKnife(true);
                            if (choices.some(({ log }) => count(log))) return;
                        }
                        if (!hasAxe()) {
                            try {
                                await ensureAxe(true);
                            } catch (error) {
                                throwIfExecutionAborted();
                                throw new Error(`Fletching harvest: ${String(error)}`, { cause: error });
                            }
                            if (hasArtisanSurplus(ctx, loadout(choices))) await bankForFletching(choices, 'Fletching harvest preparation');
                            if (stock?.met() || choices.some(({ log }) => count(log))) return;
                        }
                        if (!free()) throw new Error('Fletching harvest: Need a free backpack slot for harvested logs.');
                        grove = await workAtWoodcuttingGroves(ctx, harvest.tree, selection.mode,
                            () => free() === 0 || stock?.readyToBank() === true, checkpoint, {
                                tickManipulation: selection.tickManipulation ? { logId: harvest.log, product: harvest.product } : undefined,
                            });
                    },
                }],
            });
        }
        stock?.report();
    }

    async function trainStrungBows(target: number, selection: FletchingSelection,
        recipe: NonNullable<ReturnType<typeof fletchingStringingRecipe>>, bankTarget?: number) {
        const { tree, log, cut, level: minimum, unstrung, item } = recipe;
        if (level('Fletching') < minimum) throw new Error(`This product requires Fletching ${minimum}.`);
        const product = fletchingProductName(selection)!;
        const stock = artisanBankGoal(ctx, fletchingBankItem(selection), bankTarget);
        const readyToString = () => count(string.id) > 0 && count(unstrung) > 0;
        const readyToCut = () => count(string.id) > 0 && count(log) > 0 && count(knife.id) > 0;
        const canGather = () => level('Woodcutting') >= woodcuttingTrees[tree].level;
        let grove: WoodcuttingGrove | undefined;
        let firstBankCheck = !!stock;
        let misses = 0;

        const openBank = () => openFletchingBank(selection.mode === 'bank' ? grove : undefined);

        async function restock(): Promise<boolean> {
            batchItem = undefined;
            let harvesting = false;
            let needsKnife = false;
            let trainFirst = false;
            bankCloseTick = await withArtisanBank(ctx, 'Fletching bow supplies', openBank, async () => {
                const axe = canGather() && !axeEquipped(ctx) ? carriedAxe(ctx) : undefined;
                const deposit = () => depositArtisanSurplus(ctx, id => {
                    if (id === unstrung || id === log || id === string.id) return Infinity;
                    return Number(id === knife.id || id === axe?.id);
                });
                if (stock) {
                    if (await stock.check(deposit)) return;
                } else await deposit();

                const bank = sdk.getBankItems();
                const available = (id: number) => count(id) + (bank.find(item => item.id === id)?.count ?? 0);
                const strings = Math.min(available(string.id), stock?.remaining() ?? Infinity);
                if (!strings) throw new Error(`No bow strings left in the backpack or bank for ${product}.`);
                const bows = available(unstrung);
                const logs = available(log);
                harvesting = bows + logs === 0;
                if (harvesting && !canGather()) {
                    trainFirst = true;
                    return;
                }
                // Each bow needs two slots. Reserve a knife slot only for batches that need logs.
                const harvestSlots = 28 - 1 - Number(!axeEquipped(ctx));
                const pairs = harvesting ? Math.min(strings, Math.floor(harvestSlots / 2))
                    : Math.max(Math.min(strings, bows, 14), Math.min(strings, bows + logs, 13));
                const unstrungTarget = Math.min(pairs, bows);
                const logTarget = harvesting ? 0 : pairs - unstrungTarget;
                needsKnife = harvesting || logTarget > 0;
                const load = new Map([[string.id, pairs], [unstrung, unstrungTarget], [log, logTarget], [knife.id, Number(needsKnife)]]);
                if (harvesting && axe) load.set(axe.id, 1);
                await depositArtisanSurplus(ctx, id => load.get(id) ?? 0);
                if (harvesting && !hasAxe()) await withdrawAxe();
                for (const [id, quantity] of load) await withdrawArtisanStock(ctx, id, quantity - count(id));
            });
            if (trainFirst) {
                await unlockFletchingTree(tree, selection);
                grove = undefined;
                return restock();
            }
            if (needsKnife && !count(knife.id)) await ensureKnife(true);
            return harvesting;
        }

        while (!stock?.met() && level('Fletching') < target) {
            throwIfExecutionAborted();
            if (firstBankCheck || stock?.readyToBank() || !readyToString() && !readyToCut()) {
                firstBankCheck = false;
                let harvesting = false;
                let axePurchased = false;
                let bankChecked = false;
                const restockBank = async () => {
                    harvesting = await restock();
                    bankChecked = true;
                };
                // Output stock still needs a bank visit even when the next bow is ready to make.
                if (readyToString() || readyToCut()) await restockBank();
                await resolveItemSupply(ctx, {
                    name: product + ' materials',
                    count: () => Number(readyToString() || readyToCut()), sources: [{
                        id: 'bank',
                        unavailable: () => bankChecked ? 'Bow material bank check complete' : undefined,
                        acquire: restockBank,
                    }, {
                        id: 'harvest',
                        unavailable: () => !harvesting || stock?.met() ? 'Bank check did not request harvesting' : undefined,
                        acquire: async () => {
                            if (!hasAxe()) {
                                await ensureAxe(true);
                                axePurchased = true;
                                return;
                            }
                            grove = await workAtWoodcuttingGroves(ctx, tree, selection.mode,
                                () => count(log) + count(unstrung) >= count(string.id) || !free(), checkpoint, {
                                    tickManipulation: selection.tickManipulation ? { logId: log, product: cut } : undefined,
                                });
                        },
                    }],
                });
                if (stock?.met()) break;
                if (axePurchased) continue;
            }

            const before = count(item);
            let progressed = false;
            await startBowBatch(item, 'String ' + cutProductName(tree, cut),
                `At batch start · ${count(string.id)} bow strings · ${count(unstrung)} unstrung bows · ${count(log)} ${tree} logs`);
            if (!readyToString() && readyToCut()) {
                const limit = Math.min(count(string.id), bowLimit(target, stock));
                progressed = await fletchLog(log, cut, { item: unstrung, limit });
                if (progressed) await checkpoint();
            }
            if (readyToString() && level('Fletching') < target)
                progressed = await stringBow(unstrung, item, bowLimit(target, stock));
            else if (!progressed && !readyToCut()) throw new Error(`Could not load matching bow materials for ${product}.`);
            if (progressed) {
                misses = 0;
                const produced = count(item) - before;
                if (selection.mode === 'drop' && produced > 0) {
                    const dropped = await bot.dropItem(find(item)!, produced);
                    if (!dropped.success) throw new Error(dropped.message);
                }
                await checkpoint();
            } else if (++misses >= 3) throw new Error(`Could not confirm Fletching progress for ${product}.`);
            else await sdk.waitForTicks(3);
        }
        stock?.report();
    }

    async function trainFletching(target: number, selection?: FletchingSelection, bankTarget?: number) {
        if (level('Fletching') >= target) return;
        announceTraining('Fletching', target);
        if (selection) {
            const stringing = fletchingStringingRecipe(selection);
            return stringing ? trainStrungBows(target, selection, stringing, bankTarget) : trainSelectedFletching(target, selection, bankTarget);
        }
        await ensureKnife();
        let banked: readonly { id: number; count: number }[] | undefined;
        let misses = 0;
        while (level('Fletching') < target) {
            throwIfExecutionAborted();
            const fletching = level('Fletching');
            const eligible = fletchingTrees.filter(tree => tree.level === 1 || tree.short <= fletching).reverse();
            const log = eligible.find(tree => count(tree.id));
            if (log) {
                const product = fletching >= log.long ? 'longbow' : fletching >= log.short ? 'shortbow' : 'arrow shaft';
                if (await fletchLog(log.id, product)) {
                    misses = 0;
                    await checkpoint();
                } else if (++misses >= 3) throw new Error(`Could not confirm Fletching progress with ${log.name}.`);
                else await sdk.waitForTicks(3);
                continue;
            }
            const tree = eligible.find(entry => entry.level <= level('Woodcutting')) ?? trees[0];
            const storage = atDraynor ? draynorBank : tree.bank;
            await resolveItemSupply(ctx, {
                name: 'Fletching logs', count: () => eligible.reduce((total, entry) => total + count(entry.id), 0), sources: [{
                    id: 'bank',
                    unavailable: () => !banked || eligible.some(entry => banked!.some(item => item.id === entry.id && item.count > 0))
                        ? undefined : 'Eligible logs previously checked',
                    acquire: () => prepareQuestStep(ctx, {
                        ...trainingBankOptions, bank: storage, slots: batchSpace(), withdraw: [withdraw(eligible[0]!)],
                        selectWithdrawals: stock => {
                            let slots = free();
                            const supplies = [];
                            for (const entry of eligible) {
                                const amount = Math.min(slots, stock.find(item => item.id === entry.id)?.count ?? 0);
                                if (amount) supplies.push(withdraw(entry, amount));
                                slots -= amount;
                            }
                            return supplies;
                        },
                        observeBank: stock => { banked = stock; },
                    }),
                }, {
                    id: 'harvest',
                    acquire: async () => {
                        await ensureAxe();
                        if (!free()) await prepareQuestStep(ctx, { ...trainingBankOptions, bank: storage, slots: batchSpace() });
                        await chop(tree, () => eligible.some(entry => entry.level > tree.level && entry.level <= level('Woodcutting')),
                            atDraynor && tree.level <= 30 ? [3102, 3249] : tree.site);
                    },
                }],
            });
        }
    }

    async function takeFlax(target: number) {
        if (count(flax.id) >= target) return;
        questPhase('artisan-gather-flax', { target }, 'Gather flax for the spinning wheel');
        await travel(ctx, ...seersFlaxPatch, 3);
        let misses = 0;
        while (count(flax.id) < target) {
            throwIfExecutionAborted();
            const plant = (await sdk.scanNearbyLocs(10)).find(loc => loc.id === 2646 && loc.reachable !== false);
            const pick = plant?.optionsWithIndex.find(option => /^pick$/i.test(option.text));
            const before = count(flax.id);
            if (plant && pick) {
                await sdk.sendInteractLoc(plant.x, plant.z, plant.id, pick.opIndex);
                await sdk.waitForCondition(() => count(flax.id) > before, 4_000, { expectedTimeout: true }).catch(() => null);
            }
            if (count(flax.id) > before) {
                misses = 0;
                await checkpoint();
            } else if (++misses >= 8) throw new Error(`Could not pick flax near ${seersFlaxPatch.join(', ')}.`);
            else await sdk.waitForTicks(3);
        }
    }

    async function spin(input: Item, output: number, wheelSite: WheelSite, until: () => boolean) {
        if (wheelSite === seersWheel) {
            const player = sdk.getState()?.player;
            const inWheelRoom = player?.level === 1 &&
                Math.max(Math.abs(player.worldX - wheelSite.tile[0]), Math.abs(player.worldZ - wheelSite.tile[1])) <= 8;
            if (!inWheelRoom) {
                // The tile south of this ladder is separated from it by the room wall.
                await travel(ctx, 2714, 3470, 0);
                await changeFloor(ctx, 'up', ...seersWheel.stairs, 3, { requireReachable: true });
            }
            await walk(ctx, ...wheelSite.tile, 2);
        } else {
            await travel(ctx, ...wheelSite.tile, 0, 1);
        }
        let wheel = await questLoc(ctx, /^spinning wheel$/i);
        let missedSpin = false;
        while (!until()) {
            throwIfExecutionAborted();
            const item = find(input.id);
            if (!item) break;
            const before = count(output);
            const result = await bot.useItemOnLoc(item, wheel);
            if (count(output) <= before) {
                await sdk.waitForCondition(() => count(output) > before, 6_500, { expectedTimeout: true }).catch(() => null);
            }
            if (count(output) <= before) {
                if (missedSpin || !find(input.id)) {
                    throw new Error(`Could not verify spinning ${input.name}: ${result.message}`);
                }
                missedSpin = true;
                wheel = await questLoc(ctx, /^spinning wheel$/i);
                if (count(output) <= before) continue;
            }
            missedSpin = false;
            await sdk.waitForTicks(3);
            await checkpoint();
        }
    }

    async function leaveWheel(wheel: WheelSite) {
        if (wheel === lumbridgeWheel) await travel(ctx, 3205, 3209, 0, 1);
        await changeFloor(ctx, 'down', ...wheel.stairs, 5, { requireReachable: true });
    }

    async function spinFlax(until: () => boolean, amount?: number) {
        if (!count(flax.id)) {
            const storage = amount === undefined ? trainingBankOptions : bankOptions;
            const batch = amount ?? batchSpace();
            const result = await resolveItemSupply(ctx, {
                name: flax.name, itemId: flax.id, count: () => count(flax.id), target: batch, checkpoint, sources: [{
                    id: 'bank',
                    acquire: () => prepareQuestStep(ctx, { ...storage, bank: seersBank, slots: batch, withdraw: [withdraw(flax, batch)] }),
                }, { id: 'seers-flax', acquire: () => takeFlax(batch) }],
            });
            if (result.shortage) throw new Error('Could not obtain enough Flax for the spinning wheel.');
        }
        await spin(flax, string.id, seersWheel, until);
        await leaveWheel(seersWheel);
    }

    async function ensureShears() {
        const { ground, shop } = artisanShearsSources(ctx, {
            maxPrice: 10, beforeShop: () => prepareToolPurchase(10), approach: () => travel(ctx, 3211, 3246, 2),
        });
        const result = await resolveItemSupply(ctx, {
            name: shears.name, itemId: shears.id, count: () => count(shears.id), checkpoint,
            sources: [{ ...ground, recover: () => !sdk.getState()?.player?.isDead }, shop],
        });
        if (result.shortage) throw new Error('Could not obtain Shears for training.');
    }

    async function trainStandaloneCrafting(target: number, method?: CraftingMethod, bankTarget?: number) {
        if (level('Crafting') >= target) return;
        const selected = method && craftingMethods[method];
        if (selected && level('Crafting') < selected.level) throw new Error(`${selected.label} requires Crafting ${selected.level}.`);
        const stock = artisanBankGoal(ctx, selected?.item, bankTarget);
        let firstBank = !!stock;
        announceTraining('Crafting', target);
        while (!stock?.met() && level('Crafting') < target) {
            throwIfExecutionAborted();
            const spinningWool = method === 'spin-wool-bank' || !method && level('Crafting') < 10;
            const input = spinningWool ? wool : flax;
            const output = selected ? selected.item.id : spinningWool ? 1759 : string.id;
            const goal = !method && spinningWool ? Math.min(target, 10) : target;
            const empty = !count(input.id);
            const keep = (id: number) => id === input.id ? Infinity : Number(spinningWool && id === shears.id);
            const needsBank = firstBank || stock?.readyToBank() || empty || hasArtisanSurplus(ctx, keep);
            async function loadBankedInput() {
                questPhase('crafting-prepare', { input: input.name }, `Bank surplus items and stock ${input.name.toLowerCase()}`);
                await withArtisanBank(ctx, `Crafting preparation for ${input.name}`, async () => {
                    if (spinningWool && westOfMountain()) return openNearestQuestBank(ctx);
                    const [x, z] = spinningWool ? draynorBank : seersBank;
                    await travel(ctx, x, z, 0);
                    const opened = await bot.openBank();
                    if (!opened.success) throw new Error(opened.message);
                }, async () => {
                    const deposit = () => depositArtisanSurplus(ctx, keep);
                    if (stock) {
                        if (await stock.check(deposit)) return;
                    } else await deposit();
                    await withdrawArtisanStock(ctx, input.id, free());
                    if (spinningWool && !count(wool.id) && !count(shears.id)) {
                        await withdrawArtisanStock(ctx, shears.id, 1);
                    }
                });
                firstBank = false;
            }
            if (!empty && needsBank) await loadBankedInput();
            if (stock?.met()) break;
            await resolveItemSupply(ctx, {
                name: input.name, itemId: input.id, count: () => count(input.id),
                target: !spinningWool && empty ? 28 : 1, sources: [{
                    id: 'bank',
                    unavailable: () => empty ? undefined : 'Crafting bank check complete',
                    acquire: loadBankedInput,
                }, {
                    id: spinningWool ? 'sheep' : 'seers-flax',
                    unavailable: () => stock?.met() ? 'Bank stock goal reached' : !spinningWool && !free() ? 'No flax slots' : undefined,
                    acquire: async () => {
                        if (!spinningWool) {
                            await takeFlax(count(flax.id) + free());
                            return;
                        }
                        try {
                            await ensureShears();
                        } catch (error) {
                            throwIfExecutionAborted();
                            throw new Error(`Crafting wool gathering: ${String(error)}`, { cause: error });
                        }
                        // An NPC purchase can leave change after the initial bank visit.
                        if (hasArtisanSurplus(ctx, keep)) {
                            await withArtisanBank(ctx, 'Crafting wool gathering', () => openNearestQuestBank(ctx),
                                () => depositArtisanSurplus(ctx, keep));
                        }
                        await collectWool(ctx, free());
                        await checkpoint();
                    },
                }],
            });
            if (stock?.met()) break;
            const wheel = spinningWool && !westOfMountain() ? lumbridgeWheel : seersWheel;
            await spin(input, output, wheel, () => level('Crafting') >= goal || stock?.readyToBank() === true);
            await leaveWheel(wheel);
        }
        stock?.report();
    }

    async function trainCrafting(target: number) {
        if (level('Crafting') >= target) return;
        announceTraining('Crafting', target);
        let woolInBank = true;
        while (level('Crafting') < Math.min(10, target)) {
            await resolveItemSupply(ctx, {
                name: wool.name, itemId: wool.id, count: () => count(wool.id), sources: [{
                    id: 'bank',
                    unavailable: () => woolInBank ? undefined : 'Bank wool exhausted',
                    acquire: () => prepareQuestStep(ctx, {
                        ...bankOptions, bank: westOfMountain() ? 'nearest' : draynorBank, slots: batchSpace(keep), withdraw: [withdraw(wool)],
                        selectWithdrawals: stock => {
                            const amount = Math.min(free(), stock.find(item => item.id === wool.id)?.count ?? 0);
                            return amount ? [withdraw(wool, amount)] : [withdraw(shears)];
                        },
                        observeBank: stock => {
                            woolInBank = stock.some(item => item.id === wool.id && item.count > 0);
                        },
                    }),
                }, {
                    id: 'sheep',
                    acquire: async () => {
                        if (!free()) await prepareQuestStep(ctx, { ...bankOptions, bank: draynorBank, slots: batchSpace(keep) });
                        await ensureShears();
                        if (!free()) await prepareQuestStep(ctx, { ...bankOptions, bank: draynorBank, slots: batchSpace(keep) });
                        await collectWool(ctx, free() + count(1759));
                        await checkpoint();
                    },
                }],
            });
            const wheel = westOfMountain() ? seersWheel : lumbridgeWheel;
            await spin(wool, 1759, wheel, () => level('Crafting') >= Math.min(10, target));
            await leaveWheel(wheel);
        }
        while (level('Crafting') < target) await spinFlax(() => level('Crafting') >= target);
    }

    async function ensureYewShortbow() {
        const levels = { Woodcutting: 60, Fletching: 65, Crafting: 10 };
        const items = { bow: shortbow, unstrung: unstrung.id, string: string.id, 'yew-log': yew.id };
        const met = (goal: BowGoal) => goal in levels ? level(goal as Skill) >= levels[goal as Skill] : count(items[goal as keyof typeof items]) > 0;
        const work: Record<BowGoal, () => Promise<void>> = {
            Woodcutting: () => trainWoodcutting(levels.Woodcutting),
            Fletching: () => trainFletching(levels.Fletching),
            Crafting: () => trainCrafting(levels.Crafting),
            'yew-log': async () => {
                await ensureAxe();
                if (!free()) await prepareQuestStep(ctx, { ...bankOptions, bank: seersBank, slots: 1 });
                await chop(yew, () => met('yew-log'));
            },
            unstrung: async () => {
                await ensureKnife();
                if (!await fletchLog(yew.id, 'shortbow')) throw new Error('Could not fletch an unstrung yew shortbow.');
                await sdk.waitForCondition(() => met('unstrung'), 6_000);
            },
            string: () => spinFlax(() => met('string'), 1),
            bow: async () => {
                if (!await stringBow(unstrung.id, shortbow)) throw new Error('Could not confirm that the yew shortbow was strung.');
            },
        };
        while (!met('bow')) {
            throwIfExecutionAborted();
            const step = nextYewBowRequirement(met);
            if (!step) throw new Error('Could not resolve the yew shortbow requirements.');
            auditEvent('decision', 'artisan-yew-shortbow-source', { path: step.path });
            await work[step.goal]();
            if (!met(step.goal)) throw new Error(`Could not verify yew shortbow requirement: ${step.goal}.`);
        }
    }

    return { ensureAxe, trainWoodcutting, trainFletching, trainCrafting, trainStandaloneCrafting, ensureYewShortbow };
}
