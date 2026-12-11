import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { throwIfExecutionAborted, withExecutionDeadline } from '../../sdk/execution-context';
import { runScript, type ScriptContext } from '../../sdk/runner';
import type { BotWorldState, GroundItem, NearbyLoc, NearbyNpc } from '../../sdk/types';
import { bankLocations } from '../bank-locations';
import { pickUpCombatProjectile, scanCombatProjectiles } from '../combat-projectiles';
import { reportTaskActivity } from '../dashboard-task-activity';
import { meleeEquipmentUpgrades, rangedEquipment, rangedTrainingStyle, stackableLoot } from '../melee-equipment';
import { meleeFood } from '../melee-food';
import { meleeGoalMet, meleeSkills, meleeStylePreference, meleeTrainingStyle, parseMeleeGoal, type MeleeGoal } from '../melee-training';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const trainingBank = { ...bankLocations.west, level: 0 };
const catherbyArcheryShop = { x: 2822, z: 3442, level: 0 };
const bronzeArrow = { id: 882, name: 'Bronze arrow', count: 1 };
const coinsId = 995;
const maxTrainingArrowPurchase = 100;
const trainingArrowBudget = 1000;
const edgevilleTrapdoor = { x: 3097, z: 3468, level: 0 };
// The wall on the south edge makes the tile immediately south of the trapdoor unusable.
const edgevilleApproach = { x: 3096, z: 3468, level: 0 };
const closedTrapdoor = 1568;
const openTrapdoor = 1570;
const edgevilleLadder = { x: 3096, z: 9867 };
const shedDoor = { x: 3115, z: 3450 };
const shedLadder = { x: 3116, z: 3452 };
const dungeonLadder = { x: 3116, z: 9852 };
const brassKey = { id: 983, x: 3131, z: 9862 };
const brassKeyWaitMs = 5 * 60_000;
const bigBones = 532;
const giant = 117;
const huntingSpots = [[3117, 9843], [3106, 9827], [3122, 9844]] as const;
const ingredients = /^(?:unidentified herb|(?:grimy )?(?:guam(?: leaf)?|marrentill|tarromin|harralander|ranarr(?: weed)?|irit(?: leaf)?|avantoe|kwuarm|cadantine|lantadyme|dwarf weed|torstol)|limpwurt root|red spiders' eggs|white berries|snape grass|unicorn horn(?: dust)?|blue dragon scale(?: dust)?|chocolate dust|wine of zamorak|eye of newt|potato cactus|jangerberries|crushed nest|vial of water)$/i;
const gems = /^(?:uncut )?(?:opal|jade|red topaz|sapphire|emerald|ruby|diamond|dragonstone|onyx)$/i;
const natureTalisman = 1462;
const defaultGoal: MeleeGoal = { type: 'melee-levels', levels: { Attack: 99, Strength: 99, Defence: 99 }, style: 'Balanced' };

type Player = NonNullable<BotWorldState['player']>;
const near = (tile: { x: number; z: number }, x: number, z: number, tolerance: number) =>
    Math.max(Math.abs(tile.x - x), Math.abs(tile.z - z)) <= tolerance;
const underground = (p: Player) => p.level === 0 && p.worldX >= 3072 && p.worldX <= 3155 && p.worldZ >= 9800 && p.worldZ <= 9919;
const inShed = (p: Player) => p.level === 0 && p.worldX >= 3115 && p.worldX <= 3117 && p.worldZ >= 3450 && p.worldZ <= 3453;
const samePile = (a: GroundItem, b: Pick<GroundItem, 'id' | 'x' | 'z'>) => a.id === b.id && a.x === b.x && a.z === b.z;

export async function trainHillGiants(context: ScriptContext, checkpoint?: TaskCheckpoint,
    goal = process.env.RS_ACTIVITY_MELEE_GOAL ? parseMeleeGoal(JSON.parse(process.env.RS_ACTIVITY_MELEE_GOAL)) : undefined,
    rangedTraining = !goal && (process.env.RS_ACTIVITY_SKILL === 'Ranged' ||
        (!process.env.RS_ACTIVITY_SKILL && process.env.RS_ACTIVITY_RANGED_TRAINING === '1'))) {
    const { sdk, bot } = context;
    await sdk.waitForReady();
    const equipment = meleeEquipmentUpgrades(context, rangedTraining);
    const preference = meleeStylePreference(process.env.RS_ACTIVITY_MELEE_STYLE);
    const ranged = rangedTraining ? rangedEquipment(context, process.env.RS_ACTIVITY_BLOCKED_RANGED_AMMO
        ? JSON.parse(process.env.RS_ACTIVITY_BLOCKED_RANGED_AMMO) : undefined,
        process.env.RS_ACTIVITY_ALLOWED_RANGED_AMMO ? JSON.parse(process.env.RS_ACTIVITY_ALLOWED_RANGED_AMMO) : undefined) : undefined;
    const food = meleeFood(context);
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const player = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || sdk.getStateAge() > 10_000) throw new Error('Waiting for fresh game state');
        if (state.player.isDead) throw new Error('Died while training on Hill Giants');
        return state.player;
    };
    const lifeId = player().lifeId;
    const currentPlayer = () => {
        const p = player();
        if (p.lifeId !== lifeId) throw new Error('Respawned while training on Hill Giants');
        return p;
    };
    let activePhase = '';
    function phase(name: string, label: string) {
        reportTaskActivity(label);
        if (activePhase === name) return;
        activePhase = name;
        auditEvent('phase', name, { state: auditFrame(sdk.getState()) });
    }
    function requireSuccess(result: { success: boolean; message: string }) {
        if (!result.success) throw new Error(result.message);
    }
    const reportEquipment: Parameters<typeof equipment.equipAvailable>[0] = result => {
        phase('hill-giant-equipment', ranged ? 'Equipping better Ranged gear' : 'Equipping better melee gear');
        auditEvent(result.equipped ? 'milestone' : 'setback', 'hill-giant-equipment-upgrade', result);
    };
    async function equipBest() {
        if (currentPlayer().combat.inCombat) return;
        await ranged?.equip(reportEquipment);
        await equipment.equipAvailable(reportEquipment);
    }
    async function travel(tile: { x: number; z: number; level: number }, tolerance: number) {
        requireSuccess(await bot.travelTo(tile, { tolerance }));
    }
    async function walk(x: number, z: number, tolerance: number) {
        requireSuccess(await bot.walkTo(x, z, tolerance));
    }
    async function observedLoc(tile: { x: number; z: number }, ids: number[]) {
        const matches = (loc: { x: number; z: number; level: number; id: number }) =>
            loc.x === tile.x && loc.z === tile.z && loc.level === 0 && ids.includes(loc.id);
        return sdk.getState()?.nearbyLocs.find(matches) ?? (await sdk.scanNearbyLocs(10)).find(matches);
    }
    async function transition(tile: { x: number; z: number }, id: number, down: boolean) {
        const loc = await observedLoc(tile, [id]);
        if (!loc) throw new Error(`Dungeon ladder or trapdoor ${id} was not observed at (${tile.x}, ${tile.z})`);
        const result = await bot.interactLoc(loc, 1);
        if (!result.success && underground(currentPlayer()) !== down) throw new Error(result.message);
        const state = await sdk.waitForCondition(next => !!next.player && !next.player.isDead &&
            next.player.lifeId === lifeId && underground(next.player) === down, 8000);
        auditEvent('milestone', down ? 'hill-giant-entered' : 'hill-giant-exited', { loc: { ...tile, id }, after: auditFrame(state) });
    }
    async function crossShedDoor(inside: boolean) {
        if (inShed(currentPlayer()) === inside) return;
        const key = sdk.getInventory().find(item => item.id === brassKey.id);
        if (!key) throw new Error('The Brass key is required to cross the shed door');
        await bot.dismissBlockingUI();
        // The door script moves the player relative to the side they interact from.
        await walk(shedDoor.x, inside ? shedDoor.z - 1 : shedDoor.z, 0);
        const loc = await sdk.waitForCondition(state =>
            state.nearbyLocs.some(loc => loc.id === 1804 && loc.x === shedDoor.x && loc.z === shedDoor.z), 5000);
        const result = await sdk.sendUseItemOnLoc(key.slot, shedDoor.x, shedDoor.z, 1804);
        requireSuccess(result);
        const arrived = await sdk.waitForCondition(state => !!state.player && !state.player.isDead &&
            state.player.lifeId === lifeId && inShed(state.player) === inside, 8000);
        auditEvent('milestone', 'hill-giant-shed-door-crossed', { inside, before: auditFrame(loc), after: auditFrame(arrived) });
    }
    async function leaveDungeon() {
        const withKey = count(brassKey.id) > 0;
        if (!withKey && inShed(currentPlayer())) {
            phase('hill-giant-exit', 'Returning underground to exit through the Edgeville ruins');
            await transition(shedLadder, 1754, true);
        }
        if (underground(currentPlayer())) {
            const ladder = withKey ? dungeonLadder : edgevilleLadder;
            phase('hill-giant-exit', withKey ? 'Leaving through the west Varrock shed' : 'Leaving through the Edgeville ruins');
            await walk(ladder.x, ladder.z, 1);
            await transition(ladder, 1755, false);
        }
        if (inShed(currentPlayer())) await crossShedDoor(false);
    }
    async function depositBackpack() {
        for (const id of new Set(sdk.getInventory().map(item => item.id))) {
            const amount = id === brassKey.id ? count(id) - 1 : -1;
            if (amount === 0) continue;
            requireSuccess(await bot.depositItem(sdk.getInventory().find(item => item.id === id)!, amount));
        }
    }
    async function equipBankedGear() {
        const attempted = new Set<number>();
        for (;;) {
            const candidates = equipment.bestBanked(sdk.getBankItems().filter(item => !attempted.has(item.id)));
            if (!candidates.length) return;
            phase('hill-giant-bank', `Withdrawing better gear at ${trainingBank.name}`);
            let withdrewGear = false;
            for (const item of candidates) {
                attempted.add(item.id);
                const before = count(item.id);
                const result = await bot.withdrawItem(item, 1, { asNote: false });
                withdrewGear ||= count(item.id) > before;
                if (!result.success) auditEvent('setback', 'hill-giant-gear-withdrawal', { item: item.name, message: result.message });
            }
            if (!withdrewGear) continue;
            requireSuccess(await bot.closeBank());
            await equipBest();
            phase('hill-giant-bank', `Banking replaced gear at ${trainingBank.name}`);
            requireSuccess(await bot.openBank());
            await depositBackpack();
        }
    }
    async function withdrawRangedKit() {
        if (!ranged) return false;
        const stock = sdk.getBankItems();
        const kit = ranged.loadout(stock);
        if (!kit) {
            if (!ranged.loadout([bronzeArrow])) {
                throw new Error('Hill Giant Ranged training needs a weapon and usable ammo. Check the bank and ammo settings.');
            }
            const coins = stock.find(item => item.id === coinsId);
            const amount = Math.min(coins?.count ?? 0, trainingArrowBudget - count(coinsId));
            if (coins && amount > 0) requireSuccess(await bot.withdrawItem(coins, amount, { asNote: false }));
            if (!count(coinsId)) throw new Error('No banked coins to restock Bronze arrows for Hill Giants.');
            return true;
        }
        const weapon = stock.find(item => item.id === kit.weapon.id);
        if (!kit.thrown && weapon && !sdk.getEquipment().some(item => item.slot === 3 && item.id === weapon.id)) {
            requireSuccess(await bot.withdrawItem(weapon, 1, { asNote: false }));
        }
        const ammo = sdk.getBankItems().find(item => item.id === kit.ammo.id);
        if (ammo) requireSuccess(await bot.withdrawItem(ammo, -1, { asNote: false }));
        return false;
    }

    async function buyTrainingArrows() {
        phase('hill-giant-ammo', 'Restocking Bronze arrows at Hickton’s Archery Emporium');
        await travel(catherbyArcheryShop, 3);
        requireSuccess(await bot.openShop(/^hickton$/i));
        try {
            const stock = sdk.getState()?.shop.shopItems.find(item => item.id === bronzeArrow.id);
            if (!stock?.count) throw new Error('Hickton has no Bronze arrows in stock.');
            const funds = Math.min(count(coinsId), trainingArrowBudget);
            const quantity = Math.min(maxTrainingArrowPurchase, stock.count, Math.floor(funds / Math.max(1, stock.buyPrice)));
            if (quantity < 1) throw new Error('Not enough coins to buy Bronze arrows from Hickton.');
            const before = count(bronzeArrow.id);
            const result = await bot.buyFromShop(stock, quantity);
            const bought = count(bronzeArrow.id) - before;
            if (bought <= 0) throw new Error(result.message);
            auditEvent('milestone', 'hill-giant-ammo-purchased', { item: bronzeArrow.name, quantity: bought });
        } finally {
            requireSuccess(await bot.closeShop());
        }
    }

    async function bank() {
        await leaveDungeon();
        phase('hill-giant-bank', `Banking loot and restocking at ${trainingBank.name}`);
        await travel(trainingBank, 2);
        await equipBest();
        phase('hill-giant-bank', `Depositing loot and withdrawing food at ${trainingBank.name}`);
        const opened = await bot.openBank();
        requireSuccess(opened);
        let needsArrows = false;
        try {
            await depositBackpack();
            await equipBankedGear();
            needsArrows = await withdrawRangedKit();
            if (!count(brassKey.id)) {
                const key = sdk.findBankItem(/^brass key$/i);
                if (key) requireSuccess(await bot.withdrawItem(key, 1));
            }
            await food.withdraw();
        } finally {
            requireSuccess(await bot.closeBank());
        }
        if (ranged) {
            if (needsArrows) await buyTrainingArrows();
            await equipBest();
            if (!ranged.projectile()) throw new Error('Could not equip a working Ranged loadout after restocking.');
        }
        auditEvent('milestone', 'hill-giant-supplies', {
            bank: trainingBank.name, food: food.carried().map(item => item.name), hasBrassKey: !!count(brassKey.id), usedSlots: sdk.getInventory().length,
        });
        if (!food.carried().length) throw new Error(`${trainingBank.name} has no usable food for Hill Giants`);
    }
    async function enterEdgevilleDungeon() {
        const atApproach = (p: Player) => p.level === edgevilleApproach.level &&
            p.worldX === edgevilleApproach.x && p.worldZ === edgevilleApproach.z;
        const landed = (state: BotWorldState) => !!state.player && underground(state.player);
        const trapdoorIn = (state: BotWorldState | null | undefined) => state?.nearbyLocs.find(loc =>
            loc.level === edgevilleTrapdoor.level && loc.x === edgevilleTrapdoor.x && loc.z === edgevilleTrapdoor.z &&
            (loc.id === closedTrapdoor || loc.id === openTrapdoor));
        async function observe(predicate: (state: BotWorldState) => boolean, timeout: number) {
            const state = await sdk.waitForCondition(next => !next.inGame || !next.player || next.player.isDead ||
                next.player.lifeId !== lifeId || predicate(next), timeout, { expectedTimeout: true }).catch(error => {
                throwIfExecutionAborted();
                if (error instanceof Error && error.message === 'waitForCondition timed out') return null;
                throw error;
            });
            currentPlayer();
            return state;
        }
        async function settleAtApproach() {
            const walked = await bot.travelTo(edgevilleApproach, { tolerance: 0 });
            if (!walked.success) return walked.message;
            const p = currentPlayer();
            if (!atApproach(p)) return 'Travel ended away from the west approach tile';
            // Arrival can be reported while the last walk command is still in flight.
            const tick = sdk.getState()!.tick;
            const settled = await observe(next => !atApproach(next.player!) || next.tick >= tick + 2, 5000);
            if (!settled) return 'Could not verify the west approach tile over two game ticks';
            if (!atApproach(currentPlayer())) return 'Moved off the west approach tile while settling';
        }
        async function operate(loc: NearbyLoc, option: RegExp, confirmed: (state: BotWorldState) => boolean,
            timeout: number, missingEffect: string): Promise<BotWorldState | string> {
            const op = loc.optionsWithIndex.find(candidate => option.test(candidate.text));
            if (!op) return `Trapdoor ${loc.id} did not offer ${option.source}`;
            if (!atApproach(currentPlayer())) return 'Moved off the west approach tile before interacting';
            const before = sdk.getState()!;
            const cursor = before.gameMessages.reduce((last, msg) => Math.max(last, msg.observationId ?? msg.tick), -1);
            const reachError = (state: BotWorldState) => state.gameMessages.find(msg => msg.type === 0 && !msg.sender &&
                (msg.observationId ?? msg.tick) > cursor && /can't reach|cannot reach/i.test(msg.text));
            const sent = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, op.opIndex);
            if (!sent.success) return sent.message;
            const state = await observe(next => confirmed(next) || !!reachError(next), timeout);
            if (state && confirmed(state)) return state;
            return (state && reachError(state)?.text) || missingEffect;
        }
        async function attempt(): Promise<BotWorldState | string> {
            await bot.dismissBlockingUI();
            if (underground(currentPlayer())) return sdk.getState()!;
            const approachError = await settleAtApproach();
            if (approachError) return approachError;
            let trapdoor = trapdoorIn(sdk.getState()) ?? await observedLoc(edgevilleTrapdoor, [closedTrapdoor, openTrapdoor]);
            if (trapdoor?.id === closedTrapdoor) {
                const opened = await operate(trapdoor, /^open$/i, next => trapdoorIn(next)?.id === openTrapdoor,
                    5000, 'Open was dispatched but the open trapdoor was not observed');
                if (typeof opened === 'string') return opened;
                const climbApproachError = await settleAtApproach();
                if (climbApproachError) return climbApproachError;
                trapdoor = trapdoorIn(sdk.getState()) ?? await observedLoc(edgevilleTrapdoor, [openTrapdoor]);
            }
            if (trapdoor?.id !== openTrapdoor) return 'The open trapdoor was not observed';
            return operate(trapdoor, /^climb-down$/i, landed, 8000, 'Climb-down was dispatched but no underground landing was observed');
        }

        let failure = '';
        for (let attemptNumber = 1; attemptNumber <= 2; attemptNumber++) {
            const result = await attempt();
            const p = currentPlayer();
            if (underground(p)) {
                auditEvent('milestone', 'hill-giant-entered', {
                    loc: { ...edgevilleTrapdoor, id: openTrapdoor }, after: auditFrame(sdk.getState()),
                });
                return;
            }
            const state = sdk.getState();
            const trapdoor = trapdoorIn(state);
            const message = typeof result === 'string' ? result : 'The player returned to the surface after the landing check';
            failure = `${message} (last tile ${p.worldX}, ${p.worldZ}, floor ${p.level}; trapdoor ${trapdoor?.id ?? 'not observed'})`;
            auditEvent('setback', 'hill-giant-edgeville-approach-failed', {
                attempt: attemptNumber, message, locId: trapdoor?.id, after: auditFrame(state),
            });
        }
        throw new Error(`Could not enter Edgeville Dungeon after retrying the west approach: ${failure}`);
    }
    async function enterDungeon() {
        if (underground(currentPlayer())) return;
        if (count(brassKey.id)) {
            phase('hill-giant-shed-entry', 'Using the Brass key at the west Varrock shed');
            if (!inShed(currentPlayer())) await travel({ ...shedDoor, z: shedDoor.z - 1, level: 0 }, 0);
            await crossShedDoor(true);
            await transition(shedLadder, 1754, true);
            return;
        }
        phase('hill-giant-edgeville-entry', 'Entering the dungeon through the Edgeville ruins');
        await enterEdgevilleDungeon();
        await acquireKey();
    }
    async function acquireKey() {
        if (count(brassKey.id)) return;
        phase('hill-giant-key', 'Checking the Brass key spawn');
        const walked = await bot.walkTo(brassKey.x, brassKey.z, 1);
        currentPlayer();
        if (!walked.success) {
            auditEvent('result', 'hill-giant-key-unavailable', { reason: 'spawn-unreachable', message: walked.message });
            return;
        }

        reportTaskActivity('Waiting for the Brass key to spawn');
        const deadline = Date.now() + brassKeyWaitMs;
        const find = (items: GroundItem[]) => items.find(item => samePile(item, brassKey) && item.reachable !== false);
        for (;;) {
            await checkpoint?.();
            const remaining = deadline - Date.now();
            if (remaining <= 0) break;
            // Checkpoint-enabled runs can yield while waiting for the spawn.
            const state = await sdk.waitForCondition(next => !next.inGame || !next.player || next.player.isDead ||
                next.player.lifeId !== lifeId || !!find(next.groundItems), checkpoint ? Math.min(remaining, 5000) : remaining,
                { expectedTimeout: true }).catch(error => {
                if (error instanceof Error && error.message === 'waitForCondition timed out') return null;
                throw error;
            });
            currentPlayer();
            if (!state) {
                if (!checkpoint) break;
                continue;
            }

            const key = find(state.groundItems);
            const pickupBudget = deadline - Date.now();
            if (!key || pickupBudget <= 0) break;
            const result = await withExecutionDeadline(pickupBudget, () => bot.pickupItem(key),
                () => ({ success: false, message: 'Brass key search time elapsed' }));
            if (count(brassKey.id)) {
                auditEvent('milestone', 'hill-giant-key-acquired', brassKey);
                return;
            }
            auditEvent('setback', 'hill-giant-key-pickup-unconfirmed', { message: result.message });
            if (Date.now() < deadline) await sdk.waitForTicks(1);
        }
        auditEvent('result', 'hill-giant-key-unavailable', { reason: 'wait-expired', waitMs: brassKeyWaitMs });
    }
    async function buryBones() {
        for (const item of sdk.getInventory().filter(item => item.id === bigBones)) {
            phase('hill-giant-prayer', 'Burying big bones');
            await bot.dismissBlockingUI();
            const bone = sdk.getInventory().find(entry => entry.slot === item.slot && entry.id === bigBones);
            if (!bone) continue;
            const before = count(bigBones);
            requireSuccess(await sdk.sendUseItem(bone.slot, bone.optionsWithIndex.find(option => /^bury$/i.test(option.text))?.opIndex ?? 1));
            const after = await sdk.waitForCondition(state => countItems(state.inventory, bigBones) < before, 4000);
            auditEvent('milestone', 'hill-giant-bones-buried', { before, after: countItems(after.inventory, bigBones) });
        }
    }
    async function recoverHealth() {
        const p = currentPlayer();
        if (!food.needsHealing(p)) return true;
        const item = food.next();
        if (!item) return false;
        phase('hill-giant-recovery', 'Eating to recover Hitpoints');
        const result = await bot.eatFood(item);
        auditEvent(result.success ? 'milestone' : 'setback', 'hill-giant-food', { item: item.name, hpBefore: p.hp, ...result });
        requireSuccess(result);
        return true;
    }
    async function loot(locations: Iterable<{ x: number; z: number }>) {
        phase('hill-giant-loot', 'Collecting Hill Giant drops');
        const dropTiles = [...locations];
        const candidates = sdk.getGroundItems().filter(item => item.distance <= 7 && item.reachable !== false &&
            (item.distance <= 2 || dropTiles.some(tile => near(item, tile.x, tile.z, 3))) &&
            (item.id === bigBones || item.id === natureTalisman || ingredients.test(item.name) || gems.test(item.name)
                || stackableLoot(item) || equipment.upgrade(item) || ranged?.upgrade(item)))
            .sort((a, b) => Number(b.id === bigBones) - Number(a.id === bigBones) || a.distance - b.distance);
        for (const item of candidates) {
            if (currentPlayer().combat.inCombat) return false;
            if (!await recoverHealth()) break;
            const current = sdk.getGroundItems().find(pile => samePile(pile, item) && pile.reachable !== false);
            if (!current || (sdk.getInventory().length >= 28 && !(stackableLoot(item) && count(item.id)))) continue;
            const result = await withExecutionDeadline(5000, () => bot.pickupItem(current),
                () => ({ success: false, message: 'Pickup timed out' }));
            auditEvent(result.success ? 'milestone' : 'setback', 'hill-giant-loot-pickup', { ...item, ...result });
            if (result.success && item.id === bigBones) await buryBones();
        }
        await equipBest();
        return true;
    }

    type ProjectileDrop = { id: number; x: number; z: number };
    async function recoverProjectiles(drops: Iterable<ProjectileDrop>) {
        const firedAt = [...drops];
        const nearby = await scanCombatProjectiles(context, new Set(firedAt.map(drop => drop.id)), 12);
        const piles = nearby.filter(item => firedAt.some(drop => drop.id === item.id && near(item, drop.x, drop.z, 3)));
        for (const pile of piles) {
            if (!await recoverHealth()) return;
            if (sdk.getInventory().length >= 28 && !count(pile.id)) continue;
            const result = await withExecutionDeadline(5000, () => pickUpCombatProjectile(context, pile),
                () => ({ recovered: 0, action: { success: false, message: 'Pickup timed out' } }));
            auditEvent(result.recovered ? 'milestone' : 'setback', 'hill-giant-projectile-recovery', { item: pile, ...result });
        }
    }

    const finishGoal = goal ?? (ranged || process.env.RS_PLANNED === '1' ? undefined : defaultGoal);
    const metGoal = () => finishGoal && meleeGoalMet(finishGoal, sdk.getState()?.skills ?? []);
    if (metGoal()) return;
    await buryBones();
    if (!underground(currentPlayer()) || food.carried().length < food.target || sdk.getInventory().length >= 27 ||
        (ranged && !ranged.loadout())) await bank();
    await enterDungeon();
    let misses = 0;
    const unavailable = new Map<number, number>();
    const pendingLoot = new Map<string, { x: number; z: number }>();
    const pendingProjectiles = new Map<string, ProjectileDrop>();
    function recordProjectileTile(id: number | undefined, npc: NearbyNpc) {
        if (id === undefined) return;
        const x = npc.tileX ?? npc.x;
        const z = npc.tileZ ?? npc.z;
        pendingProjectiles.set(`${id},${x},${z}`, { id, x, z });
    }
    while (true) {
        await buryBones();
        if (pendingProjectiles.size) {
            await recoverProjectiles(pendingProjectiles.values());
            pendingProjectiles.clear();
        }
        if (pendingLoot.size) {
            const combat = currentPlayer().combat;
            if (!combat.inCombat) {
                if (await loot(pendingLoot.values())) pendingLoot.clear();
            } else if ((combat.targetType === 'none' || (combat.targetType === 'npc' &&
                !sdk.getState()?.nearbyNpcs.some(npc => npc.index === combat.targetIndex && npc.hp !== 0))) &&
                await recoverHealth()) {
                // The client can still flag recent damage as combat after the target dies.
                await sdk.waitForTicks(1);
                continue;
            }
        }
        if (metGoal()) return;
        const healthy = await recoverHealth();
        if (healthy && ranged && !ranged.projectile()) await ranged.equip(reportEquipment);
        if (!healthy || sdk.getInventory().length >= 27 || (ranged && !ranged.projectile())) {
            pendingLoot.clear();
            pendingProjectiles.clear();
            await bank();
            await recoverHealth();
            await enterDungeon();
        }
        if (!currentPlayer().combat.inCombat) {
            await equipBest();
            const state = sdk.getState()!;
            const focus = meleeSkills.find(skill => skill === process.env.RS_ACTIVITY_SKILL);
            const trainingGoal = goal ?? { ...defaultGoal, ...(focus && { levels: { [focus]: 99 } }), style: preference ?? defaultGoal.style };
            const style = ranged ? rangedTrainingStyle(state.combatStyle)
                : meleeTrainingStyle(trainingGoal, state.skills, state.combatStyle);
            if (!style || (ranged && !ranged.projectile())) throw new Error('No equipped Ranged weapon with compatible ammunition.');
            if (style.index !== state.combatStyle?.currentStyle) {
                phase('hill-giant-style', `Selecting the ${style.type.toLowerCase()} ${ranged ? 'Ranged' : 'melee'} style`);
                requireSuccess(await sdk.sendSetCombatStyle(style.index));
                await sdk.waitForCondition(next => next.combatStyle?.currentStyle === style.index, 6000);
            }
            await checkpoint?.();
        }

        const game = sdk.getState()!;
        const combat = currentPlayer().combat;
        const giants = game.nearbyNpcs.filter(npc => npc.id === giant && npc.hp !== 0);
        const target = combat.inCombat ? giants.find(npc => npc.index === combat.targetIndex && combat.targetType === 'npc')
            : giants.filter(npc => !npc.inCombat && npc.reachable !== false && (unavailable.get(npc.index) ?? 0) <= game.tick)
                .sort((a, b) => a.distance - b.distance)[0];
        if (!target) {
            phase('hill-giant-search', 'Looking for Hill Giants in Edgeville Dungeon');
            if (combat.inCombat) {
                await sdk.waitForTicks(1);
                continue;
            }
            const [x, z] = huntingSpots[misses % huntingSpots.length]!;
            const result = await bot.walkTo(x, z, 2);
            await sdk.waitForTicks(2);
            auditEvent('setback', 'hill-giant-target-unavailable', { x, z, message: result.message, misses: ++misses });
            if (misses >= 18) throw new Error('No reachable Hill Giant after searching the dungeon');
            continue;
        }

        phase('hill-giant-fight', 'Fighting a Hill Giant');
        const projectile = ranged?.projectile();
        if (!combat.inCombat) {
            const engaged = await auditOperation('hill-giant-attack', 'Engage the selected Hill Giant',
                { id: target.id, index: target.index, x: target.x, z: target.z }, () => sdk.getState(),
                () => bot.attack(target), result => ({ outcome: result.success ? 'engaged' : 'failed', ...result }));
            if (!engaged.success) {
                unavailable.set(target.index, (sdk.getState()?.tick ?? 0) + 8);
                await sdk.waitForTicks(1);
                if (++misses >= 18) throw new Error(`Could not engage a Hill Giant: ${engaged.message}`);
                continue;
            }
        }
        misses = 0;
        recordProjectileTile(projectile?.id, target);
        const started = performance.now();
        let lastTarget = target;
        while (currentPlayer().combat.inCombat) {
            if (!await recoverHealth()) break;
            if (ranged && !ranged.projectile()) break;
            const found = sdk.getState()?.nearbyNpcs.find(npc => npc.id === giant && npc.index === target.index);
            if (!found || found.hp === 0) break;
            lastTarget = found;
            recordProjectileTile(projectile?.id, found);
            if (performance.now() - started > 60_000) throw new Error('Hill Giant fight did not finish within one minute');
            await sdk.waitForTicks(1);
        }
        const after = await sdk.waitForTicks(projectile ? 3 : 1);
        const killed = after.combatEvents.some(event => event.type === 'kill' && event.targetType === 'npc' &&
            event.targetIndex === target.index && (event.observationId ?? event.tick) > (game.revision ?? game.tick)) ||
            !after.nearbyNpcs.some(npc => npc.id === giant && npc.index === target.index && npc.hp !== 0);
        auditEvent(killed ? 'milestone' : 'result', killed ? 'hill-giant-killed' : 'hill-giant-fight-ended', {
            index: target.index, elapsedMs: Math.round(performance.now() - started), after: auditFrame(after),
        });
        const x = lastTarget.tileX ?? lastTarget.x;
        const z = lastTarget.tileZ ?? lastTarget.z;
        recordProjectileTile(projectile?.id, lastTarget);
        if (killed) {
            pendingLoot.set(`${x},${z}`, { x, z });
            if (currentPlayer().combat.inCombat) {
                auditEvent('result', 'hill-giant-loot-deferred', {
                    index: target.index, reason: 'combat-active', x, z, state: auditFrame(sdk.getState()),
                });
            }
        }
    }
}

if (import.meta.main) {
    reportTaskActivity('Connecting to train on Hill Giants');
    const result = await runScript(withTaskUpdateCheckpoints(trainHillGiants), { printState: false });
    if (!result.success) process.exitCode = 1;
}
