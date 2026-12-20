import { expect, spyOn, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextGuamStep, slayerTrainer } from '../../sdk/training-supplies';
import { fleetSkills } from '../dashboard-fleet-stats';
import { activity, activityIds, planCatalog, trainingSkills, type TrainingSkill } from '../dashboard-task-catalog';
import { taskEnvironment } from '../dashboard-task-policy';
import { nextWork, parseSteps } from '../dashboard-plan';
import { nextActivityRequirement } from '../activity-requirements';
import { hasActivityProvider } from './activity-providers';
import { advanceBankedRequirement } from './resolve-activity';
import { trainSkill } from './skill-training';
import * as strike from './strike-runes';
import * as fishing from './fish-sharks';
import * as agility from './train-agility-gnome';
import * as ritual from './quests/druidic-ritual';
import * as runes from './craft-body-runes';
import * as slayer from './slay-otherworldly-beings';
import * as gem from './inspect-slayer-assignment';

const bank = { x: 3185, z: 3436 };
const goal = (skill: TrainingSkill, level: number) => ({ type: 'level', skill, level } as const);
function fixture() {
    const state = {
        tick: 4, inGame: true, player: { lifeId: 3, hp: 99, worldX: bank.x, worldZ: bank.z, level: 0, isDead: false },
        inventory: [], bank: { isOpen: true, items: [] }, questJournal: { 7355: 'complete' },
        skills: trainingSkills.map(name => {
            const baseLevel = ['Attack', 'Strength', 'Defence', 'Hitpoints'].includes(name) ? 99 : 1;
            return { name, baseLevel, level: baseLevel, experience: 0 };
        }),
    } as unknown as BotWorldState;
    const skill = (name: string) => state.skills.find(s => s.name === name)!;
    const ctx = {
        sdk: { getState: () => state, getStateAge: () => 0, getSkill: skill, getInventory: () => state.inventory },
        bot: { closeBank: async () => { state.bank.isOpen = false; return { success: true }; }, dismissBlockingUI: async () => {} },
    } as unknown as ScriptContext;
    return { ctx, state, skill };
}

test('all fleet skills have registered training and the maxed melee baseline skips already met requirements', () => {
    const { state } = fixture();
    expect([...trainingSkills].sort()).toEqual(fleetSkills.map(([name]) => name).sort());
    for (const name of trainingSkills) {
        const providers = activityIds.filter(id => activity(id).trains?.includes(name) && activity(id).prerequisiteTraining !== false);
        expect(providers.length).toBeGreaterThan(0);
        expect(providers.every(hasActivityProvider)).toBe(true);
        const work = nextActivityRequirement([goal(name, 10)], state, { available: hasActivityProvider });
        if (['Attack', 'Strength', 'Defence', 'Hitpoints'].includes(name)) expect(work).toBeUndefined();
        else expect(work?.finish).toMatchObject(goal(name, 10));
    }
});

test.each(['Herblore', 'Magic', 'Prayer', 'Slayer', 'Firemaking'] as const)('%s can run directly and return to a saved parent', name => {
    const { state, skill } = fixture();
    const task = 'train-' + name.toLowerCase();
    const finish = goal(name, 10);
    const [direct, parent] = parseSteps([{ task, finish }, {
        task: 'mine-coal-bank', finish: { type: 'bank-stock', quantity: 50 },
        options: { miningSite: 'Coal Trucks' }, requirements: [finish],
    }]);
    expect(planCatalog.find(item => item.id === task)?.verification).toBe('unverified');
    skill('Mining').baseLevel = 30;
    skill(name).level = 11;
    expect(nextWork(direct!, state)).toMatchObject({ task, finish, inserted: false });
    expect(nextWork(parent!, state)).toMatchObject({ task, finish, inserted: true });
    for (const step of [direct!, parent!]) {
        const work = nextWork(step, state)!;
        expect(taskEnvironment(name, undefined, work.options).RS_ACTIVITY_TRAINING_LEVEL).toBe('10');
    }
    skill(name).baseLevel = 10;
    expect(nextWork(direct!, state)).toBeNull();
    expect(nextWork(parent!, state)).toMatchObject({ task: parent!.task, finish: parent!.finish, options: parent!.options, inserted: false });
});

