import { expect, test } from 'bun:test';
import type { ScriptContext } from '../sdk/runner';
import type { BankItem, BotWorldState, CombatStyleState, GroundItem, InventoryItem, NearbyLoc, NearbyNpc, SkillState } from '../sdk/types';
import { nextWork, parseSteps } from './dashboard-plan';
import { planCatalog } from './dashboard-task-catalog';
import { taskEnvironment } from './dashboard-worker-policy';
import { meleeEquipmentUpgrades, meleeWeaponScore, rangedEquipment, rangedLoadouts, rangedTrainingStyle, stackableLoot } from './melee-equipment';
import { planDruidSpawn, trackChaosDruidRespawns, type DruidRespawn } from './tasks/chaos-druid-respawns';
import { tileDistance, towerFloor, towerRoute } from './tasks/chaos-druid-tower';
import { killChaosDruids } from './tasks/kill-chaos-druids';
import { trainHillGiants } from './tasks/train-hill-giants';
import { meleeTargetSkills, meleeTrainingStyle, parseMeleeGoal } from './melee-training';
import { trainCows } from './tasks/train-cows';

const goal = parseMeleeGoal({ type: 'melee-levels', levels: { Attack: 50, Strength: 50, Defence: 50, Hitpoints: 60 } });
const step = parseSteps([{ task: 'train-cows', finish: goal }])[0]!;

test('Hill Giants uses its existing task for a Ranged goal or timed Ranged configuration', () => {
    const [target, timed] = parseSteps([
        { task: 'train-hill-giants', finish: { type: 'level', skill: 'Ranged', level: 40 } },
        { task: 'train-hill-giants', finish: { type: 'minutes', minutes: 15 }, options: { rangedTraining: true } },
    ]);
    expect(target?.finish).toEqual({ type: 'level', skill: 'Ranged', level: 40 });
    expect(taskEnvironment('Ranged').RS_ACTIVITY_SKILL).toBe('Ranged');
    expect(taskEnvironment(undefined, undefined, timed?.options).RS_ACTIVITY_RANGED_TRAINING).toBe('1');
});

test('the combat dashboard persists blocked ammo and supports an explicit empty list', () => {
    const task = 'train-hill-giants';
    const finish = { type: 'level', skill: 'Ranged', level: 40 };
    expect(planCatalog.find(activity => activity.id === task)?.options).toContainEqual(expect.objectContaining({
        id: 'blockedRangedAmmo', defaults: ['rune-arrow'],
    }));
    const [custom, unblocked] = parseSteps([
        { task, finish, options: { blockedRangedAmmo: ['rune-dart', 'rune-arrow'] } },
        { task, finish, options: { blockedRangedAmmo: [] } },
    ]);
    expect(taskEnvironment('Ranged', undefined, custom?.options).RS_ACTIVITY_BLOCKED_RANGED_AMMO)
        .toBe('["rune-arrow","rune-dart"]');
    expect(taskEnvironment('Ranged', undefined, unblocked?.options).RS_ACTIVITY_BLOCKED_RANGED_AMMO).toBe('[]');
    expect(() => parseSteps([{ task, finish, options: { blockedRangedAmmo: ['bone-spear'] } }]))
        .toThrow('Choose a valid option value');
});

test('the ranged loadout excludes regular and poisoned rune arrows by default and honors custom blocks', () => {
    const items = [
        { id: 857, name: 'Yew shortbow', count: 1 },
        { id: 882, name: 'Bronze arrow', count: 50 },
        { id: 892, name: 'Rune arrow', count: 50 },
        { id: 893, name: 'Rune arrow(p)', count: 50 },
        { id: 2540, name: 'Rune fire arrows', count: 10 },
        { id: 806, name: 'Bronze dart', count: 20 },
    ];
    expect(rangedLoadouts(items, 40).map(kit => kit.ammo.id).sort()).toEqual([806, 882]);
    expect(rangedLoadouts(items, 40, ['bronze-dart', 'rune-arrow']).map(kit => kit.ammo.id)).toEqual([882]);
    expect(rangedLoadouts(items, 40, []).map(kit => kit.ammo.id)).toEqual(expect.arrayContaining([892, 893, 2540]));
});

test('blocked worn ammo is ineligible and cannot displace compatible banked arrows', () => {
    const equipment = [
        { id: 857, name: 'Yew shortbow', count: 1, slot: 3 },
        { id: 892, name: 'Rune arrows', count: 50, slot: 13 },
    ];
    const inventory: InventoryItem[] = [];
    const context = {
        sdk: { getSkill: () => ({ baseLevel: 40 }), getInventory: () => inventory, getEquipment: () => equipment },
    } as unknown as ScriptContext;
    const equipmentSelection = rangedEquipment(context);
    expect(equipmentSelection.projectile()).toBeUndefined();
    expect(equipmentSelection.loadout([{ id: 882, name: 'Bronze arrow', count: 25 }])?.ammo.id).toBe(882);
    expect(equipmentSelection.upgrade({ id: 893, name: 'Rune arrow(p)', count: 12 })).toBe(false);
});

test('Ranged gear matches arrows to the bow and rejects unusable upgrades', () => {
    const shortbow = { id: 841, name: 'Shortbow', count: 1 };
    const yew = { id: 857, name: 'Yew shortbow', count: 1 };
    const bronze = { id: 882, name: 'Bronze arrow', count: 50 };
    const ice = { id: 78, name: 'Ice arrows', count: 50 };
    const darts = { id: 806, name: 'Bronze dart', count: 12 };
    const knives = { id: 864, name: 'Bronze knife', count: 30 };
    expect(rangedLoadouts([shortbow, ice], 40)).toEqual([]);
    expect(rangedLoadouts([yew, bronze], 39)).toEqual([]);
    expect(rangedLoadouts([shortbow, bronze, ice], 40)[0]?.ammo.id).toBe(bronze.id);
    expect(rangedLoadouts([yew, bronze, ice], 40)[0]?.ammo.id).toBe(ice.id);
    for (const item of [darts, knives]) {
        expect(rangedLoadouts([item, { ...item, count: 2 }], 1)[0]).toMatchObject({
            weapon: { id: item.id }, ammo: { id: item.id, count: item.count + 2 }, thrown: true,
        });
    }
});

