import { expect, spyOn, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, QuestJournal } from '../../sdk/types';
import { activity } from '../dashboard-task-catalog';
import { nextWork, parseSteps } from '../dashboard-plan';
import { nextActivityRequirement } from '../activity-requirements';
import { advanceBankedRequirement, advanceStockRequirement, resumeQuestRequirement } from './resolve-activity';
import { ensureFaladorSupplies } from './falador-supplies';
import * as mining from './mine-resources';
import * as quest from './quests/dwarf-cannon';
import * as supply from './supply-requirements';

const bank = { x: 3012, z: 3355 };

function fixture() {
    const skill = (name: string, baseLevel: number) => ({ name, baseLevel, level: baseLevel, experience: 0 });
    const miner = skill('Mining', 1), smith = skill('Smithing', 19);
    const journal: QuestJournal = { 7346: 'not-started', 7379: 'not-started', 7356: 'not-started' };
    const state = {
        inGame: true, tick: 1, player: { lifeId: 1, worldX: bank.x, worldZ: bank.z, level: 0, isDead: false, hp: 99 },
        skills: [miner, smith, skill('Fletching', 10), skill('Fishing', 1),
            ...['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => skill(name, 99))],
        bank: { isOpen: true, items: [] }, inventory: [], questJournal: journal,
    } as unknown as BotWorldState;
    const closes: number[] = [];
    const ok = { success: true, message: 'ok' };
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => 0,
            getSkill: (name: string) => state.skills.find(s => s.name === name),
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7356);
                state.tick++;
                return ok;
            },
            waitForCondition: async (check: (s: BotWorldState) => boolean) => {
                expect(check(state)).toBe(true);
                return state;
            },
        },
        bot: {
            closeBank: async () => { closes.push(state.tick); state.bank.isOpen = false; return ok; },
            closeInterface: async () => ok,
        },
    } as unknown as ScriptContext;
    return { ctx, state, miner, smith, journal, closes };
}

test('The Knight’s Sword picks the same copper trainer in Fleet Desk and at a quest checkpoint', async () => {
    const f = fixture();
    const [step] = parseSteps([{ task: 'knights-sword', finish: { type: 'complete' } }]);
    const work = nextWork(step!, f.state);
    expect(work).toMatchObject({ task: 'mine-copper-bank', finish: { type: 'level', level: 10 } });
    const requirements = activity('knights-sword').requirements!;
    const train = spyOn(mining, 'mineResources').mockImplementation(async (_, id, goal) => {
        expect(f.state.bank.isOpen).toBe(false);
        expect(id).toBe(work!.task);
        expect(goal).toEqual({ level: 10, returnTo: bank });
        f.miner.baseLevel = 10;
    });
    try {
        expect(await advanceBankedRequirement(f.ctx, requirements, bank)).toBe(true);
        expect(nextWork(step!, f.state)?.task).toBe('knights-sword');
        f.state.bank.isOpen = true;
        expect(await advanceBankedRequirement(f.ctx, requirements, bank)).toBe(false);
        expect(train).toHaveBeenCalledTimes(1);
        expect(f.closes).toHaveLength(1);
    } finally {
        train.mockRestore();
    }
});

test('a partially stocked order binds identical Smithing levels and protected iron in both modes', async () => {
    const f = fixture();
    f.state.bank.items = [{ id: 2, slot: 0, name: 'Cannonball', count: 995 },
        { id: 2353, slot: 1, name: 'Steel bar', count: 1 }];
    const [step] = parseSteps([{ task: 'make-cannonballs-falador', finish: { type: 'bank-stock', quantity: 1000 } }]);
    const work = nextWork(step!, f.state);
    expect(work?.options?.smithingGoal).toEqual({ level: 35, reserveIron: 1 });
    const resolver = supply.createSupplyResolver(f.ctx);
    const trainer = spyOn(resolver, 'trainSmithing').mockImplementation(async (level, reserveIron = 0) => {
        expect(work?.options?.smithingGoal).toEqual({ level, reserveIron });
        f.smith.baseLevel = level;
    });
    const create = spyOn(supply, 'createSupplyResolver').mockReturnValue(resolver);
    try {
        expect(await ensureFaladorSupplies(f.ctx, { product: 'cannonballs', target: 1000, returnTo: bank })).toBe(true);
        expect(trainer).toHaveBeenCalledTimes(1);
    } finally {
        create.mockRestore();
        trainer.mockRestore();
    }
});