test('Herblore verifies the Druidic Ritual journal and rechecks its XP before requesting supplies', async () => {
    const { ctx, state, skill } = fixture();
    const req = [goal('Herblore', 3)];
    state.questJournal![7355] = 'not-started';
    expect(nextActivityRequirement(req, state)?.task).toBe('druidic-ritual');
    const run = spyOn(ritual, 'druidicRitual').mockImplementation(async () => {
        state.questJournal![7355] = 'complete';
        skill('Herblore').baseLevel = 3;
    });
    try {
        expect(await advanceBankedRequirement(ctx, req, bank)).toBe(true);
        state.bank.isOpen = true;
        expect(await advanceBankedRequirement(ctx, req, bank)).toBe(false);
        expect(run).toHaveBeenCalledTimes(1);
        expect(nextActivityRequirement([goal('Herblore', 5)], state)?.task).toBe('train-herblore');
    } finally { run.mockRestore(); }
});

test('inline Cooking uses the Catherby cook route and requires the base level after return', async () => {
    const { ctx, state, skill } = fixture();
    const train = spyOn(fishing, 'fishSharks').mockImplementation(async (_, cook, _checkpoint, area, target, level) => {
        expect([cook, area, target, level]).toEqual([true, 'catherby', undefined, { skill: 'Cooking', level: 10 }]);
        skill('Cooking').baseLevel = 10;
    });
    try {
        await advanceBankedRequirement(ctx, [goal('Cooking', 10)], bank);
        expect(state.bank.isOpen).toBe(false);
        expect(train).toHaveBeenCalledTimes(1);
    } finally { train.mockRestore(); }
});

test('Agility does not accept a different life and Runecraft does not accept depletion as a level', async () => {
    const { ctx, state, skill } = fixture();
    const lap = spyOn(agility, 'trainAgility').mockImplementation(async (_, level) => {
        expect(level).toBe(56);
        skill('Agility').baseLevel = level;
        state.player!.lifeId++;
    });
    const craft = spyOn(runes, 'craftBodyRunes').mockImplementation(async (_, _checkpoint, level) => {
        expect(level).toBe(54);
    });
    try {
        await expect(advanceBankedRequirement(ctx, [goal('Agility', 56)], bank)).rejects.toThrow('same life');
        state.bank.isOpen = true;
        await expect(advanceBankedRequirement(ctx, [goal('Runecraft', 54)], bank)).rejects.toThrow('still need 54');
    } finally { lap.mockRestore(); craft.mockRestore(); }
});

test('bank inspection prefers an unfinished potion, then ingredients, and explains a missing source', () => {
    const { state } = fixture();
    const stack = (id: number) => ({ id, name: String(id), count: 1, slot: 0, optionsWithIndex: [] });
    state.bank.isOpen = false;
    state.bank.items = [91, 249, 227, 221].map(stack);
    expect(nextGuamStep(state).kind).toBe('inspect');
    state.bank.isOpen = true;
    expect(nextGuamStep(state)).toEqual({ kind: 'withdraw', items: [91, 221] });
    state.bank.items.shift();
    expect(nextGuamStep(state)).toEqual({ kind: 'withdraw', items: [249, 227, 221] });
    state.bank.items.pop();
    expect(nextGuamStep(state)).toEqual({ kind: 'buy', items: [249, 227] });
    state.bank.items.pop();
    expect(nextGuamStep(state)).toEqual({ kind: 'blocked', reason: 'vial of water' });
    state.inventory = [stack(199)];
    expect(nextGuamStep(state).kind).toBe('identify');
});