test('Ranged training selects Rapid where it is available', () => {
    const styles: CombatStyleState['styles'] = [
        { index: 0, name: 'Accurate', type: 'Accurate', trainsSkills: ['Ranged'], damageType: 'Ranged' },
        { index: 1, name: 'Rapid', type: 'Rapid', trainsSkills: ['Ranged'], damageType: 'Ranged' },
    ];
    expect(rangedTrainingStyle({ ...combat(), styles })?.index).toBe(1);
    expect(rangedTrainingStyle(combat())).toBeUndefined();
});
function skills(attack: number, strength: number, defence: number, hp: number): SkillState[] {
    const levels = [attack, strength, defence, hp];
    return meleeTargetSkills.map((name, i) => ({ name, baseLevel: levels[i]!, level: levels[i]!, experience: levels[i]! * 1000 }));
}
function combat(): CombatStyleState {
    return { currentStyle: 0, weaponName: 'Sword', known: true, tabInterfaceId: 0, styles: [
        { index: 0, name: 'Lunge', type: 'Controlled', trainsSkills: ['Attack', 'Strength', 'Defence'], damageType: 'Stab' },
        { index: 1, name: 'Chop', type: 'Accurate', trainsSkills: ['Attack'], damageType: 'Slash' },
        { index: 2, name: 'Slash', type: 'Aggressive', trainsSkills: ['Strength'], damageType: 'Slash' },
        { index: 3, name: 'Block', type: 'Defensive', trainsSkills: ['Defence'], damageType: 'Slash' },
    ] };
}
function world(values: SkillState[]) {
    return { inGame: true, tick: 1, skills: values, equipment: [], combatStyle: combat(),
        nearbyNpcs: [{ id: 81, index: 1, name: 'Cow', x: 3254, z: 3258, distance: 1,
            optionsWithIndex: [{ text: 'Attack', opIndex: 2 }] }],
        player: { worldX: 3254, worldZ: 3258, level: 0, hp: 40, maxHp: 60, combat: { inCombat: false } },
    } as unknown as BotWorldState;
}

test('melee goals round-trip in the plan and worker, with optional levels and strict validation', () => {
    expect(step.finish).toEqual(goal);
    expect(goal.style).toBe('Balanced');
    expect(JSON.parse(taskEnvironment(undefined, undefined, undefined, goal).RS_ACTIVITY_MELEE_GOAL!)).toEqual(goal);
    expect(taskEnvironment('Attack').RS_ACTIVITY_MELEE_GOAL).toBe('');
    const custom = { type: 'melee-levels', levels: { Hitpoints: 99, Attack: 1 }, style: 'Defensive' } as const;
    expect(parseMeleeGoal(custom)).toEqual(custom);
    expect(Object.keys(parseMeleeGoal(custom).levels)).toEqual(['Attack', 'Hitpoints']);
    for (const levels of [{}, { Prayer: 50 }, { Attack: 0 }, { Attack: 100 }, { Strength: 1.5 }, { Defence: '50' }, null]) {
        expect(() => parseSteps([{ task: 'train-cows', finish: { ...goal, levels } }])).toThrow();
    }
    expect(() => parseMeleeGoal({ ...goal, style: 'Rapid' })).toThrow('style preference');
    expect(() => parseSteps([{ task: 'train-hitpoints', finish: goal }])).toThrow('valid finish');
});

test('the planner requires every requested base level and can insert the existing HP prerequisite', () => {
    for (let i = 0; i < 4; i++) {
        const game = world(skills(50, 50, 50, 60));
        game.skills[i]!.baseLevel--;
        expect(nextWork(step, game)).toMatchObject({ task: 'train-cows', finish: goal });
    }
    const done = world(skills(52, 50, 50, 60));
    done.skills[3]!.level = done.player!.hp = 1;
    expect(nextWork(step, done)).toBeNull();
    expect(nextWork(step, world(skills(1, 1, 1, 10)))?.task).toBe('train-hitpoints');
    expect(() => nextWork(step, world(skills(50, 50, 50, 60).slice(0, 3)))).toThrow('Hitpoints');
});

test('style preferences follow unmet targets and the equipped weapon', () => {
    const weapon = combat();
    const values = skills(47, 48, 49, 59);
    const choose = (style: typeof goal.style) => meleeTrainingStyle({ ...goal, style }, values, weapon).type;
    expect(choose('Balanced')).toBe('Accurate');
    expect(choose('Aggressive')).toBe('Aggressive');
    expect(choose('Defensive')).toBe('Defensive');
    expect(choose('Controlled')).toBe('Controlled');
    values[2]!.baseLevel = 50;
    expect(choose('Defensive')).toBe('Accurate');
    weapon.styles.shift();
    expect(choose('Controlled')).toBe('Accurate');
    weapon.styles = [{ index: 0, name: 'Longrange', type: 'Longrange', trainsSkills: ['Ranged', 'Defence'], damageType: 'Ranged' }];
    expect(() => choose('Defensive')).toThrow('no melee style');
    const sharedOnly = combat();
    sharedOnly.styles.length = 1;
    expect(meleeTrainingStyle(goal, values, sharedOnly).type).toBe('Controlled');
    expect(meleeTrainingStyle({ ...goal, levels: { Hitpoints: 60 }, style: 'Defensive' }, values, combat()).type).toBe('Defensive');
});

