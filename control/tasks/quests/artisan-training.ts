import { resolveSkillDialogProduct } from '../../../sdk/action-quantity';
import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { woodcuttingTrees, type WoodcuttingSelection } from '../../woodcutting-routes';
import { fletchingChoices, fletchingOutputIds, minimumFletchingLevel, type FletchingSelection } from '../../fletching-selection';
import { openWoodcuttingBank, trainWoodcuttingAtGroves, workAtWoodcuttingGroves, type WoodcuttingGrove } from '../woodcutting-training';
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
const knife = { id: 946, name: 'Knife' };
const shears = { id: 1735, name: 'Shears' };
const wool = { id: 1737, name: 'Wool' };
const flax = { id: 1779, name: 'Flax' };
const string = { id: 1777, name: 'Bow string' };
const unstrung = { id: 68, name: 'Yew shortbow (u)' };
const shortbow = 857;

const axes = [
    { id: 1359, name: 'Rune axe' }, { id: 1357, name: 'Adamant axe' },
    { id: 1355, name: 'Mithril axe' }, { id: 1361, name: 'Black axe' },
    { id: 1353, name: 'Steel axe' }, { id: 1349, name: 'Iron axe' },
    { id: 1351, name: 'Bronze axe' },
];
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
const faladorWheel = { tile: [2981, 3313] as Tile };
type WheelSite = { tile: Tile; stairs?: Tile };
const flaxSites = {
    west: { patch: [2742, 3444] as Tile, bank: seersBank, wheel: seersWheel },
    east: { patch: [2888, 3424] as Tile, bank: [2947, 3368] as Tile, wheel: faladorWheel },
};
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
    const free = () => 28 - sdk.getInventory().length;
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

    async function buyTool(item: Item, tile: Tile, npc: RegExp, coins: number) {
        await ensureQuestCoins(ctx, coins, { ...bankOptions, bank: 'nearest' });
        await prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', slots: 1 });
        await travel(ctx, ...tile, 2);
        await buyQuestSupply(ctx, npc, item.name, coins);
        if (!count(item.id)) throw new Error(`Could not obtain ${item.name} for training.`);
    }

    async function ensureAxe() {
        const hasAxe = () => axes.some(axe => count(axe.id) || sdk.getEquipment().some(item => item.id === axe.id));
        if (hasAxe()) return;
        await prepareQuestStep(ctx, {
            ...bankOptions, bank: 'nearest', withdrawAny: true, withdraw: axes.map(axe => withdraw(axe)),
        });
        if (!hasAxe()) await buyTool(axes[6]!, [3231, 3203], /^bob$/i, 25);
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

    async function trainWoodcutting(target: number, selection?: WoodcuttingSelection) {
        if (level('Woodcutting') >= target) return;
        announceTraining('Woodcutting', target);
        await ensureAxe();
        if (selection) return trainWoodcuttingAtGroves(ctx, selection, target, checkpoint);
        while (level('Woodcutting') < target) {
            const tree = trees.findLast(entry => entry.level <= level('Woodcutting') && (!atDraynor || entry.level <= 30)) ?? trees[0];
            if (!free()) {
                await prepareQuestStep(ctx, { ...trainingBankOptions, bank: atDraynor ? draynorBank : tree.bank, slots: batchSpace() });
            }
            const nextLevel = trees.find(entry => entry.level > tree.level && (!atDraynor || entry.level <= 30))?.level ?? target;
            await chop(tree, () => level('Woodcutting') >= Math.min(target, nextLevel), atDraynor ? [3102, 3249] : tree.site, atDraynor);
        }
    }

    async function fletchLog(logId: number, product: string) {
        await bot.dismissBlockingUI();
        const log = find(logId);
        const tool = find(knife.id);
        if (!log || !tool) throw new Error('The log or knife is missing for Fletching.');
        const before = xp('Fletching');
        const action = await sdk.sendUseItemOnItem(tool.slot, log.slot);
        if (!action.success) return false;
        const option = () => resolveSkillDialogProduct(sdk.getDialog()?.options ?? [], product);
        await sdk.waitForCondition(() => !!option(), 4_000, { expectedTimeout: true }).catch(() => null);
        const chosen = option();
        if (!chosen) return false;
        await sdk.sendClickDialog(chosen.index);
        await sdk.waitForCondition(() => xp('Fletching') > before, 6_000, { expectedTimeout: true }).catch(() => null);
        return xp('Fletching') > before;
    }

    async function pickUpKnife() {
        const site: Tile = atDraynor ? [3224, 3202] : [2700, 3407];
        await groundItem(ctx, /^knife$/i, ...site);
    }

    async function ensureKnife() {
        if (count(knife.id)) return;
        await prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', withdraw: [withdraw(knife)] });
        if (!count(knife.id)) {
            await prepareQuestStep(ctx, { ...bankOptions, bank: 'nearest', slots: 1 });
            await pickUpKnife();
        }
    }

    async function trainSelectedFletching(target: number, selection: FletchingSelection) {
        const minimum = minimumFletchingLevel(selection);
        if (level('Fletching') < minimum) throw new Error(`This product requires Fletching ${minimum}.`);
        const outputIds = fletchingOutputIds(selection);
        const outputs = () => new Set(sdk.getInventory().filter(item => outputIds.has(item.id)).map(item => item.id));
        let bankHasLogs = false;
        const checkedLogIds = new Set<number>();
        let grove: WoodcuttingGrove | undefined;
        let misses = 0;

        type Choices = ReturnType<typeof fletchingChoices>;

        function surplus(choices: Choices) {
            const logIds = new Set<number>(choices.map(({ log }) => log));
            const canGather = choices.some(({ tree }) => woodcuttingTrees[tree].level <= level('Woodcutting'));
            const axeEquipped = sdk.getEquipment().some(item => axes.some(tool => tool.id === item.id));
            const axe = canGather && !axeEquipped ? axes.find(tool => count(tool.id))?.id : undefined;
            return [...new Set(sdk.getInventory().map(item => item.id))].flatMap(id => {
                if (logIds.has(id)) return [];
                const amount = count(id) - Number(id === knife.id || id === axe);
                return amount > 0 ? [{ id, amount }] : [];
            });
        }

        async function bankForFletching(choices: Choices, preparing = false) {
            if (grove && selection.mode === 'bank') {
                try {
                    await openWoodcuttingBank(ctx, grove);
                } catch (error) {
                    throwIfExecutionAborted();
                    auditEvent('setback', 'fletching-grove-bank-unavailable', { bank: grove.bank.name, message: String(error) });
                    await openNearestQuestBank(ctx);
                }
            } else {
                await openNearestQuestBank(ctx);
            }
            try {
                for (const { id, amount } of surplus(choices)) {
                    const item = find(id);
                    if (!item) continue;
                    const stored = await bot.depositItem(item, amount);
                    if (!stored.success) throw new Error(stored.message);
                }
                if (!count(knife.id)) {
                    if (!free()) {
                        const log = choices.map(({ log }) => find(log)).find(item => item !== undefined);
                        if (!log) throw new Error('Need a free backpack slot for a knife.');
                        const stored = await bot.depositItem(log, 1);
                        if (!stored.success) throw new Error(stored.message);
                    }
                    const bankedKnife = sdk.getBankItems().find(item => item.id === knife.id && item.count > 0);
                    if (bankedKnife) {
                        const taken = await bot.withdrawItem(bankedKnife, 1, { asNote: false });
                        if (!taken.success) throw new Error(taken.message);
                    }
                }
                if (preparing && choices.some(({ log }) => count(log))) return;

                const knifeSlot = Number(!count(knife.id));
                for (const { log } of choices) {
                    checkedLogIds.add(log);
                    const entry = sdk.getBankItems().find(item => item.id === log);
                    const amount = Math.min(free() - knifeSlot, entry?.count ?? 0);
                    if (!entry || amount <= 0) continue;
                    const taken = await bot.withdrawItem(entry, amount, { asNote: false });
                    if (!taken.success) throw new Error(taken.message);
                }
                bankHasLogs = choices.some(({ log }) => sdk.getBankItems().some(item => item.id === log && item.count > 0));
            } finally {
                if (sdk.isBankOpen()) await bot.closeBank();
            }
        }

        const initial = fletchingChoices(selection, level('Fletching'));
        if (!count(knife.id) || !initial.some(({ log }) => count(log)) || surplus(initial).length) {
            questPhase('fletching-prepare', 'Bank surplus items and prepare the Fletching backpack');
            await bankForFletching(initial, true);
        }
        if (!count(knife.id)) await pickUpKnife();

        while (level('Fletching') < target) {
            throwIfExecutionAborted();
            const choices = fletchingChoices(selection, level('Fletching'));
            const selected = choices.find(choice => count(choice.log));
            if (selected) {
                if (await fletchLog(selected.log, selected.product)) {
                    misses = 0;
                    await checkpoint();
                } else if (++misses >= 3) throw new Error(`Could not confirm Fletching progress for ${selected.product}.`);
                else await sdk.waitForTicks(3);
                continue;
            }

            const bankProducts = selection.mode === 'bank';
            if (!bankProducts && outputs().size) {
                questPhase('fletching-drop', 'Drop finished Fletching products');
                for (const id of outputIds) {
                    const item = find(id);
                    if (!item) continue;
                    const dropped = await bot.dropItem(item);
                    if (!dropped.success) throw new Error(dropped.message);
                }
            }
            if (bankHasLogs || choices.some(({ log }) => !checkedLogIds.has(log)) || bankProducts && outputs().size) {
                questPhase('fletching-bank', { mode: selection.mode }, 'Bank products or withdraw logs for Fletching');
                await bankForFletching(choices);
                if (choices.some(({ log }) => count(log))) continue;
            }

            const harvest = choices.find(({ tree }) => woodcuttingTrees[tree].level <= level('Woodcutting'));
            if (!harvest) {
                const tree = woodcuttingTrees[choices[0]!.tree];
                throw new Error(`No eligible logs in the bank. Cutting ${tree.label.toLowerCase()} trees requires Woodcutting ${tree.level}.`);
            }
            await ensureAxe();
            if (!free()) throw new Error('Need a free backpack slot for harvested logs.');
            grove = await workAtWoodcuttingGroves(ctx, harvest.tree, selection.mode, () => free() === 0, checkpoint);
        }
    }

    async function trainFletching(target: number, selection?: FletchingSelection) {
        if (level('Fletching') >= target) return;
        announceTraining('Fletching', target);
        if (selection) return trainSelectedFletching(target, selection);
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
            if (!banked || eligible.some(entry => banked!.some(item => item.id === entry.id && item.count > 0))) {
                await prepareQuestStep(ctx, {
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
                });
                if (eligible.some(entry => count(entry.id))) continue;
            }
            await ensureAxe();
            if (!free()) await prepareQuestStep(ctx, { ...trainingBankOptions, bank: storage, slots: batchSpace() });
            await chop(tree, () => eligible.some(entry => entry.level > tree.level && entry.level <= level('Woodcutting')),
                atDraynor && tree.level <= 30 ? [3102, 3249] : tree.site);
        }
    }

    async function takeFlax(target: number, patch: Tile) {
        if (count(flax.id) >= target) return;
        questPhase('artisan-gather-flax', { target }, 'Gather flax for the spinning wheel');
        await travel(ctx, ...patch, 3);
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
            } else if (++misses >= 8) throw new Error(`Could not pick flax near ${patch.join(', ')}.`);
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
            await travel(ctx, ...wheelSite.tile, 0, wheelSite.stairs ? 1 : 0);
        }
        const wheel = await questLoc(ctx, /^spinning wheel$/i);
        while (!until()) {
            throwIfExecutionAborted();
            const item = find(input.id);
            if (!item) break;
            const before = count(output);
            const result = await bot.useItemOnLoc(item, wheel);
            if (count(output) <= before) {
                await sdk.waitForCondition(() => count(output) > before, 6_500, { expectedTimeout: true }).catch(() => null);
            }
            if (count(output) <= before) throw new Error(`Could not verify spinning ${input.name}: ${result.message}`);
            await sdk.waitForTicks(3);
            await checkpoint();
        }
    }

    async function leaveWheel(wheel: WheelSite) {
        if (!wheel.stairs) return;
        if (wheel === lumbridgeWheel) await travel(ctx, 3205, 3209, 0, 1);
        await changeFloor(ctx, 'down', ...wheel.stairs, 5, { requireReachable: true });
    }

    async function spinFlax(until: () => boolean, amount?: number) {
        const { patch, bank, wheel } = westOfMountain() ? flaxSites.west : flaxSites.east;
        if (!count(flax.id)) {
            const storage = amount === undefined ? trainingBankOptions : bankOptions;
            const batch = amount ?? batchSpace();
            await prepareQuestStep(ctx, { ...storage, bank, slots: batch, withdraw: [withdraw(flax, batch)] });
            await takeFlax(batch, patch);
        }
        await spin(flax, string.id, wheel, until);
        await leaveWheel(wheel);
    }

    async function trainCrafting(target: number) {
        if (level('Crafting') >= target) return;
        announceTraining('Crafting', target);
        let woolInBank = true;
        while (level('Crafting') < Math.min(10, target)) {
            if (!count(wool.id) && woolInBank) {
                await prepareQuestStep(ctx, {
                    ...bankOptions, bank: westOfMountain() ? 'nearest' : draynorBank, slots: batchSpace(keep), withdraw: [withdraw(wool)],
                    selectWithdrawals: stock => {
                        const amount = Math.min(free(), stock.find(item => item.id === wool.id)?.count ?? 0);
                        return amount ? [withdraw(wool, amount)] : [withdraw(shears)];
                    },
                    observeBank: stock => {
                        woolInBank = stock.some(item => item.id === wool.id && item.count > 0);
                    },
                });
            }
            if (!count(wool.id)) {
                if (!free()) await prepareQuestStep(ctx, { ...bankOptions, bank: draynorBank, slots: batchSpace(keep) });
                if (!count(shears.id)) {
                    try {
                        await groundItem(ctx, /^shears$/i, 3152, 3306);
                    } catch (error) {
                        throwIfExecutionAborted();
                        if (sdk.getState()?.player?.isDead) throw error;
                        await buyTool(shears, [3211, 3246], /^shop (?:keeper|assistant)$/i, 10);
                    }
                }
                if (!free()) await prepareQuestStep(ctx, { ...bankOptions, bank: draynorBank, slots: batchSpace(keep) });
                await collectWool(ctx, free() + count(1759));
                await checkpoint();
            }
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
                await bot.dismissBlockingUI();
                const action = await sdk.sendUseItemOnItem(find(string.id)!.slot, find(unstrung.id)!.slot);
                if (!action.success) throw new Error(action.message);
                await sdk.waitForCondition(() => met('bow'), 6_000);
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

    return { ensureAxe, trainWoodcutting, trainFletching, trainCrafting, ensureYewShortbow };
}