test('Slayer uses the assignment from the gem and stops when the requested level is credited', async () => {
    const { ctx, state, skill } = fixture();
    state.inventory.push({ id: 4155, name: 'Enchanted gem', count: 1, slot: 0, optionsWithIndex: [] });
    const read = spyOn(gem, 'inspectSlayerAssignment').mockResolvedValue({ target: 'Otherworldly Beings', remaining: 2 });
    const run = spyOn(slayer, 'slayOtherworldlyBeings').mockImplementation(async (_, level) => {
        expect(level).toBe(7);
        skill('Slayer').baseLevel = 7;
    });
    try {
        expect(await advanceBankedRequirement(ctx, [goal('Slayer', 7)], bank)).toBe(true);
        await trainSkill(ctx, 'train-slayer', 'Slayer', 7);
        expect(run).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledTimes(1);
    } finally { read.mockRestore(); run.mockRestore(); }
    expect(slayerTrainer({ target: 'bronze dragons', remaining: 4 })).toBe('slay-bronze-dragons');
    expect(() => slayerTrainer({ target: 'Banshees', remaining: 5 })).toThrow('Banshees');
    expect(() => slayerTrainer({ target: null, remaining: 0 })).toThrow('current assignment');
});

test('unavailable or failed trainers yield to eligible alternatives or explain exhaustion', () => {
    const { state, skill } = fixture();
    skill('Thieving').baseLevel = 55;
    expect(nextActivityRequirement([goal('Thieving', 60)], state, { failed: ['pickpocket-knights'] })?.task)
        .toBe('pickpocket-guards');
    expect(() => nextActivityRequirement([goal('Prayer', 43)], state, { available: () => false }))
        .toThrow(/Prayer 43.*train-prayer unavailable/);
    expect(nextActivityRequirement([goal('Fishing', 65)], state, { available: task => task !== 'fish-sharks' })?.task)
        .toBe('fish-sharks-cook');
});

test('a late reward suppresses a second dispatch and invalid targets never begin training', async () => {
    const { ctx, state, skill } = fixture();
    const completed = await advanceBankedRequirement(ctx, [goal('Magic', 13)], bank, async () => { skill('Magic').baseLevel = 13; });
    expect(completed).toBe(true);
    expect(state.bank.isOpen).toBe(true);
    await expect(trainSkill(ctx, 'train-magic', 'Prayer', 3)).rejects.toThrow('Unsupported');
    await expect(trainSkill(ctx, 'train-magic', 'Magic', 100)).rejects.toThrow('Unsupported');
});

test('plan manager waits for Slayer to leave combat before starting the original task', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { createPlanManager } = await import('../dashboard-plan-runner');
    const { state, skill } = fixture();
    const dir = mkdtempSync('.plan-test-');
    const log: string[] = [];
    const status: ReturnType<import('../dashboard-plan-runner').PlanBackend['status']> = {
        bot: 'Test', tasks: [], client: null, task: null,
    };
    const manager = createPlanManager(dir, async () => ({
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { state.tick++; return state; },
        async start(task, name, quantity, options) {
            const env = taskEnvironment(name, quantity, options);
            log.push([task, env.RS_ACTIVITY_SKILL, env.RS_ACTIVITY_TRAINING_LEVEL, env.RS_ACTIVITY_BANK_TARGET].join('/'));
            status.task = { name: task, startedAt: new Date().toISOString(), stopping: false };
            return 'run-' + log.length;
        },
        async stop() { status.task = null; },
    }));
    async function until(check: () => boolean) {
        const end = Date.now() + 9_000;
        while (!check()) {
            if (Date.now() > end) throw new Error('Expected plan handoff. ' + JSON.stringify(manager.get('Test')));
            await Bun.sleep(50);
        }
    }
    try {
        skill('Mining').baseLevel = 30;
        manager.start('Test', parseSteps([{ task: 'mine-coal-bank', finish: { type: 'bank-stock', quantity: 50 },
            requirements: [goal('Slayer', 7)] }]));
        await until(() => log.length === 1);
        expect(log).toEqual(['train-slayer/Slayer/7/']);
        skill('Slayer').baseLevel = 7;
        const before = state.tick;
        await until(() => state.tick > before);
        expect(status.task?.name).toBe('train-slayer');
        status.task = null;
        status.lastTask = { name: 'train-slayer', finishedAt: new Date().toISOString(), exitCode: 0, runId: 'run-1' };
        await until(() => log.length > 1);
        expect(log).toEqual(['train-slayer/Slayer/7/', 'mine-coal-bank///50']);
        expect(manager.get('Test')?.index).toBe(0);
    } finally {
        await manager.pause('Test');
        manager.close();
        rmSync(dir, { recursive: true, force: true });
    }
}, 32_000);