test('the cow script switches stances, keeps fighting at 50/50/50, and stops at base 60 HP', async () => {
    const game = world(skills(49, 49, 49, 59));
    const stance = game.combatStyle!;
    const rounds: string[] = [];
    const ctx = {
        sdk: {
            waitForReady() {}, getState: () => game, getStateAge: () => 0, getInventory: () => [],
            getSkill: (name: string) => game.skills.find(skill => skill.name === name),
            sendSetCombatStyle(index: number) { stance.currentStyle = index; return { success: true }; },
            waitForCondition(check: (state: BotWorldState) => boolean) { expect(check(game)).toBe(true); },
            waitForTicks() {}, getGroundItems: () => [],
        },
        bot: {
            attack() {
                const [trained] = stance.styles.find(option => option.index === stance.currentStyle)!.trainsSkills;
                rounds.push(trained!);
                if (rounds.length > 4) throw new Error('Extra attack after reaching the goal');
                const leveled = rounds.length === 4 ? 'Hitpoints' : trained;
                game.skills = game.skills.map(s => s.name === leveled ? { ...s, baseLevel: s.baseLevel + 1, experience: s.experience + 1000 } : s);
                return { success: true };
            },
        },
    } as unknown as ScriptContext;
    await trainCows(ctx, undefined, goal);
    expect(rounds).toEqual(['Attack', 'Strength', 'Defence', 'Attack']);
    game.player!.hp = 1;
    await trainCows(ctx, undefined, goal);
    expect(rounds).toHaveLength(4);
});

test('cow training backs off a missing target and takes only three nearby confirmed drops', async () => {
    const game = world(skills(49, 50, 50, 60));
    game.combatStyle!.currentStyle = 1;
    const first = game.nearbyNpcs[0]!;
    game.nearbyNpcs.push({ ...first, index: 2, distance: 2 });
    game.inventory = [];
    const pile = (x: number, distance: number): GroundItem => ({ id: 995, name: 'Coins', count: 2, x, z: 3258, distance });
    game.groundItems = [pile(3254, 0), pile(3255, 1), pile(3256, 2), pile(3257, 3), pile(3260, 6)];
    const attacked: number[] = [];
    const pickups: number[] = [];
    const ctx = {
        sdk: {
            waitForReady() {}, getState: () => game, getStateAge: () => 0,
            getInventory: () => game.inventory, getGroundItems: () => game.groundItems,
            getSkill: (name: string) => game.skills.find(skill => skill.name === name),
            waitForTicks(ticks: number) { game.tick += ticks; },
            waitForCondition(check: (state: BotWorldState) => boolean) {
                expect(check(game)).toBe(true);
                return Promise.resolve(game);
            },
            sendPickup(x: number) {
                pickups.push(x);
                game.groundItems = game.groundItems.filter(item => item.x !== x);
                const coins = game.inventory[0];
                if (coins) coins.count += 2;
                else game.inventory.push({ id: 995, name: 'Coins', count: 2, slot: 0, optionsWithIndex: [] });
                return { success: true };
            },
        },
        bot: {
            attack(target: { index: number }) {
                attacked.push(target.index);
                if (target.index === first.index) return { success: false, reason: 'npc_not_found' };
                game.skills = game.skills.map(skill => skill.name === 'Attack'
                    ? { ...skill, baseLevel: skill.baseLevel + 1, experience: skill.experience + 1_000 } : skill);
                return { success: true };
            },
        },
    } as unknown as ScriptContext;
    await trainCows(ctx, undefined, goal);
    expect(attacked).toEqual([1, 2]);
    expect(pickups).toEqual([3254, 3255, 3256]);
    expect(game.inventory[0]?.count).toBe(6);
});

test('weapon upgrades weigh speed and offensive stats and respect Attack requirements', () => {
    const steel = meleeWeaponScore('Steel longsword', 5)!;
    expect(steel).toBeGreaterThan(meleeWeaponScore('Bronze sword', 5)!);
    expect(meleeWeaponScore('Steel longsword', 4)).toBeUndefined();
    expect(meleeWeaponScore('Rune scimitar', 40)).toBeGreaterThan(steel);
    expect(meleeWeaponScore('Iron kiteshield', 40)).toBeUndefined();
    expect(stackableLoot({ name: 'Nature rune', count: 1 })).toBe(true);
    expect(stackableLoot({ name: 'Steel arrow', count: 1 })).toBe(true);
    expect(stackableLoot({ name: 'Limpwurt root', count: 1 })).toBe(false);
});

const success = { success: true, message: 'OK' };
const backpackItem = (slot: number, id: number, name: string, option = 'Wield'): InventoryItem =>
    ({ slot, id, name, count: 1, optionsWithIndex: [{ text: option, opIndex: 1 }] });
const groundItem = (id: number, name: string, x = 3117, z = 9843): GroundItem =>
    ({ id, name, count: 1, x, z, distance: 1, reachable: true });
const npc = { id: 117, index: 6, x: 3117, z: 9843, tileX: 3117, tileZ: 9843, distance: 1,
    hp: 35, inCombat: false, reachable: true } as NearbyNpc;

