import { fishRecipes } from '../../sdk/fish-recipes';
import { tackleForecast, type FishingForecastRow } from '../fishing-progression';
import { rawFish, stages, guildStages, guildToolSpawns, eligibleFishingStage, fishingAreaName, bankedCookingRecipe, type FishingArea, type FishingStage as Stage } from '../fishing-methods';
import { executionContext, throwIfExecutionAborted } from '../../sdk/execution-context';
import { ShopSupplyError } from './shop-supply';
import { fishingTackleSources } from './fishing-tackle';
import { ensureCoins } from './coin-supply';
import { gauntlets, knife, log, prepareSharkTackle, wearCookingGauntlets } from './shark-tackle';
import { cookSharksFast, harpoonSharksFast } from './shark-timing';
import { cookingReceipt } from './food-cooking';
import { observedSkill } from '../../sdk/state-lookups';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { reportTaskActivity } from '../dashboard-task-activity';
import { explainCooking } from '../activity-explanations';
import { skillXpForLevel } from '../../sdk/production';
import { reportBankStockTarget } from './bank-stock';
import { bankLocations, type Tile } from '../bank-locations';
import { inGnomeStronghold, leaveGnomeStronghold } from './gnome-stronghold';
import { resolveItemSupply } from './supply-sources';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const catherbyBank = { name: 'Catherby Bank', x: 2809, z: 3441 };
const catherbyRange = { name: 'the Catherby range', x: 2817, z: 3444 };
const harrysShop = { name: 'Harry’s Fishing Shop', x: 2835, z: 3445 };
const beach = { name: 'the Catherby fishing spots', x: 2845, z: 3433 };
// Land tiles beside the four groups of NPC movement tiles on the beach.
const shoreline = [{ x: 2837, z: 3432 }, beach, { x: 2853, z: 3425 }, { x: 2859, z: 3427 }];
// Keep long-distance recovery out of the entrance door's 15-tile scan range.
const guildApproach = { name: 'the Fishing Guild entrance', x: 2613, z: 3376 };
const guildEntrance = { x: 2611, z: 3393 };
const guildDocks = { name: 'the Fishing Guild docks', x: 2611, z: 3414 };
const shorelineSearchTimeout = 240_000;
const banks = [catherbyBank, { name: 'the bank', x: 2655, z: 3284 }, ...Object.values(bankLocations)];
const capacity = 28;
const coins = 995;

const rawFishIds = new Set(Object.values(rawFish).map(fish => fish.id));
const cookedShark = fishRecipes.shark.cooked;

const locations = {
    catherby: {
        name: fishingAreaName.catherby, bank: catherbyBank, range: catherbyRange, rangeApproach: catherbyRange, rangeTolerance: 3,
        start: beach, search: shoreline, stages,
    },
    guild: {
        name: fishingAreaName.guild, bank: { name: 'Fishing Guild Bank', x: 2586, z: 3419 },
        range: { name: 'the Fishing Guild range', x: 2616, z: 3396 },
        rangeApproach: { name: 'the Fishing Guild range', x: 2616, z: 3398 }, rangeTolerance: 0,
        start: guildDocks, search: [
            guildDocks, { x: 2611, z: 3412 }, { x: 2603, z: 3413 }, { x: 2607, z: 3415 },
            { x: 2604, z: 3420 }, { x: 2604, z: 3425 }, { x: 2599, z: 3420 },
        ], stages: guildStages,
    },
};

function skill(state: BotWorldState, name: 'Fishing' | 'Cooking') {
    return observedSkill(state.skills, name);
}

export function selectFishingStage(state: BotWorldState, cook: boolean, area: FishingArea = 'catherby') {
    const fishing = skill(state, 'Fishing')?.level;
    const cooking = cook ? skill(state, 'Cooking')?.level : undefined;
    if (fishing === undefined || (cook && cooking === undefined)) throw new Error('Fishing or Cooking level is unavailable.');
    // If Cooking has fallen behind, keep catching a fish that can grant
    // Cooking XP, including when Fishing already qualifies for sharks.
    const site = locations[area];
    const stage = eligibleFishingStage(fishing,cooking,area);
    if (!stage) throw new Error(`No fishing method at ${site.name} is available at the current levels.`);
    return stage;
}

const quantity = (state: BotWorldState, id: number) =>
    state.inventory.reduce((count, item) => count + (item.id === id ? item.count : 0), 0);

const fishingEnv = () => executionContext.getStore()?.fleet?.env ?? process.env;
const cookingActivity = (activity = fishingEnv().RS_ACTIVITY) => activity === 'fish-sharks-cook' || activity === 'fish-sharks-guild-cook';
const guildActivity = (activity = fishingEnv().RS_ACTIVITY) => activity === 'fish-sharks-guild' || activity === 'fish-sharks-guild-cook';