test.each(['no-xp', 'no-cost', 'wrong-tile', 'confirmed'])('Camelot checks a new cast at the landing tile (%s)', async effect => {
    const { ctx, state, skill } = fixture();
    state.bank.isOpen = false;
    Object.assign(state.player!, { worldX: 2757, worldZ: 3478 });
    Object.assign(skill('Magic'), { baseLevel: 45, level: 45, experience: 24000 });
    state.inventory = [{ id: 556, count: 5 }, { id: 563, count: 1 }] as BotWorldState['inventory'];
    let clicks = 0;
    Object.assign(ctx.sdk, {
        sendClickComponent: async (id: number) => {
            expect(id).toBe(1174);
            expect(++clicks).toBe(1);
            return { success: true };
        },
        waitForCondition: async (check: (s: BotWorldState) => boolean) => {
            expect(check(state)).toBeFalse();
            if (effect !== 'no-cost') state.inventory = [];
            if (effect !== 'no-xp') Object.assign(skill('Magic'), { level: 46, baseLevel: 46, experience: 25387 });
            if (effect === 'wrong-tile') state.player!.worldX += 10;
            expect(check(state)).toBe(effect === 'confirmed');
        },
        waitForTicks: async () => {},
    });
    const run = trainSkill(ctx, 'train-magic', 'Magic', 46);
    if (effect === 'confirmed') await run;
    else await expect(run).rejects.toThrow('did not confirm');
    expect(clicks).toBe(1);
});

test('Train Magic checks partial carried supplies on resume, then casts through the loaded stack', async () => {
    const { ctx, state, skill } = fixture();
    Object.assign(skill('Magic'), { level: 69, baseLevel: 69, experience: 125150 });
    Object.assign(state.player!, { worldX: 2757, worldZ: 3478 });
    state.inventory = [{ id: 556, count: 180 }, { id: 563, count: 13 }] as BotWorldState['inventory'];
    const plan = spyOn(strike, 'ensureStrikeRunes').mockImplementation(async (_, _checkpoint, goal) => {
        expect(goal).toBe(99);
        state.inventory = [{ id: 563, count: 630 }] as BotWorldState['inventory'];
        state.equipment = [{ id: 1381, slot: 3 }] as BotWorldState['equipment'];
        return 'camelot';
    });
    let clicks = 0;
    Object.assign(ctx.sdk, {
        sendClickComponent: async () => {
            clicks++;
            state.inventory[0]!.count--;
            skill('Magic').experience += 1387;
            if (clicks === 2) skill('Magic').baseLevel = 99;
            return { success: true };
        },
        waitForCondition: async (check: (s: BotWorldState) => boolean) => { expect(check(state)).toBeTrue(); },
        waitForTicks: async () => {},
    });
    try {
        await trainSkill(ctx, 'train-magic', 'Magic', 99);
        expect(clicks).toBe(2);
        expect(plan).toHaveBeenCalledTimes(1);
    } finally {
        plan.mockRestore();
    }
});