function gameFixture(keyInBank: boolean, sharkNotes = 0, startUnderground = false, edgeville: {
    startsOpen?: boolean;
    driftOnOpen?: boolean;
    pendingWalk?: boolean;
    failedClimbs?: ('reach-error' | 'timeout')[];
} = {}) {
    const calls: (string | number)[] = [];
    const player = { worldX: 3258, worldZ: 3261, level: 0, lifeId: 1, hp: 92, maxHp: 92, isDead: false,
        combat: { inCombat: false, targetIndex: -1, targetType: 'none', lastDamageTick: -1 } } as NonNullable<BotWorldState['player']>;
    const skills = ['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, baseLevel: 92, level: 92, experience: 4000 }));
    const inventory: InventoryItem[] = [];
    const equipment = [backpackItem(3, 1277, 'Bronze sword'), backpackItem(0, 1139, 'Bronze med helm'),
        backpackItem(5, 1171, 'Wooden shield')];
    const bank: BankItem[] = sharkNotes ? [] : [{ slot: 0, id: 385, name: 'Shark', count: 10 }];
    if (keyInBank) bank.push({ slot: 1, id: 983, name: 'Brass key', count: 1 });
    let trapdoorOpen = edgeville.startsOpen ?? false;
    let pendingWalk = edgeville.pendingWalk ?? false;
    const failedClimbs = [...(edgeville.failedClimbs ?? [])];
    const startSouth = edgeville.startsOpen !== undefined;
    const entrySteps: (string | number)[] = [];
    const gameMessages: BotWorldState['gameMessages'] = [];
    let nextTick: (() => void) | undefined;
    let keySpawns = true;
    let attacked = false;
    let tick = 10;
    let combatEndsAt = 0;
    let combatTicks = 3;
    const advanceTick = () => {
        tick++;
        const update = nextTick;
        nextTick = undefined;
        update?.();
        if (tick >= combatEndsAt) player.combat.inCombat = false;
    };
    let loot: GroundItem[] = [];
    let buried = 0;
    const loc = (id: number, x: number, z: number) => ({ id, x, z, level: 0,
        optionsWithIndex: [{ text: id === 1568 ? 'Open' : 'Climb-down', opIndex: 1 }],
    }) as NearbyLoc;
    const locs = () => [loc(trapdoorOpen ? 1570 : 1568, 3097, 3468), loc(1804, 3115, 3450),
        loc(1754, 3116, 3452), loc(1755, 3096, 9867)];
    const state = () => ({
        inGame: true, tick, player, inventory, equipment, skills, bank: { items: bank }, groundItems: loot, nearbyLocs: locs(), gameMessages,
        nearbyNpcs: player.worldZ >= 9800 && !attacked ? [npc] : [], combatEvents: [],
        combatStyle: { currentStyle: 0, styles: [{ index: 0, type: 'Accurate', trainsSkills: ['Attack'] }] },
    }) as unknown as BotWorldState;
    let slot = 0;
    const move = (x: number, z: number) => Object.assign(player, { worldX: x, worldZ: z });
    if (sharkNotes) {
        if (startUnderground) move(3116, 9851);
        inventory.push({ ...backpackItem(slot++, 386, 'Shark', 'Use'), count: sharkNotes }, backpackItem(slot++, 983, 'Brass key', 'Use'));
        for (let i = 0; i < 4; i++) inventory.push(backpackItem(slot++, 2309, 'Bread', 'Eat'));
    }
    const sdk = {
        waitForReady() {}, getState: state, getStateAge: () => 0, getInventory: () => inventory, getEquipment: () => equipment,
        getSkill: (name: string) => skills.find(skill => skill.name === name), getBankItems: () => bank,
        findBankItem: (name: RegExp) => bank.find(item => name.test(item.name)),
        getGroundItems: () => loot, scanNearbyLocs: async () => locs(),
        async waitForCondition(predicate: (next: BotWorldState) => boolean, timeout?: number, options?: { expectedTimeout?: boolean }) {
            if (typeof timeout === 'number' && timeout >= 299_000) {
                calls.push('wait for key');
                expect(timeout).toBeLessThanOrEqual(300_000);
                if (!keySpawns) throw new Error('waitForCondition timed out');
            }
            for (let attempts = 0; attempts < 5; attempts++) {
                const snapshot = state();
                if (predicate(snapshot)) return snapshot;
                advanceTick();
            }
            throw new Error(options?.expectedTimeout ? 'waitForCondition timed out' : 'Expected condition to be observed');
        },
        async waitForTicks() { advanceTick(); return state(); },
        async sendInteractLoc(x: number, z: number, id: number, option: number) {
            expect([x, z, id, option]).toEqual([3097, 3468, trapdoorOpen ? 1570 : 1568, 1]);
            expect([player.worldX, player.worldZ]).toEqual([3096, 3468]);
            entrySteps.push(id);
            calls.push(id);
            if (id === 1568) {
                nextTick = () => {
                    trapdoorOpen = true;
                    if (edgeville.driftOnOpen) move(3097, 3467);
                };
            } else {
                const failure = failedClimbs.shift();
                nextTick = () => {
                    if (failure) {
                        move(3097, 3467);
                        if (failure === 'reach-error') gameMessages.push({ type: 0, text: "I can't reach that!", sender: '', tick, fromSelf: false });
                    } else {
                        attacked = false;
                        move(3096, 9868);
                    }
                };
            }
            return success;
        },
        async sendUseItemOnLoc(itemSlot: number, x: number, z: number, id: number) {
            expect(inventory.find(item => item.slot === itemSlot)?.id).toBe(983);
            expect([x, z, id]).toEqual([3115, 3450, 1804]);
            expect([player.worldX, player.worldZ]).toEqual([3115, 3449]);
            calls.push('unlock shed');
            move(x, z);
            return success;
        },
        async sendUseItem(itemSlot: number) {
            const index = inventory.findIndex(item => item.slot === itemSlot);
            expect(inventory[index]?.id).toBe(532);
            inventory.splice(index, 1);
            buried++;
            return success;
        },
    };
    const bot = {
        async travelTo({ x, z }: { x: number; z: number }, options: { tolerance: number }) {
            if (x === 3096 && z === 3468) {
                expect(options.tolerance).toBe(0);
                if (startSouth && entrySteps.length === 0) {
                    expect([player.worldX, player.worldZ]).toEqual([3097, 3467]);
                }
                entrySteps.push('west tile');
                if (pendingWalk) {
                    pendingWalk = false;
                    nextTick = () => move(3097, 3467);
                }
            }
            move(x, z);
            return success;
        },
        async walkTo(x: number, z: number) {
            move(x, z);
            if (x === 3131 && z === 9862) loot = keySpawns ? [groundItem(983, 'Brass key', x, z)] : [];
            return success;
        },
        async openBank() {
            expect([player.worldX, player.worldZ]).toEqual([3185, 3436]);
            return success;
        },
        async closeBank() {
            // Start the next Edgeville approach at the blocked tile from the audit.
            if (startSouth) move(3097, 3467);
            return success;
        },
        async depositItem(item: InventoryItem, amount: number) {
            const matching = inventory.filter(entry => entry.id === item.id);
            const deposited = matching.reduce((sum, entry) => sum + entry.count, 0);
            expect(amount).toBe(-1);
            calls.push('deposit ' + item.id, deposited);
            for (const entry of matching) inventory.splice(inventory.indexOf(entry), 1);
            const id = item.id === 386 ? 385 : item.id;
            const stored = bank.find(entry => entry.id === id);
            if (stored) stored.count += deposited;
            else bank.push({ id, name: item.name, count: deposited, slot: bank.length });
            return success;
        },
        async withdrawItem(item: BankItem, amount: number, options?: { asNote: boolean }) {
            calls.push(item.name, amount);
            if (item.id === 385) expect(options).toEqual({ asNote: false });
            item.count -= amount;
            for (let i = 0; i < amount; i++) {
                const option = item.id === 385 ? 'Eat' : item.id === 983 ? 'Use' : 'Wield';
                inventory.push(backpackItem(slot++, item.id, item.name, option));
            }
            return success;
        },
        async dismissBlockingUI() {},
        async interactLoc(target: NearbyLoc) {
            calls.push(target.id);
            if (target.id === 1754) {
                attacked = false;
                move(target.x, target.z + 6400);
            }
            if (target.id === 1755) move(target.x, target.z - 6400);
            return success;
        },
        async pickupItem(item: GroundItem) {
            expect(player.combat.inCombat).toBe(false);
            calls.push(item.name);
            inventory.push(backpackItem(slot++, item.id, item.name, item.id === 532 ? 'Bury' : 'Wield'));
            loot = loot.filter(pile => pile !== item);
            return success;
        },
        async equipItem(item: InventoryItem) {
            if (item.id === 1163) return { success: false, message: 'Cannot equip rune full helm' };
            const equipmentSlot = [1153, 1159].includes(item.id) ? 0 : item.id === 1191 ? 5 : 3;
            const previous = equipment.findIndex(entry => entry.slot === equipmentSlot);
            inventory.splice(inventory.indexOf(item), 1, { ...equipment[previous]!, slot: item.slot });
            equipment[previous] = { ...item, slot: equipmentSlot };
            return success;
        },
        async attack() {
            attacked = true;
            player.combat = { inCombat: true, targetIndex: npc.index, targetType: 'npc', lastDamageTick: -1 };
            combatEndsAt = tick + combatTicks;
            move(3117, 9843);
            loot = [groundItem(532, 'Big bones'), groundItem(225, 'Limpwurt root'), groundItem(1623, 'Uncut sapphire'),
                groundItem(1462, 'Nature talisman'), groundItem(561, 'Nature rune'), groundItem(884, 'Iron arrow'),
                groundItem(995, 'Coins'), groundItem(1295, 'Steel longsword'), groundItem(1917, 'Beer'),
                groundItem(199, 'Unidentified herb'), groundItem(1153, 'Iron full helm'), groundItem(1191, 'Iron kiteshield')];
            skills[0]!.baseLevel++;
            return success;
        },
    };
    return { context: { sdk, bot } as unknown as ScriptContext, calls, entrySteps, inventory, equipment, bank,
        buried: () => buried, setCombatTicks: (duration: number) => { combatTicks = duration; }, disableKeySpawn: () => { keySpawns = false; } };
}

for (const keyInBank of [false, true]) {
    test(`uses the ${keyInBank ? 'shed with a banked key' : 'Edgeville ruins to collect the key'} and handles kill loot`, async () => {
        const { context, calls, inventory, equipment, buried } = gameFixture(keyInBank);
        await trainHillGiants(context, undefined, { type: 'melee-levels', levels: { Attack: 93 }, style: 'Balanced' });
        expect(calls.slice(0, 6)).toEqual(keyInBank
            ? ['Brass key', 1, 'Shark', 4, 'unlock shed', 1754]
            : ['Shark', 4, 1568, 1570, 'wait for key', 'Brass key']);
        expect(buried()).toBe(1);
        expect(inventory.map(item => item.name).sort()).toEqual([
            'Brass key', 'Bronze med helm', 'Bronze sword', 'Coins', 'Iron arrow', 'Limpwurt root', 'Nature rune', 'Nature talisman',
            'Shark', 'Shark', 'Shark', 'Shark', 'Uncut sapphire', 'Unidentified herb', 'Wooden shield',
        ]);
        expect(equipment.map(item => item.name)).toEqual(['Steel longsword', 'Iron full helm', 'Iron kiteshield']);
    });
}


const hillGiantGoal = { type: 'melee-levels', levels: { Attack: 93 }, style: 'Balanced' } as const;

for (const startsOpen of [false, true]) {
    test(`Hill Giants approaches the ${startsOpen ? 'open' : 'closed'} Edgeville trapdoor from the west`, async () => {
        const { context, entrySteps, inventory } = gameFixture(false, 0, false, { startsOpen, driftOnOpen: true });
        await trainHillGiants(context, undefined, hillGiantGoal);
        expect(entrySteps).toEqual(startsOpen ? ['west tile', 1570] : ['west tile', 1568, 'west tile', 1570]);
        expect(inventory.some(item => item.id === 983)).toBe(true);
    });
}

test('Hill Giants re-approaches if the last walk moves it off the approach tile', async () => {
    const { context, entrySteps } = gameFixture(false, 0, false, { startsOpen: true, pendingWalk: true });
    await trainHillGiants(context, undefined, hillGiantGoal);
    expect(entrySteps).toEqual(['west tile', 'west tile', 1570]);
});

for (const failure of ['reach-error', 'timeout'] as const) {
    test(`Hill Giants retries an Edgeville climb after a ${failure}`, async () => {
        const { context, entrySteps, inventory } = gameFixture(false, 0, false, { startsOpen: true, failedClimbs: [failure] });
        await trainHillGiants(context, undefined, hillGiantGoal);
        expect(entrySteps).toEqual(['west tile', 1570, 'west tile', 1570]);
        expect(inventory.some(item => item.id === 983)).toBe(true);
    });
}

test('Hill Giants reports the trapdoor, last tile and reach feedback after recovery fails', async () => {
    const { context, calls, entrySteps } = gameFixture(false, 0, false, {
        startsOpen: true, failedClimbs: ['reach-error', 'reach-error'],
    });
    await expect(trainHillGiants(context, undefined, hillGiantGoal)).rejects.toThrow(
        "I can't reach that! (last tile 3097, 3467, floor 0; trapdoor 1570)",
    );
    expect(entrySteps).toEqual(['west tile', 1570, 'west tile', 1570]);
    expect(calls).not.toContain('wait for key');
});

test('shark notes follow the regular banking schedule and are deposited with the backpack', async () => {
    const goal = { type: 'melee-levels', levels: { Attack: 93 }, style: 'Balanced' } as const;
    const inDungeon = gameFixture(false, 1500, true);
    await trainHillGiants(inDungeon.context, undefined, goal);
    expect(inDungeon.calls).not.toContain('deposit 386');
    expect(inDungeon.inventory.find(item => item.id === 386)?.count).toBe(1500);

    const { context, calls, inventory, bank } = gameFixture(false, 1500);
    await trainHillGiants(context, undefined, goal);
    expect(calls.slice(0, 8)).toEqual(['deposit 386', 1500, 'deposit 2309', 4, 'Shark', 4, 'unlock shed', 1754]);
    expect(bank.find(item => item.id === 385)?.count).toBe(1496);
    expect(inventory.filter(item => item.id === 385)).toHaveLength(4);
    expect(inventory.filter(item => item.id === 983)).toHaveLength(1);
    expect(inventory.some(item => item.id === 386 || item.id === 2309)).toBe(false);
});

test('armour comparisons preserve better worn gear and respect Defence and two-handed weapons', () => {
    const context = {
        sdk: { getSkill: () => ({ baseLevel: 20 }),
            getEquipment: () => [backpackItem(0, 1157, 'Steel full helm'), backpackItem(3, 1319, 'Rune 2h sword')] },
    } as unknown as ScriptContext;
    const gear = meleeEquipmentUpgrades(context);
    expect(gear.upgrade({ id: 1153, name: 'Iron full helm' })).toBeUndefined();
    expect(gear.upgrade({ id: 1163, name: 'Rune full helm' })).toBeUndefined();
    expect(gear.upgrade({ id: 1191, name: 'Iron kiteshield' })).toBeUndefined();
    expect(gear.upgrade({ id: 1119, name: 'Steel platebody' })?.slot).toBe(4);
});


test('Hill Giants equips the strongest available banked gear and banks the previous gear', async () => {
    const { context, calls, equipment, bank } = gameFixture(false);
    equipment[0] = backpackItem(3, 1203, 'Iron dagger');
    const bankedGear = [
        { id: 1295, name: 'Steel longsword' },
        { id: 1301, name: 'Adamant longsword' },
        { id: 1163, name: 'Rune full helm' },
        { id: 1159, name: 'Mithril full helm' },
    ];
    for (const item of bankedGear) bank.push({ ...item, slot: bank.length, count: 1 });
    await trainHillGiants(context, undefined, { type: 'melee-levels', levels: { Attack: 93 }, style: 'Balanced' });
    expect(calls.slice(0, 14)).toEqual([
        'Adamant longsword', 1, 'Rune full helm', 1, 'deposit 1203', 1, 'deposit 1163', 1,
        'Mithril full helm', 1, 'deposit 1139', 1, 'Shark', 4,
    ]);
    expect(equipment.map(item => item.name)).toEqual(['Adamant longsword', 'Mithril full helm', 'Iron kiteshield']);
    expect(bank.filter(item => [1203, 1139, 1163].includes(item.id)).map(item => [item.name, item.count])).toEqual([
        ['Rune full helm', 1], ['Iron dagger', 1], ['Bronze med helm', 1],
    ]);
});


test('Hill Giants trains without a Brass key and retries the spawn on its next keyless visit', async () => {
    const { context, calls, inventory, disableKeySpawn } = gameFixture(false);
    disableKeySpawn();
    const attack = context.bot.attack.bind(context.bot);
    let fights = 0;
    context.bot.attack = async (...args) => {
        const result = await attack(...args);
        if (++fights === 1) {
            for (let i = 0; inventory.length < 27; i++) inventory.push(backpackItem(50 + i, 1925, 'Bucket', 'Use'));
        }
        return result;
    };
    await trainHillGiants(context, undefined, { type: 'melee-levels', levels: { Attack: 94 }, style: 'Balanced' });
    expect(fights).toBe(2);
    expect(calls.filter(call => ['wait for key', 'unlock shed', 1570, 1754, 1755].includes(call)))
        .toEqual([1570, 'wait for key', 1755, 1570, 'wait for key']);
    expect(inventory.some(item => item.id === 983)).toBe(false);
});

test('Chaos druid spawn times use each observed removal and ignore breaks in tower visibility', () => {
    const observations: DruidRespawn[] = [];
    const tracker = trackChaosDruidRespawns(observation => observations.push(observation));
    const west = { index: 3, x: 2561, z: 3355 };
    const east = { index: 4, x: 2563, z: 3358 };
    tracker.observe(100, [{ ...west, z: 3357 }, east]);
    for (let tick = 101; tick <= 149; tick++) {
        tracker.observe(tick, [
            ...(tick >= 140 ? [west] : []),
            ...(tick < 114 || tick >= 149 ? [east] : []),
        ]);
    }
    expect(observations).toEqual([
        { ...west, tick: 140, respawnTicks: 39 },
        { ...east, tick: 149, respawnTicks: 35 },
    ]);
    tracker.observe(150, [west]);
    tracker.observe(151, []);
    expect(tracker.upcoming(151).find(prediction => prediction.index === east.index)).toMatchObject({
        index: east.index, expectedAt: 185, earliestAt: 183, latestAt: 187, spawn: { stand: { x: 2563, z: 3357 } },
    });
    expect(tracker.upcoming(188).some(prediction => prediction.index === east.index)).toBe(false);
    tracker.observe(152);
    tracker.observe(188, [east]);
    expect(tracker.upcoming(189)).toEqual([]);
    expect(observations).toHaveLength(2);
});

test('druid spawn predictions use recent intervals from each slot', () => {
    const tracker = trackChaosDruidRespawns(() => {});
    const west = { index: 3, x: 2561, z: 3355 };
    const returns = new Set([100, 135, 171, 209]);
    for (let tick = 100; tick <= 210; tick++) tracker.observe(tick, returns.has(tick) ? [west] : []);
    expect(tracker.upcoming(210)[0]).toMatchObject({ expectedAt: 245, earliestAt: 243, latestAt: 248, stable: false });
    expect(tracker.upcoming(249)).toHaveLength(0);
});

test('druid planning sets a departure deadline and keeps a commitment that can still make it', () => {
    const from = { x: 2561, z: 3356 };
    const east = { index: 6061, expectedAt: 10186, earliestAt: 10184, latestAt: 10188,
        spawn: { x: 2563, z: 3358, stand: { x: 2563, z: 3357 } } };
    const west = { index: 6055, expectedAt: 10185, earliestAt: 10183, latestAt: 10187,
        spawn: { x: 2561, z: 3355, stand: from } };
    const plan = planDruidSpawn(from, 10181, [east]);
    expect(plan).toMatchObject({ index: east.index, arrivesAt: 10183, departAt: 10181, armAt: 10183,
        route: [{ x: 2561, z: 3357 }, { x: 2562, z: 3357 }, east.spawn.stand] });
    expect(planDruidSpawn(from, 10181, [east, west], plan)?.index).toBe(east.index);
    expect(planDruidSpawn(from, 10182, [east, west], plan)?.index).toBe(west.index);
    expect(planDruidSpawn(from, 10181, [{ ...east, stable: true }])).toMatchObject({ armAt: 10185, departAt: 10183 });
    expect(planDruidSpawn(from, 10180, [east], undefined, false)).toMatchObject({ armAt: 10183, departAt: 10180 });
});

test('five closely spaced respawn measurements qualify for the later deadline', () => {
    const tracker = trackChaosDruidRespawns(() => {});
    const west = { index: 41, x: 2561, z: 3355 };
    for (let tick = 100; tick <= 276; tick++) {
        tracker.observe(tick, (tick - 100) % 35 === 0 ? [west] : []);
        if (tick === 241) expect(tracker.upcoming(tick)[0]?.stable).toBe(false);
    }
    expect(tracker.upcoming(276)[0]).toMatchObject({ expectedAt: 310, earliestAt: 308, stable: true });
});

test('the tower attack route for the incident stays inside and ends next to the druid', () => {
    const start = { x: 2564, z: 3355 };
    const npc = { x: 2561, z: 3357 };
    const route = towerRoute(start, npc, 1)!;
    expect(route.length).toBeGreaterThan(1);
    expect(tileDistance(route.at(-1)!, npc)).toBe(1);
    for (const [i, step] of route.entries()) {
        expect(towerFloor(step.x, step.z)).toBe(true);
        expect(tileDistance(i === 0 ? start : route[i - 1]!, step)).toBe(1);
    }
    expect(towerRoute(start, { x: 2565, z: 3356 })).toBeUndefined();
    expect(towerRoute(start, { x: 2562, z: 3356 })).toBeUndefined();
});

function towerFixture(opportunity?: 'early' | 'late') {
    let game = world(skills(50, 50, 50, 60));
    game.player!.worldX = 2564;
    game.player!.worldZ = 3355;
    game.player!.runEnergy = 100;
    game.combatEvents = [];
    const npc = {
        id: 181, index: 41, x: 2561, z: 3355, distance: 1, hp: 20, inCombat: true,
        optionsWithIndex: [{ text: 'Attack', opIndex: 2 }],
    } as NearbyNpc;
    game.tick = 100;
    game.nearbyNpcs = [npc];
    game.inventory = [];
    const free = { ...npc, index: 42, x: 2561, z: 3357, inCombat: false };
    const opportunityTick = opportunity === 'early' ? 150 : opportunity === 'late' ? 172 : Infinity;
    let listener: ((frame: BotWorldState) => void) | undefined;
    let publicationsAtSpawn = 0;
    const actions: string[] = [];
    const finished = new Error('Observed first attack');
    function publish(frame: BotWorldState) {
        game = frame;
        listener?.(game);
        return frame;
    }
    const context = {
        sdk: {
            waitForReady() {}, getState: () => game, getStateAge: () => 0,
            getSkill: () => ({ baseLevel: 60 }), getInventory: () => [], getGroundItems: () => [],
            onStateUpdate(callback: typeof listener) {
                listener = callback;
                return () => { listener = undefined; };
            },
            waitForCondition(check: (frame: BotWorldState) => boolean) {
                for (let attempts = 0; attempts < 100; attempts++) {
                    if (check(game)) return game;
                    if (game.tick === 178) {
                        publicationsAtSpawn++;
                        game = { ...game, nearbyNpcs: [{ ...npc, inCombat: false }] };
                    } else {
                        const tick = game.tick + 1;
                        game = { ...game, tick, nearbyNpcs: tick === 139 ? [npc] : tick >= opportunityTick ? [free] : [] };
                    }
                    listener?.(game);
                }
                throw new Error('Did not observe requested state');
            },
            sendWalk(x: number, z: number, running: boolean) {
                const from = { x: game.player!.worldX, z: game.player!.worldZ };
                const route = towerRoute(from, { x, z });
                expect(route?.length).toBeGreaterThan(0);
                actions.push(`${running ? 'run' : 'walk'} ${x},${z} at ${game.tick}`);
                game = { ...game, tick: game.tick + (running ? Math.ceil(route!.length / 2) : route!.length),
                    player: { ...game.player!, worldX: x, worldZ: z },
                    nearbyNpcs: game.tick >= opportunityTick ? [free] : [] };
                listener?.(game);
                return { success: true };
            },
            sendInteractNpc(index: number, option: number) {
                actions.push(`attack ${index} at ${game.tick}`);
                const target = game.nearbyNpcs.find(n => n.index === index)!;
                expect(target.optionsWithIndex[0]!.opIndex).toBe(option);
                expect(towerRoute({ x: game.player!.worldX, z: game.player!.worldZ }, target, 1)).toBeDefined();
                throw finished;
            },
        },
        bot: { dismissBlockingUI() {} },
    } as unknown as ScriptContext;
    return { context, actions, finished, publish, publications: () => publicationsAtSpawn, listener: () => listener };
}

test('Chaos druid farming stands beside the spawn and attacks on its first visible publication', async () => {
    const fixture = towerFixture();
    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(fixture.actions).toEqual(['run 2562,3355 at 174', 'attack 41 at 178']);
    expect(fixture.publications()).toBe(1);
    expect(fixture.listener()).toBeUndefined();
});

test('Chaos druid farming picks up herbs with different item IDs', async () => {
    const fixture = towerFixture();
    const state = fixture.context.sdk.getState()!;
    const tile = { x: state.player!.worldX, z: state.player!.worldZ };
    const herbs = [199, 2485].map(id => ({ ...tile, id, name: 'Herb', count: 1, distance: 0, reachable: true }));
    let ground: GroundItem[] = [...herbs, { ...tile, id: 1291, name: 'Bronze longsword', count: 1, distance: 0, reachable: true }];
    const inventory: InventoryItem[] = [];
    fixture.context.sdk.getGroundItems = () => ground;
    fixture.context.sdk.getInventory = () => inventory;
    state.inventory = inventory;
    fixture.context.sdk.sendPickup = async (x, z, id) => {
        const item = ground.find(loot => loot.id === id)!;
        expect({ x, z }).toEqual(tile);
        inventory.push({ id, name: item.name, count: 1, slot: inventory.length, optionsWithIndex: [] });
        ground = ground.filter(loot => loot !== item);
        return { success: true, message: 'Picked up loot' };
    };

    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(inventory.map(item => item.id)).toEqual(herbs.map(item => item.id));
    expect(ground.map(item => item.name)).toEqual(['Bronze longsword']);
});

test('the tower issues Attack directly to a free druid several steps away while it fits the deadline', async () => {
    const fixture = towerFixture('early');
    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(fixture.actions).toEqual(['attack 42 at 150']);
    expect(fixture.listener()).toBeUndefined();
});

test('the tower runs to and arms the predicted spawn when a live fight can no longer fit', async () => {
    const fixture = towerFixture('late');
    const armed: unknown[][] = [];
    fixture.context.sdk.sendAttackNpcOnAppearance = async (...parameters) => {
        armed.push(parameters);
        expect(fixture.context.sdk.getState()!.tick).toBe(175);
        throw fixture.finished;
    };
    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(armed).toEqual([[41, 181, { x: 2561, z: 3355, level: 0 }, 178, { startTick: 175, throughTick: 180 }]]);
    expect(fixture.actions).toEqual(['run 2562,3355 at 174']);
});

test('the tower finishes an engaged fight that runs past the departure deadline', async () => {
    const fixture = towerFixture('early');
    const { sdk } = fixture.context;
    const sendAttack = sdk.sendInteractNpc;
    sdk.sendInteractNpc = async (index, option) => {
        if (index !== 42) return sendAttack(index, option);
        const before = sdk.getState()!;
        fixture.actions.push(`attack ${index} at ${before.tick}`);
        const player = before.player!;
        fixture.publish({ ...before, player: {
            ...player, combat: { ...player.combat, inCombat: true, targetType: 'npc', targetIndex: index },
        } });
        return { success: true, message: 'Attack sent' };
    };
    sdk.waitForTicks = async () => {
        const before = sdk.getState()!;
        expect(fixture.actions).toEqual(['attack 42 at 150']);
        const inCombat = before.tick < 175;
        return fixture.publish({ ...before, tick: before.tick + 1, player: {
            ...before.player!, combat: { ...before.player!.combat, inCombat },
        } });
    };
    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(fixture.actions).toEqual(['attack 42 at 150', 'run 2562,3355 at 176', 'attack 41 at 178']);
});

test('the tower script recovers when the snapshot expires after an interrupted NPC watch', async () => {
    const fixture = towerFixture();
    const { sdk } = fixture.context;
    const wait = sdk.waitForCondition;
    let snapshotsAfterWatch: number | undefined;
    let recovered = false;
    sdk.getStateAge = () => {
        if (snapshotsAfterWatch === undefined) return 0;
        snapshotsAfterWatch++;
        return snapshotsAfterWatch === 1 ? 0 : 10_001;
    };
    sdk.sendAttackNpcOnAppearance = async () => {
        snapshotsAfterWatch = 0;
        return { success: false, reason: 'interrupted', message: 'NPC watch interrupted' };
    };
    sdk.waitForCondition = async (predicate, timeout, options) => {
        if (snapshotsAfterWatch !== undefined) {
            expect(timeout).toBe(10_000);
            expect(predicate(sdk.getState()!)).toBe(false);
            return wait(state => {
                if (!state.nearbyNpcs.some(npc => npc.index === 41 && !npc.inCombat)) return false;
                snapshotsAfterWatch = undefined;
                recovered = true;
                return predicate(state);
            }, timeout, options);
        }
        return wait(predicate, timeout, options);
    };

    await expect(killChaosDruids(fixture.context)).rejects.toBe(fixture.finished);
    expect(recovered).toBe(true);
    expect(fixture.actions.at(-1)).toBe('attack 41 at 178');
    expect(fixture.listener()).toBeUndefined();
});

test('Hill Giants picks up and buries Big Bones after the post-kill combat flag clears', async () => {
    const fixture = gameFixture(true);
    fixture.setCombatTicks(18);

    await trainHillGiants(fixture.context, undefined, hillGiantGoal);

    expect(fixture.calls).toContain('Big bones');
    expect(fixture.buried()).toBe(1);
    expect(fixture.context.sdk.getSkill('Attack')?.baseLevel).toBe(93);
});