test('mould recovery resumes the current Dwarf Cannon stage without disturbing quest items', async () => {
    const f = fixture();
    f.smith.level = f.smith.baseLevel = 35;
    f.journal[7356] = 'in-progress';
    f.state.openQuestJournal = { title: 'Dwarf Cannon',
        text: 'I have repaired all the broken railings, I should report back to the Commander.' };
    const toolkit = { id: 1, name: 'Toolkit', count: 1, slot: 0, optionsWithIndex: [] };
    f.state.inventory = [toolkit];
    const resume = spyOn(quest, 'dwarfCannon').mockImplementation(async () => {
        expect(f.state.bank.isOpen).toBe(false);
        expect(f.state.inventory).toEqual([toolkit]);
        f.journal[7356] = 'complete';
    });
    try {
        expect(await ensureFaladorSupplies(f.ctx, { product: 'cannonballs', target: 4, returnTo: bank })).toBe(true);
        await resumeQuestRequirement(f.ctx, 'dwarf-cannon');
        expect(resume).toHaveBeenCalledTimes(1);
        expect(f.closes).toHaveLength(1);
    } finally {
        resume.mockRestore();
    }
});

test('a quest without an inline provider fails before a checkpoint or bank close', async () => {
    const f = fixture();
    f.journal[7344] = 'not-started';
    const goal = [{ type: 'quest', task: 'sheep-shearer' }] as const;
    expect(nextActivityRequirement(goal, f.state)?.task).toBeDefined();
    let checkpoints = 0;
    await expect(advanceBankedRequirement(f.ctx, goal, bank, async () => { checkpoints++; }))
        .rejects.toThrow(/sheep-shearer.*unavailable/);
    expect(f.closes).toHaveLength(0);
    expect(checkpoints).toBe(0);
});

test('a late level at the checkpoint cancels dispatch before the bank closes', async () => {
    const f = fixture();
    const result = await advanceBankedRequirement(f.ctx, activity('knights-sword').requirements!, bank, async () => {
        f.miner.baseLevel = 10;
    });
    expect(result).toBe(true);
    expect(f.closes).toHaveLength(0);
});

test('a changed life cannot confirm the provider even when its level was reached', async () => {
    const f = fixture();
    const train = spyOn(mining, 'mineResources').mockImplementation(async () => {
        f.miner.baseLevel = 10;
        f.state.player!.lifeId++;
    });
    try {
        await expect(advanceBankedRequirement(f.ctx, activity('knights-sword').requirements!, bank))
            .rejects.toThrow('same life');
    } finally {
        train.mockRestore();
    }
});

test('a stock shortage trains through the catalog only when inventory and bank together fall short', async () => {
    const f = fixture();
    const iron = { id: 440, count: 1, slot: 0, name: 'Iron ore' };
    f.state.inventory = [iron] as typeof f.state.inventory;
    f.state.bank.items = [iron];
    const train = spyOn(mining, 'mineResources').mockImplementation(async (_, task, goal) => {
        expect(task).toBe('mine-copper-bank');
        expect(goal).toEqual({ level: 15, returnTo: bank });
        expect(f.state.bank.isOpen).toBe(false);
        f.miner.baseLevel = 15;
    });
    try {
        const prepare = () => advanceStockRequirement(f.ctx, 'mine-iron-bank', 2);
        expect(await prepare()).toBe(false);
        expect(f.closes).toHaveLength(0);
        f.state.bank.items = [];
        expect(await prepare()).toBe(true);
        await expect(prepare()).rejects.toThrow('fresh open bank');
        f.state.bank.isOpen = true;
        expect(await prepare()).toBe(false);
        expect(train).toHaveBeenCalledTimes(1);
    } finally {
        train.mockRestore();
    }
});