export async function fishSharks(ctx: ScriptContext, cook = cookingActivity(),
    checkpoint?: TaskCheckpoint, area: FishingArea = guildActivity() ? 'guild' : 'catherby',
    bankTarget = fishingEnv().RS_ACTIVITY_BANK_TARGET ? Number(fishingEnv().RS_ACTIVITY_BANK_TARGET) : undefined,
    goal?: { skill: 'Fishing' | 'Cooking'; level: number },
    options: { product?: number; preservePack?: boolean; reserveCoins?: number; inline?: boolean } = {}) {
    // An inline caller may itself have a bank target for another product.
    if (goal) bankTarget = undefined;
    if (bankTarget !== undefined && (!Number.isSafeInteger(bankTarget) || bankTarget < 1 || bankTarget > 100_000)) {
        throw new Error('Choose a bank target between 1 and 100,000 sharks.');
    }
    const { bot, sdk } = ctx;
    const product = options.product ?? (cook ? cookedShark : rawFish.shark.id);
    const targetRecipe = Object.values(fishRecipes).find(recipe => (cook ? recipe.cooked : recipe.raw) === product);
    if (!targetRecipe) throw new Error('Unsupported fishing product ' + product);
    const targetRaw = targetRecipe.raw;
    const guildSharks = area === 'guild' && targetRaw === rawFish.shark.id && !options.preservePack && !options.inline;
    const timed = guildSharks && fishingEnv().RS_SHARK_TIMING !== '0';
    let checkedTackle = false, fastFishing = false, missedLoads = 0;
    const keepGloves = (id: number) => timed && cook && id === gauntlets;
    // Secondary catches share a method with their primary fish.
    const methodRaw = ({ 321: 317, 341: 353, 363: 353, 371: 359 } as Record<number, number>)[targetRaw] ?? targetRaw;
    if (options.product !== undefined && !stages.some(stage => stage.fish.id === methodRaw)) {
        throw new Error('No coastal method for fishing product ' + product);
    }
    let remaining = Infinity;
    let observedBanked: number | undefined;
    let selectedStage: Stage | undefined;
    type Action = 'bank' | 'tackle' | 'fish' | 'cook' | 'complete';
    type ProgressRow = {
        key: string; title: string; image: number | string; status: 'Complete' | 'Current' | 'Planned' | 'Conditional';
        label?: string; value?: number; max?: number; detail?: string;
        children?: FishingForecastRow[];
        explanation?: { purpose?: string; decision?: string; quantity?: string };
    };
    const site = locations[area];
    reportTaskActivity(`Preparing to fish at ${site.name}`);
    await sdk.waitForReady();
    const life = sdk.getState()?.player?.lifeId;
    const retained = new Set(options.preservePack ? sdk.getInventory().map(item => item.id)
        .filter(id => id !== product && id !== targetRaw) : []);
    // Cooking inputs retained by the caller are not production inputs.
    const spare = () => capacity - current().inventory.length;
    const coinReserve = Math.max(options.reserveCoins ?? 0, options.preservePack ? quantity(current(), coins) : 0);
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Fishing requires a fresh game state and a living player.');
        }
        return { ...state, player: state.player };
    }

    function observe(predicate: (state: BotWorldState) => boolean, timeout: number, expectedTimeout = false) {
        return sdk.waitForCondition(state => !state.inGame || !state.player || state.player.lifeId !== life || state.player.isDead || predicate(state), timeout, { expectedTimeout }).catch(error => {
            if (error instanceof Error && error.message === 'waitForCondition timed out') return null;
            throw error;
        });
    }

    function chooseStage(state: BotWorldState) {
        if (options.product !== undefined) {
            const exact = site.stages.find(stage => stage.fish.id === methodRaw);
            if (exact && (skill(state, 'Fishing')?.level ?? 0) >= exact.level &&
                (!cook || (skill(state, 'Cooking')?.level ?? 0) >= targetRecipe!.level)) return exact;
        }
        // During training do not advance to a method above the exact goal.
        if (options.product !== undefined) {
            const max = stages.find(stage => stage.fish.id === methodRaw)!.level;
            const eligible = site.stages.findLast(stage => stage.level <= Math.max(area === 'guild' ? 68 : 1, max) &&
                (skill(state, 'Fishing')?.level ?? 0) >= stage.level &&
                (!cook || (skill(state, 'Cooking')?.level ?? 0) >= stage.fish.cooking));
            if (eligible) return eligible;
        }
        return selectFishingStage(state, cook, area);
    }

    // The execution method and its unlocks come from the same stage table
    // that chooses the next cast. Publish observed stock separately from the
    // forecast; intermediate catches are not credited to the shark order.
    function publishOrder(action: Action, stage = selectedStage, input?: typeof targetRecipe) {
        const state = current();
        if (bankTarget === undefined && !goal) return;
        const exact = site.stages.find(method => method.fish.id === methodRaw);
        const name = targetRecipe!.name.replace(/^Raw /i, cook ? 'cooked ' : 'raw ').toLowerCase() +
            (targetRaw === rawFish.shark.id ? 's' : '');
        const rows: ProgressRow[] = [];
        function levelRow(name: 'Fishing' | 'Cooking', level: number) {
            const reading = skill(state, name);
            const value = reading?.experience;
            const max = skillXpForLevel(level);
            const done = (reading?.baseLevel ?? 0) >= level;
            if (action === 'complete' && bankTarget !== undefined && !done) return;
            rows.push({key:'level:' + name, title:'Train ' + name + ' to ' + level, image:name,
                status:done ? 'Complete' : (name==='Fishing' && action==='fish' || name==='Cooking' && action==='cook') ? 'Current' : 'Planned',
                ...(reading && {label:'Level ' + reading.baseLevel + (done || !(max > 0) || value === undefined ? '' :
                        ' · ' + value.toLocaleString('en-US') + ' / ' + max.toLocaleString('en-US') + ' XP'),
                    ...(max > 0 && {value:done ? max : Math.min(max,value ?? 0),max})}),
                explanation:{purpose:goal?.skill === name ? 'Requested skill level.' :
                    `Required to ${name === 'Fishing' ? 'catch' : 'cook'} ${targetRecipe!.name.replace(/^Raw /i,'').toLowerCase()}.`}});
        }
        if (goal?.skill === 'Fishing') levelRow('Fishing', goal.level);
        else if (exact && bankTarget !== undefined) levelRow('Fishing', exact.level);
        if (goal?.skill === 'Cooking') levelRow('Cooking', goal.level);
        else if (cook && bankTarget !== undefined) levelRow('Cooking', targetRecipe!.level);
        if (stage && action !== 'complete') {
            const hasTool = quantity(state,stage.tool.id) > 0;
            rows.push({key:'tackle',title:'Obtain ' + stage.tool.name,image:stage.tool.id,
                status:hasTool ? 'Complete' : action === 'tackle' ? 'Current' : action === 'cook' ? 'Conditional' : 'Planned',
                explanation:{purpose:'Required for catching ' + stage.label + '.'},
                ...(hasTool ? {} : {children:tackleForecast(stage,state.bank.isOpen?state.bank.items:undefined,area).children})});
            const levels = `Fishing ${stage.level}${cook ? ' · Cooking ' + stage.fish.cooking : ''}`;
            rows.push({key:'catch',title:'Catch ' + stage.label + ' at ' + site.name,image:stage.fish.id,
                status:action === 'fish' ? 'Current' : action === 'cook' ? 'Conditional' : 'Planned',detail:levels,
                explanation:{decision:stage.fish.id === methodRaw ? 'Selected method for the requested fish.' :
                    'Selected training method at the observed Fishing and Cooking levels.'}});
            if (cook) {
                const recipe=input ?? stage.fish.recipe;
                const rawCount=quantity(state,recipe.raw);
                rows.push({key:'cook',title:'Cook ' + recipe.name.toLowerCase().replace(/^raw /,'') + ' at ' + site.name,
                    image:recipe.cooked,status:action === 'cook' ? 'Current' : 'Planned',
                    ...(action === 'cook' && rawCount > 0 && {label:rawCount.toLocaleString('en-US') + ' raw fish at last check'}),
                    explanation:{purpose:recipe.raw === targetRaw ? 'Cook this fish for the bank order; only successful cooks count.' :
                        'Train Cooking with the selected catch.'}});
            }
            if (bankTarget !== undefined && stage.fish.id !== methodRaw && exact) {
                const index=site.stages.indexOf(stage);
                const reservedTools=new Set([stage.tool.id]);
                for (const next of site.stages.slice(index+1,site.stages.indexOf(exact)+1)) {
                    const children=reservedTools.has(next.tool.id) ? [] : [tackleForecast(next,state.bank.isOpen?state.bank.items:undefined,area)];
                    reservedTools.add(next.tool.id);
                    rows.push({key:'method:'+next.fish.id,title:'Catch' + (cook ? ' and cook ' : ' ') + next.label,
                        image:cook ? next.fish.recipe.cooked : next.fish.id,status:'Conditional',
                        detail:`Fishing ${next.level}${cook ? ' · Cooking ' + next.fish.cooking : ''}`,children});
                }
            }
        } else if (action === 'cook' && input) {
            rows.push({key:'cook',title:'Cook ' + input.name.toLowerCase().replace(/^raw /,'') + ' at ' + site.name,
                image:input.cooked,status:'Current',label:quantity(state,input.raw).toLocaleString('en-US')+' raw fish at last check'});
        }
        if (bankTarget !== undefined && action !== 'complete')
            rows.push({key:'bank',title:'Bank ' + name,image:product,status:action === 'bank' ? 'Current' : 'Planned'});
        auditEvent(action === 'complete' ? 'milestone' : 'decision','fishing-production-order',{
            title:bankTarget !== undefined ? 'Produce ' + name : 'Train ' + goal!.skill,
            product, stockLabel:name, target:bankTarget, banked:observedBanked, action, rows,
            ...(stage && {tool:stage.tool.id}),
            explanation:{purpose:bankTarget !== undefined ? 'Fulfil the requested bank stock using eligible fishing and any required cooking.' :
                'Train to the requested level using the eligible fishing method.'}
        });
    }

    async function requireAction(label: string, action: Promise<{ success: boolean; message: string }>) {
        const result = await action;
        if (!result.success) throw new Error(`${label}: ${result.message}`);
    }

    async function walk(target: Tile & { name: string }, tolerance: number, label: string, destination = false) {
        const { player } = current();
        const distance = Math.max(Math.abs(player.worldX - target.x), Math.abs(player.worldZ - target.z));
        if (distance > tolerance) {
            reportTaskActivity(`Walking to ${target.name}`);
            auditEvent('decision', 'fishing-walk', { target, distance });
        }
        await requireAction(label, destination
            ? bot.travelTo({ x: target.x, z: target.z, level: 0 }, { tolerance })
            : bot.walkTo(target.x, target.z, tolerance));
    }

    function insideGuild(state: BotWorldState) {
        const player = state.player;
        return !!player && player.level === 0 && player.worldX >= 2584 && player.worldX <= 2619
            && player.worldZ >= 3394 && player.worldZ <= 3426;
    }

    async function enterGuild() {
        if (insideGuild(current())) return;
        if (current().bank.isOpen) await requireAction('Close the bank', bot.closeBank());
        if (current().shop.isOpen) await requireAction('Close the shop', bot.closeShop());
        const atEntrance = ({ player }: BotWorldState) => player?.level === 0 &&
            player.worldX === guildEntrance.x && player.worldZ === guildEntrance.z;
        const { player } = current();
        const onApproach = player.level === 0 && player.worldZ >= guildApproach.z && player.worldZ <= guildEntrance.z &&
            Math.abs(player.worldX - guildEntrance.x) <= 4;
        if (!onApproach) await walk(guildApproach, 0, 'Reach the Fishing Guild entrance', true);
        reportTaskActivity('Entering the Fishing Guild');
        for (let attempt = 0; attempt < 6; attempt++) {
            if (insideGuild(current())) return;
            const locs = await sdk.scanNearbyLocs(8);
            const door = locs.find(loc => loc.id === 2025 && loc.level === 0 && loc.x === guildEntrance.x && loc.z === 3394);
            const open = locs.some(loc => loc.id === 1535 && loc.level === 0 && loc.x === guildEntrance.x && loc.z === guildEntrance.z);
            if (open) {
                const crossed = await sdk.sendWalk(guildEntrance.x, 3395, false);
                if (crossed.success) await observe(insideGuild, 4_000);
            } else if (!atEntrance(current())) {
                // Approach without the generic walker's door handling.
                const step = await sdk.sendWalk(guildEntrance.x, guildEntrance.z, true);
                if (step.success) await observe(state => atEntrance(state) || insideGuild(state), 4_000);
            } else if (door) {
                const action = await sdk.sendInteractLoc(door.x, door.z, door.id, 1);
                if (action.success) await observe(insideGuild, 4_000);
            }
            if (insideGuild(current())) return;
            await sdk.waitForTicks(1);
        }
        throw new Error('Crossing the Fishing Guild entrance was not confirmed.');
    }

    async function openBank(target: (typeof banks)[number], destination = false) {
        if (current().bank.isOpen) return;
        await walk(target, 3, 'Reach the bank', destination);
        await bot.dismissBlockingUI();
        if (current().interface?.isOpen) await requireAction('Close the open interface', bot.closeInterface());
        reportTaskActivity(`Opening ${target.name}`);
        await requireAction('Open the bank', bot.openBank());
        if (!current().bank.isOpen) throw new Error('The bank did not open.');
    }

    function bankedSharks(state: BotWorldState) {
        if (!state.bank.isOpen) throw new Error('Open the bank before reading the shark stock.');
        return state.bank.items.find(item => item.id === product)?.count ?? 0;
    }

    async function finishAtBank() {
        if (goal && (skill(current(), goal.skill)?.baseLevel ?? 0) >= goal.level) {
            publishOrder('complete');
            await requireAction('Close the bank', bot.closeBank());
            return true;
        }
        if (bankTarget === undefined) return false;
        const banked = bankedSharks(current());
        observedBanked = banked;
        remaining = Math.max(0, bankTarget - banked);
        if (remaining) { publishOrder('bank'); return false; }
        publishOrder('complete');
        if (options.inline) await bankBackpack(site.bank, 'Banking production supplies');
        await requireAction('Close the bank', bot.closeBank());
        if (!options.inline) reportBankStockTarget(banked, bankTarget, { item: product, activity: 'fishing', area });
        else auditEvent('milestone', 'requirement-satisfied', { goal: 'banked fishing product', itemId: product, target: bankTarget, banked, area });
        return true;
    }

    async function deposit(id: number) {
        const state = current();
        const item = state.inventory.find(entry => entry.id === id);
        if (!item) return;
        const expected = bankTarget !== undefined && id === product ? bankedSharks(state) + quantity(state, id) : undefined;
        await requireAction(`Deposit ${item.name}`, bot.depositItem(item, -1));
        if (quantity(current(), id)) throw new Error(`Deposit of ${item.name} was not confirmed.`);
        if (expected !== undefined && bankedSharks(current()) < expected) {
            await sdk.waitForCondition(next => next.bank.isOpen && bankedSharks(next) >= expected, 5_000);
        }
    }

    async function bankBackpack(bank: (typeof banks)[number], label: string, keepId?: number) {
        const items = current().inventory.filter(item => item.id !== keepId && !retained.has(item.id));
        if (items.length) reportTaskActivity(`${label} at ${bank.name}`);
        for (const id of new Set(items.map(item => item.id))) await deposit(id);
    }

    async function openFishingShop(tool: Stage['tool']) {
        await walk(harrysShop, 0, 'Reach Harry’s Fishing Shop');
        reportTaskActivity(`Checking for a ${tool.name} at ${harrysShop.name}`);
        let message = 'Harry was not visible.';
        for (let attempt = 1; attempt <= 3; attempt++) {
            const harry = current().nearbyNpcs.find(npc => npc.id === 576);
            if (harry) {
                const opened = await bot.openShop(harry);
                if (current().shop.isOpen) return;
                message = opened.message;
            } else {
                message = 'Harry was not visible.';
            }
            auditEvent('setback', 'fishing-shop-open-unconfirmed', { attempt, message });
            if (attempt < 3) await sdk.waitForTicks(2);
        }
        throw new ShopSupplyError('shop-unavailable', `Open Harry’s Fishing Shop: ${message}`);
    }

    async function pickUpGuildTool(tool: Stage['tool'], spawn: Tile & { approachX?: number }) {
        await walk({ name: `the ${tool.name} spawn`, x: spawn.approachX ?? spawn.x, z: spawn.z }, 0,
            `Reach the Fishing Guild ${tool.name} spawn`);
        reportTaskActivity(`Looking for a ${tool.name} inside the Fishing Guild`);
        for (let attempt = 0; attempt < 3 && !quantity(current(), tool.id); attempt++) {
            const item = (await sdk.scanGroundItems(3)).find(item => item.id === tool.id && item.x === spawn.x && item.z === spawn.z);
            if (item) {
                reportTaskActivity(`Picking up a ${tool.name} inside the Fishing Guild`);
                await bot.pickupItem(item);
            }
            if (!quantity(current(), tool.id)) await sdk.waitForTicks(3);
        }
    }

    async function prepareTool(tool: Stage['tool']) {
        const spawn = guildToolSpawns[tool.id];
        const stored = () => current().bank.items.find(item => item.id === tool.id && item.count > 0);
        const closeBank = async () => {
            if (current().bank.isOpen) await requireAction('Close the bank', bot.closeBank());
        };
        const result = await resolveItemSupply(ctx, {
            itemId: tool.id, name: tool.name,
            count: () => quantity(current(), tool.id),
            sources: [
                {
                    id: 'bank',
                    unavailable: () => stored() ? undefined : `No banked ${tool.name}`,
                    acquire: async () => {
                        const item = stored();
                        if (!item) return;
                        reportTaskActivity(`Withdrawing a ${tool.name} at ${site.bank.name}`);
                        await requireAction(`Withdraw a ${tool.name}`, bot.withdrawItem(item, 1));
                    },
                },
                {
                    id: 'fishing-guild-spawn',
                    unavailable: () => area !== 'guild' ? 'Using the Catherby fishing route'
                        : spawn ? undefined : `No Fishing Guild spawn for a ${tool.name}`,
                    acquire: async () => {
                        if (!spawn) return;
                        await closeBank();
                        await pickUpGuildTool(tool, spawn);
                    },
                },
                ...fishingTackleSources(ctx, tool, 1, {
                    reserveCoins: coinReserve,
                    fund: target => ensureCoins(ctx, target, { bank: 'nearest', keep: /.*/ }, [], {
                        reserveBread: true, protectFood: true,
                    }),
                }, checkpoint, 'harry', () => openFishingShop(tool)),
            ],
        });
        await closeBank();
        if (result.shortage) throw new Error(`A ${tool.name} is required: ${result.blocker}.`);
        // A fallback may have taken us to Port Sarim. Restore the fishing
        // checkpoint via destination travel, not a local walk.
        if (area === 'guild' && !insideGuild(current())) await enterGuild();
        if (area === 'catherby') {
            const {player} = current();
            if (Math.max(Math.abs(player.worldX - site.bank.x), Math.abs(player.worldZ - site.bank.z)) > 60)
                await walk(site.bank, 3, 'Return to Catherby after acquiring tackle', true);
        }
        if (quantity(current(), coins) && !retained.has(coins)) {
            await openBank(site.bank);
            await bankBackpack(site.bank, 'Returning leftover supply coins', tool.id);
            await closeBank();
        }
    }

    async function cookBackpack() {
        const fish = Object.values(rawFish).sort((a, b) => b.cooking - a.cooking);
        function nextFish() {
            const state = current();
            const cooking = skill(state, 'Cooking')?.level ?? 0;
            const recipe = fish.find(entry => entry.cooking <= cooking && !retained.has(entry.id) && quantity(state, entry.id));
            const item = state.inventory.find(item => item.id === recipe?.id);
            return recipe && item ? { recipe, item } : undefined;
        }

        const first = nextFish();
        if (!first) return;
        publishOrder('cook', selectedStage, first.recipe.recipe);
        await walk(site.rangeApproach, site.rangeTolerance, `Reach ${site.range.name}`);
        const range = current().nearbyLocs.find(loc => loc.id === 2728 && loc.x === site.range.x && loc.z === site.range.z);
        if (!range) throw new Error(`${site.range.name} was not visible.`);
        const startingXp = skill(current(), 'Cooking')?.experience ?? 0;
        const initialSharks = quantity(current(), rawFish.shark.id);
        const initialCooked = quantity(current(), cookedShark);
        let processed = 0;
        let misses = 0;
        if (timed && first.recipe.id === rawFish.shark.id && initialSharks > 1) {
            processed = await cookSharksFast({ sdk, current, observe }, range);
            await checkpoint?.();
        }
        let lastInput: number | undefined, lastCookingLevel: number | undefined;
        for (let next = nextFish(); next; next = nextFish()) {
            const { recipe, item } = next;
            const { id, name } = item;
            const cookingLevel = skill(current(), 'Cooking')?.baseLevel;
            if (lastInput !== id || lastCookingLevel !== cookingLevel) {
                publishOrder('cook', selectedStage, recipe.recipe);
                lastInput = id; lastCookingLevel = cookingLevel;
            }
            const beforeItems = current().inventory.map(item => ({ ...item }));
            const count = quantity(current(), id);
            const action = misses ? 'Retrying cooking' : 'Cooking';
            reportTaskActivity(`${action} ${recipe.name} at ${site.range.name}`);
            const result = await bot.useItemOnLoc(item, range, { timeout: 5_000 });
            // Both a cook and a burn consume the raw fish. Reconcile the
            // inventory even when the SDK could not confirm the interaction.
            await observe(state => quantity(state, id) < count, 5_000, true);
            if (quantity(current(), id) >= count) await sdk.waitForTicks(2);
            const remaining = quantity(current(), id);
            if (remaining < count) {
                let receipt = cookingReceipt(beforeItems, current().inventory, recipe.recipe);
                if (receipt.acquired + receipt.burned !== receipt.consumed) {
                    await observe(state => {
                        const r = cookingReceipt(beforeItems, state.inventory, recipe.recipe);
                        return r.consumed > 0 && r.acquired + r.burned === r.consumed;
                    }, 5_000, true);
                    receipt = cookingReceipt(beforeItems, current().inventory, recipe.recipe);
                }
                if (receipt.consumed <= 0 || receipt.acquired + receipt.burned !== receipt.consumed)
                    throw new Error('Unverified cooking receipt for ' + id);
                processed += receipt.consumed;
                if (misses) auditEvent('milestone', 'cooking-retry-recovered', { fish: id, misses });
                misses = 0;
                // Relaunching at the range resumes cooking any raw fish left in the backpack.
                await checkpoint?.();
                continue;
            }
            const message = result.success ? 'No raw fish was consumed.' : result.message;
            auditEvent('setback', 'cooking-action-unconfirmed', { fish: id, remaining, attempt: ++misses, message });
            if (misses >= 4) throw new Error(`Cooking ${name} at ${site.range.name} made no progress after ${misses} attempts. ${message}`);
        }
        const batch = {
            processed, area, bankTarget,
            sharksProcessed: initialSharks - quantity(current(), rawFish.shark.id),
            sharksCooked: quantity(current(), cookedShark) - initialCooked,
            xpGained: (skill(current(), 'Cooking')?.experience ?? 0) - startingXp,
        };
        auditEvent('milestone', 'cooking-batch-completed', { ...batch, explanation:explainCooking(batch) });
    }

    async function fishBackpack(stage: Stage) {
        await walk(site.start, area === 'guild' ? 0 : 3, `Reach ${site.start.name}`);
        let recasting = false;
        let lastReportedFishingLevel = skill(current(),'Fishing')?.baseLevel;
        let casts = 0;
        let consecutiveDryCasts = 0;
        const exhausted = new Set<number>();
        let noProgressCasts = 0;
        let searchStarted: number | undefined;
        const activityLabel = `Fishing for ${stage.label} at ${site.name}`;
        const catchCount = (state: BotWorldState) =>
            state.inventory.reduce((count, item) => count + (rawFishIds.has(item.id) ? item.count : 0), 0);
        const batchComplete = (state: BotWorldState) =>
            state.inventory.length >= capacity || (remaining !== Infinity && quantity(state, targetRaw) >= remaining)
            || chooseStage(state) !== stage;
        function availableSpot(state: BotWorldState) {
            return state.nearbyNpcs
                .filter(npc => npc.id === stage.spot && !exhausted.has(npc.index) && npc.reachable !== false && npc.optionsWithIndex.some(option => stage.option.test(option.text)))
                .sort((a, b) => a.distance - b.distance)[0];
        }
        async function searchSpots() {
            const { player } = current();
            const distance = (from: typeof player, point: Tile) =>
                Math.max(Math.abs(from.worldX - point.x), Math.abs(from.worldZ - point.z));
            const points = [...site.search].sort((a, b) => distance(player, a) - distance(player, b));
            for (const point of points) {
                const state = current();
                if (availableSpot(state) || batchComplete(state)) return;
                if (distance(state.player, point) <= 1) continue;
                // A ground click also clears an incidental level-up dialog.
                const move = await sdk.sendWalk(point.x, point.z);
                if (move.success) {
                    await observe(state => !!availableSpot(state) || batchComplete(state)
                        || (!!state.player && distance(state.player, point) <= 1), 12_000);
                }
            }
        }

        if (fastFishing && stage.fish.id === rawFish.shark.id) {
            const done = await harpoonSharksFast({ sdk, current, observe }, availableSpot, batchComplete);
            // A spot can vanish for one load. Retry on the next trip with
            // intact tools, then stop on consecutive failures or lost tackle.
            missedLoads = done ? 0 : missedLoads + 1;
            if (!quantity(current(), log) || !quantity(current(), knife) || missedLoads >= 2) {
                fastFishing = false;
                retained.delete(knife);
                retained.delete(log);
            }
            if (done) return;
            reportTaskActivity('Returning to ordinary shark fishing');
        }
        cast: while (!batchComplete(current())) {
            const spot = availableSpot(current());
            const option = spot?.optionsWithIndex.find(entry => stage.option.test(entry.text));
            if (!spot || !option) {
                if (searchStarted === undefined) {
                    searchStarted = Date.now();
                    const state = current();
                    auditEvent('setback', 'fishing-spot-unavailable', {
                        fish: stage.label, area, x: state.player.worldX, z: state.player.worldZ,
                        spots: state.nearbyNpcs.filter(npc => npc.id === stage.spot)
                            .map(npc => ({ x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, reachable: npc.reachable })),
                    });
                }
                reportTaskActivity(`Searching for a spot to catch ${stage.label} at ${site.name}`);
                await searchSpots();
                const state = current();
                if (availableSpot(state) || batchComplete(state)) continue;
                // Finish a partial load while waiting for the next spot.
                if (state.inventory.some(item => rawFishIds.has(item.id) && !retained.has(item.id))) return;
                if (Date.now() - searchStarted >= shorelineSearchTimeout) {
                    throw new Error(`No reachable fishing spot for ${stage.label} at ${site.name}.`);
                }
                const retryTicks = 8;
                reportTaskActivity(`Waiting to recheck ${stage.label} spots at ${site.name}`,
                    {decision:`No available spot at ${site.name} · next check in ${retryTicks} ticks`});
                await checkpoint?.();
                await sdk.waitForTicks(retryTicks);
                continue;
            }
            if (searchStarted !== undefined) {
                auditEvent('milestone', 'fishing-spot-reacquired', {
                    fish: stage.label, area, elapsedMs: Date.now() - searchStarted, x: spot.tileX ?? spot.x, z: spot.tileZ ?? spot.z,
                });
                searchStarted = undefined;
            }
            const before = current();
            let caught = catchCount(before);
            const initialCatch = caught;
            const initialXp = skill(before, 'Fishing')?.experience ?? 0;
            const started = performance.now();
            const castNumber = ++casts;
            const recordCast = (outcome: string, state: BotWorldState, kind = 'result', extra: object = {}) => {
                auditEvent(kind, 'fishing-' + outcome, {
                    outcome, area, fish: stage.label, cast: castNumber, elapsedMs: Math.round(performance.now() - started),
                    consecutiveDryCasts, catches: catchCount(state) - initialCatch,
                    xpGained: (skill(state, 'Fishing')?.experience ?? 0) - initialXp,
                    spot: { id: spot.id, index: spot.index, x: spot.tileX ?? spot.x, z: spot.tileZ ?? spot.z },
                    option: option.text, before: auditFrame(before), after: auditFrame(state), ...extra,
                });
            };
            const chosen = `${option.text} at ${spot.tileX ?? spot.x}, ${spot.tileZ ?? spot.z}`;
            const describeFishing = () => reportTaskActivity(activityLabel, {
                decision: `${chosen} · cast ${castNumber} · ${caught - initialCatch} caught this cast`,
                quantity: Number.isFinite(remaining) && stage.fish.id === rawFish.shark.id
                    ? `The last bank check left ${remaining.toLocaleString('en-US')} sharks to collect.` : undefined,
            });
            if (before.dialog.isOpen || recasting) reportTaskActivity(`Recasting for ${stage.label} at ${site.name}`,
                {decision:`${chosen} · cast ${castNumber} · ${before.dialog.isOpen ? 'dialogue open' : 'previous cast inactive'}`});
            else describeFishing();
            const stillHere = (state: BotWorldState) =>
                state.nearbyNpcs.some(npc => npc.index === spot.index && npc.id === spot.id
                    && (npc.tileX ?? npc.x) === (spot.tileX ?? spot.x) && (npc.tileZ ?? npc.z) === (spot.tileZ ?? spot.z));
            // Clicking a fishing spot clears a level-up dialog and starts a
            // new cast. The high-level interaction would click Continue first.
            const action = await sdk.sendInteractNpc(spot.index, option.opIndex);
            let closingPreviousDialog = before.dialog.isOpen;
            let xp = initialXp;
            if (!action.success) recordCast('cast-dispatch-failed', current(), 'setback', { reason: action.reason, message: action.message });
            while (action.success) {
                const timeoutMs = closingPreviousDialog ? 5_000 : 35_000;
                const state = await observe(state => batchComplete(state) || !stillHere(state)
                    || catchCount(state) > caught || (skill(state, 'Fishing')?.experience ?? 0) > xp
                    || (closingPreviousDialog ? state.tick > before.tick && !state.dialog.isOpen : state.dialog.isOpen),
                timeoutMs, true);
                if (!state) {
                    const latest = current();
                    if (closingPreviousDialog) recordCast('cast-dialog-unconfirmed', latest, 'setback', { timeoutMs });
                    else if (catchCount(latest) > initialCatch || (skill(latest, 'Fishing')?.experience ?? 0) > initialXp) {
                        consecutiveDryCasts = 0;
                        recordCast('cast-inactive-after-progress', latest, 'result', { timeoutMs });
                    } else {
                        consecutiveDryCasts++;
                        recordCast('dry-cast', latest, 'setback', { timeoutMs });
                    }
                    break;
                }
                current();
                const gained = skill(state, 'Fishing')?.experience ?? 0;
                const count = catchCount(state);
                const progressed = count > caught || gained > xp;
                if (progressed) {
                    noProgressCasts = 0;
                    consecutiveDryCasts = 0;
                    recasting = false;
                    xp = gained;
                    caught = count;
                    describeFishing();
                    const level = skill(state,'Fishing')?.baseLevel;
                    if (level !== lastReportedFishingLevel) {
                        lastReportedFishingLevel = level;
                        publishOrder('fish',stage);
                    }
                }
                if (batchComplete(state)) {
                    recordCast('cast-batch-complete', state);
                    return;
                }
                if (closingPreviousDialog && state.tick > before.tick && !state.dialog.isOpen) {
                    closingPreviousDialog = false;
                    auditEvent('milestone', 'fishing-recast-closed-dialog', { spot: spot.id, npcIndex: spot.index });
                    if (!progressed) describeFishing();
                }
                if (!stillHere(state) || (!closingPreviousDialog && state.dialog.isOpen)) {
                    recordCast(stillHere(state) ? 'cast-dialog-opened' : 'cast-spot-moved', state);
                    break;
                }
            }
            if (batchComplete(current())) return;
            if (catchCount(current()) > initialCatch) noProgressCasts = 0;
            else if (++noProgressCasts >= 8) {
                exhausted.add(spot.index);
                noProgressCasts = 0;
                auditEvent('setback', 'fishing-spot-exhausted', { area, fish: stage.label, index: spot.index });
                if (!availableSpot(current())) throw new Error(`No productive fishing spot for ${stage.label} at ${site.name}.`);
            }
            await checkpoint?.();
            recasting = true;
            reportTaskActivity(`Waiting to recast for ${stage.label} at ${site.name}`);
            await sdk.waitForTicks(2);
        }
    }

    if (current().player.level === 0 && inGnomeStronghold(ctx)) {
        auditEvent('phase', 'fishing-leave-gnome-stronghold');
        reportTaskActivity('Leaving the Gnome Stronghold through its gate');
        await leaveGnomeStronghold(ctx);
    }
    const { player } = current();
    const nearbyBank = bankTarget !== undefined && insideGuild(current()) ? locations.guild.bank : banks.reduce((nearest, candidate) =>
        Math.max(Math.abs(candidate.x - player.worldX), Math.abs(candidate.z - player.worldZ)) <
        Math.max(Math.abs(nearest.x - player.worldX), Math.abs(nearest.z - player.worldZ)) ? candidate : nearest);
    if (bankTarget !== undefined) {
        await openBank(nearbyBank, true);
        if (await finishAtBank()) return;
        if (quantity(current(), product)) {
            reportTaskActivity(cook ? 'Banking cooked sharks' : 'Banking raw sharks');
            await deposit(product);
            if (await finishAtBank()) return;
        }
    }
    if (area === 'guild') {
        selectFishingStage(current(), cook, area);
        auditEvent('phase', 'fishing-travel-to-guild');
        await enterGuild();
        if (current().bank.isOpen) await requireAction('Close the bank', bot.closeBank());
        if (current().shop.isOpen) await requireAction('Close the shop', bot.closeShop());
    }
    // A restarted cook task can still be carrying the batch it was working on.
    if (cook && (area === 'guild' || Math.max(Math.abs(player.worldX - catherbyRange.x), Math.abs(player.worldZ - catherbyRange.z)) <= 3
        || (bankTarget !== undefined && quantity(current(), rawFish.shark.id) > 0))) {
        if (current().bank.isOpen) await requireAction('Close the bank', bot.closeBank());
        await cookBackpack();
    }
    const nearestBank = area === 'guild' ? site.bank : nearbyBank;
    auditEvent('phase', 'fishing-bank-starting-items', { area });
    await openBank(nearestBank, true);
    await bankBackpack(nearestBank, 'Banking starting items');
    if (await finishAtBank()) return;
    const worn = options.preservePack ? [] : current().equipment.filter(i => !keepGloves(i.id));
    if (worn.length) {
        reportTaskActivity('Removing worn gear to bank before fishing');
        await requireAction('Close the bank', bot.closeBank());
        for (const item of worn) await requireAction(`Remove ${item.name}`, bot.unequipItem(item));
        await openBank(nearestBank);
        await bankBackpack(nearestBank, 'Banking worn gear');
    }
    if (!options.preservePack && (current().inventory.length || current().equipment.some(i => !keepGloves(i.id)))) throw new Error('Starting items were not fully banked.');
    if (timed && cook) await wearCookingGauntlets(ctx, () => openBank(nearestBank));
    await requireAction('Close the bank', bot.closeBank());
    auditEvent('milestone', 'fishing-starting-items-banked', { area });
    if (area === 'catherby') {
        auditEvent('phase', 'fishing-travel-to-catherby');
        await walk(catherbyBank, 3, 'Reach Catherby', true);
    }

    let previousStage: Stage | undefined;
    for (;;) {
        const stage = chooseStage(current());
        selectedStage = stage;
        if (stage !== previousStage) {
            auditEvent('phase', stage.fish === rawFish.shark ? 'fishing-sharks' : 'fishing-training',
                { fish: stage.label, cook, area });
            previousStage = stage;
        }
        await openBank(site.bank);
        await bankBackpack(site.bank, 'Banking the fishing catch', stage.tool.id);
        if (await finishAtBank()) return;
        if (cook) {
            const cooking = skill(current(), 'Cooking')?.level ?? 0;
            const raw = bankedCookingRecipe(current().bank.items,cooking,targetRaw,goal?.skill === 'Cooking',retained);
            if (raw) {
                const row = current().bank.items.find(item => item.id === raw.raw)!;
                const load = Math.min(row.count, spare(), raw.raw === targetRaw ? remaining : Infinity);
                if (load < 1) throw new Error('No free slot for banked cooking inputs.');
                const before = quantity(current(), raw.raw);
                await requireAction('Withdraw banked raw fish', bot.withdrawItem(row, load, { asNote: false }));
                if (quantity(current(), raw.raw) !== before + load) throw new Error('Unverified raw-fish withdrawal.');
                await requireAction('Close the bank', bot.closeBank());
                await cookBackpack();
                continue;
            }
        }
        if (spare() <= Number(!quantity(current(), stage.tool.id))) throw new Error('No free slot for fishing catch.');
        if (timed && !checkedTackle && stage.fish.id === rawFish.shark.id) {
            checkedTackle = true;
            fastFishing = await prepareSharkTackle(ctx, goal ? 0 : remaining, () => openBank(site.bank, true));
            if (fastFishing) {
                retained.add(knife);
                retained.add(log);
            }
            auditEvent('decision', 'shark-tackle-ready', { fastFishing, gauntlets: current().equipment.some(i => i.id === gauntlets) });
        }
        publishOrder('tackle', stage);
        await prepareTool(stage.tool);
        // The bank closed and the next cast has not been sent.
        await checkpoint?.();
        publishOrder('fish',stage);
        await fishBackpack(stage);
        if (cook) await cookBackpack();
    }
}

export function runFishing(connection?: ScriptContext, args: string[] = []) {
    const env = fishingEnv();
    const skill = env.RS_ACTIVITY_SKILL;
    const level = Number(env.RS_ACTIVITY_TRAINING_LEVEL);
    const goal = (skill === 'Fishing' || skill === 'Cooking') && level > 0 ? { skill, level } as const : undefined;
    reportTaskActivity('Connecting to the game to start fishing');
    return runScript(withTaskUpdateCheckpoints((context, checkpoint) => fishSharks(context,
        cookingActivity() || args.includes('--cook'), checkpoint,
        guildActivity() || args.includes('--guild') ? 'guild' : 'catherby', undefined, goal)), { connection, printState: !connection });
}

export { runFishing as runFleetTask };

if (import.meta.main) await runFishing(undefined, process.argv);
