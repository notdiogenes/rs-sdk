import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { ScriptContext } from '../sdk/runner';
import type { BotWorldState } from '../sdk/types';
import { checkStepCompatibility, finished, nextWork, parseSteps, type ActivityRoutine, type Finish } from './dashboard-plan';
import { createPlanManager, PlanEditConflict, type PlanBackend } from './dashboard-plan-runner';
import { dashboardRoster } from './dashboard-roster';
import { dashboardRuntimeGroups } from './dashboard-runtime-groups';
import { dashboardSessions } from './dashboard-session';
import { planCatalog } from './dashboard-task-catalog';
import { bankStockObservation, supplyFinishObservation } from './dashboard-supply-finish';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import * as builtInPolicy from './dashboard-worker-policy';
import { botCredentials } from './hosted-bot';
import { craftBodyRunes } from './tasks/craft-body-runes';
import { selectFishingStage } from './tasks/fish-sharks';

function world(thieving: number, hp: number, cook = false, tutorial = false) {
    return {
        tick: 1,
        inGame: true,
        player: { worldX: tutorial ? 3090 : 3222, worldZ: tutorial ? 3100 : 3222, level: 0 },
        questJournal: { 7333: cook ? 'complete' : 'not-started', 7337: 'not-started' },
        skills: [
            { name: 'Thieving', baseLevel: thieving },
            { name: 'Hitpoints', baseLevel: hp },
            { name: 'Attack', baseLevel: 1 },
        ],
    } as unknown as BotWorldState;
}

test('trains Thieving for Heroes without imposing an independent Hitpoints prerequisite', () => {
    const [step] = parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'forever' } }]);
    const actions = [[1, 10], [40, 10], [55, 10], [70, 10], [80, 10], [80, 80]].map(([thieving, hp]) =>
        nextWork(step!, world(thieving!, hp!)));
    expect(actions.map(x => x?.task)).toEqual([
        'pickpocket-men', 'pickpocket-guards', 'pickpocket-knights', 'pickpocket-paladins', 'pickpocket-heroes', 'pickpocket-heroes',
    ]);
    expect(actions.slice(0, 4).map(x => x?.finish)).toEqual([
        { type: 'level', skill: 'Thieving', level: 40 }, { type: 'level', skill: 'Thieving', level: 55 },
        { type: 'level', skill: 'Thieving', level: 70 }, { type: 'level', skill: 'Thieving', level: 80 },
    ]);
    expect(actions[4]).toMatchObject({ task: 'pickpocket-heroes', inserted: false, finish: { type: 'forever' } });
    expect(actions[5]?.inserted).toBe(false);
    expect(planCatalog.find(entry => entry.id === 'pickpocket-heroes')?.requirements).toEqual([
        { type: 'level', skill: 'Thieving', level: 80 },
    ]);
    const [custom] = parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'forever' },
        requirements: [{ type: 'level', skill: 'Hitpoints', level: 80 }] }]);
    expect(nextWork(custom!, world(80, 10))).toMatchObject({ task: 'train-hitpoints', inserted: true,
        finish: { type: 'level', skill: 'Hitpoints', level: 80 } });
});

test.each([
    ['train-woodcutting', 'Woodcutting'], ['train-fletching', 'Fletching'], ['train-crafting', 'Crafting'],
] as const)('%s can run directly and resolve a plan prerequisite', (task, skill) => {
    const finish = { type: 'level', skill, level: 12 } as const;
    const state = world(15, 20);
    const skillState = { name: skill, baseLevel: 5, level: 20, experience: 388 };
    state.skills.push(skillState);

    expect(planCatalog.find(entry => entry.id === task)).toMatchObject({
        category: skill, usage: 'repeatable', trains: [skill], finishModes: ['level', 'minutes', 'forever'],
    });
    expect(builtInPolicy.activity(task).script).toBe('train-artisan.ts');
    const [direct] = parseSteps([{ task, finish }]);
    expect(nextWork(direct!, state)).toMatchObject({ task, finish, inserted: false });
    expect(() => parseSteps([{ task, finish: { ...finish, skill: 'Fishing' } }])).toThrow('valid finish condition');

    const [prerequisite] = parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' }, requirements: [finish] }]);
    expect(nextWork(prerequisite!, state)).toMatchObject({ task, finish, inserted: true });
    skillState.baseLevel = 12;
    expect(nextWork(direct!, state)).toBeNull();
    expect(nextWork(prerequisite!, state)).toMatchObject({ task: 'pickpocket-men', inserted: false });

    skillState.baseLevel = 99;
    const timed = { type: 'minutes', minutes: 1 } as const;
    const forever = { type: 'forever' } as const;
    const [timedStep, indefiniteStep] = parseSteps([{ task, finish: timed }, { task, finish: forever }]);
    expect(nextWork(timedStep!, state, 59_999)).toMatchObject({ task, finish: timed, inserted: false });
    expect(nextWork(timedStep!, state, 60_000)).toBeNull();
    expect(nextWork(indefiniteStep!, state, 60_000)).toMatchObject({ task, finish: forever, inserted: false });
    const [level99] = parseSteps([{ task, finish: { ...finish, level: 99 } }]);
    expect(nextWork(level99!, state)).toBeNull();
});

test('woodcutting offers each tree in bank and drop modes and trains to the unlock in the selected mode', () => {
    const entries = planCatalog.filter(entry => entry.category === 'Woodcutting');
    const methods = ['Chop and bank', 'Chop and drop'];
    expect(entries.map(entry => entry.selectors.map(selector => selector.value))).toEqual(
        ['Automatic', 'Normal', 'Oak', 'Willow', 'Maple', 'Yew', 'Magic'].flatMap(tree => methods.map(method => [tree, method])),
    );
    const stockIds = { Normal: 1511, Oak: 1521, Willow: 1519, Maple: 1517, Yew: 1515, Magic: 1513 };
    for (const entry of entries) {
        const tree = entry.selectors[0]?.value;
        const bank = tree !== 'Automatic' && entry.selectors[1]?.value === 'Chop and bank';
        expect(entry.finishModes).toEqual(bank ? ['level', 'minutes', 'bank-stock', 'forever'] : ['level', 'minutes', 'forever']);
        if (bank) expect(entry.bankStockIds).toEqual([stockIds[tree as keyof typeof stockIds]]);
        else expect(entry.bankStockIds).toBeUndefined();
    }

    const finish = { type: 'level', skill: 'Woodcutting', level: 76 } as const;
    const state = world(15, 20);
    const skill = { name: 'Woodcutting', baseLevel: 60, level: 60, experience: 273742 };
    state.skills.push(skill);
    for (const [task, prep] of [['chop-magic-bank', 'train-woodcutting'], ['chop-magic-drop', 'train-woodcutting-drop']] as const) {
        skill.baseLevel = 60;
        const [step] = parseSteps([{ task, finish }]);
        expect(nextWork(step!, state)).toMatchObject({ task: prep, finish: { ...finish, level: 75 }, inserted: true });
        skill.baseLevel = 75;
        expect(nextWork(step!, state)).toMatchObject({ task, finish, inserted: false });
        expect(() => parseSteps([{ task, finish: { ...finish, level: 75 } }])).toThrow('Woodcutting 76 or higher');
    }
});

test('a fixed-tree banking step supports a bank target alongside time and tick manipulation', () => {
    const stock = { type: 'bank-stock', quantity: 250 } as const;
    const finish = { type: 'minutes', minutes: 30, version: 1, anyOf: [stock] } as const;
    const task = 'chop-yew-bank';
    expect(planCatalog.find(entry => entry.id === task)).toMatchObject({ bankStockItem: 'yew logs', bankStockIds: [1515] });
    const [step] = parseSteps([{ task, finish, options: { tickManipulation: true } }]);
    const state = world(15, 20);
    state.skills.push({ name: 'Woodcutting', baseLevel: 60, level: 60, experience: 273742 });
    expect(nextWork(step!, state)).toMatchObject({ task, finish, options: { tickManipulation: true } });
    for (const other of ['train-woodcutting', 'train-woodcutting-drop', 'chop-yew-drop']) {
        expect(() => parseSteps([{ task: other, finish: stock }])).toThrow('valid finish condition');
        expect(() => parseSteps([{ task: other, finish }])).toThrow('valid finish condition');
    }
    expect(() => parseSteps([{ task, finish: { ...stock, quantity: 100_001 } }])).toThrow('valid finish condition');
});

test('Fletching exposes valid log, product and method combinations with product prerequisites', () => {
    const entries = planCatalog.filter(entry => entry.category === 'Fletching');
    for (const entry of entries) {
        const fixedBanking = entry.id.endsWith('-bank') && !entry.id.includes('-auto-');
        expect(entry.finishModes).toEqual(['level', 'minutes', ...(fixedBanking ? ['bank-stock'] as const : []), 'forever']);
    }
    const magic = entries.find(entry => entry.id === 'fletch-magic-longbow-bank');
    expect(magic?.selectors.map(selector => selector.value)).toEqual(['Magic', 'Unstrung longbows', 'Fletch and bank']);
    expect(magic?.bankStockIds).toEqual([70]);
    const strung = entries.find(entry => entry.id === 'fletch-magic-strung-longbow-bank');
    expect(strung?.selectors.map(selector => selector.value)).toEqual(['Magic', 'Strung longbows', 'Fletch and bank']);
    expect(strung?.bankStockIds).toEqual([859]);
    expect(strung?.requirements).toEqual([{ type: 'level', skill: 'Fletching', level: 85 }]);
    const combinedFinish = { type: 'bank-stock', quantity: 25, version: 1, anyOf: [{ type: 'minutes', minutes: 30 }] } satisfies Finish;
    expect(parseSteps([{ task: strung!.id, finish: combinedFinish }])[0]?.finish).toEqual(combinedFinish);
    expect(() => parseSteps([{ task: 'fletch-magic-strung-longbow-drop', finish: combinedFinish }])).toThrow('valid finish condition');
    expect(entries.find(entry => entry.id === 'fletch-normal-shafts-drop')?.selectors.map(selector => selector.value))
        .toEqual(['Normal', 'Arrow shafts', 'Fletch and drop']);
    expect(entries.filter(entry => entry.selectors[1]?.value === 'Arrow shafts').map(entry => entry.selectors[0]?.value))
        .toEqual(['Normal', 'Normal']);
    const finish = { type: 'level', skill: 'Fletching', level: 86 } as const;
    const state = world(15, 20);
    const skill = { name: 'Fletching', baseLevel: 80, level: 80, experience: 1986068 };
    state.skills.push(skill);
    const task = 'fletch-magic-longbow-drop';
    const [step] = parseSteps([{ task, finish }]);
    expect(nextWork(step!, state)).toMatchObject({
        task: 'fletch-auto-auto-drop', finish: { ...finish, level: 85 }, inserted: true,
    });
    skill.baseLevel = 85;
    expect(nextWork(step!, state)).toMatchObject({ task, finish, inserted: false });
    expect(() => parseSteps([{ task, finish: { ...finish, level: 85 } }])).toThrow('Fletching 86 or higher');
});

test.each([
    ['chop-yew-drop', 'train-woodcutting-drop', 'Woodcutting', 60],
    ['fletch-yew-shortbow-drop', 'fletch-auto-auto-drop', 'Fletching', 65],
] as const)('%s preserves opt-in tick manipulation from the catalog through worker launch', (task, prerequisite, skill, minimum) => {
    const finish = { type: 'level', skill, level: minimum + 1 } as const;
    const state = world(15, 20);
    const skillState = { name: skill, baseLevel: minimum - 1, level: minimum - 1, experience: 0 };
    state.skills.push(skillState);
    expect(planCatalog.find(entry => entry.id === task)?.options).toContainEqual({
        id: 'tickManipulation', type: 'checkbox', label: 'Use tick manipulation when chopping',
    });
    const [step] = parseSteps([{ task, finish, options: { tickManipulation: true } }]);
    const prep = nextWork(step!, state);
    expect(prep).toMatchObject({ task: prerequisite, options: { tickManipulation: true } });
    expect(builtInPolicy.taskEnvironment(skill, undefined, prep?.options).RS_ACTIVITY_TICK_MANIPULATION).toBe('1');
    skillState.baseLevel = minimum;
    const direct = nextWork(step!, state);
    expect(direct).toMatchObject({ task, inserted: false, options: { tickManipulation: true } });
    expect(builtInPolicy.taskEnvironment(skill, undefined, direct?.options).RS_ACTIVITY_TICK_MANIPULATION).toBe('1');
    const [unchecked] = parseSteps([{ task, finish, options: { tickManipulation: false } }]);
    expect(unchecked?.options).toBeUndefined();
    expect(builtInPolicy.taskEnvironment(skill, undefined, unchecked?.options).RS_ACTIVITY_TICK_MANIPULATION).toBe('');
});

test('a Paladin activity uses Knights up to 70 Thieving and then targets Paladins', () => {
    const [step] = parseSteps([{ task: 'pickpocket-paladins', finish: { type: 'minutes', minutes: 45 } }]);
    expect(nextWork(step!, world(69, 50))?.task).toBe('pickpocket-knights');
    expect(nextWork(step!, world(70, 50))?.task).toBe('pickpocket-paladins');
});

test('Temple of Ikov can launch at 1 Ranged after its other catalog requirements are met', () => {
    const [step] = parseSteps([{ task: 'temple-of-ikov', finish: { type: 'complete' } }]);
    const state = world(42, 20);
    state.skills.push({ name: 'Ranged', level: 1, baseLevel: 1, experience: 0 });
    state.questJournal = { ...state.questJournal, 7378: 'not-started' };
    expect(nextWork(step!, state)).toMatchObject({ task: 'temple-of-ikov', inserted: false });
});

test('trains at Catherby until a Fishing Guild activity is available', () => {
    const finish = { type: 'forever' };
    const [fish] = parseSteps([{ task: 'fish-sharks-guild', finish }]);
    const [cook] = parseSteps([{ task: 'fish-sharks-guild-cook', finish }]);
    const state = (fishing: number, cooking: number) => ({
        ...world(1, 10),
        skills: [
            { name: 'Fishing', baseLevel: fishing, level: fishing },
            { name: 'Cooking', baseLevel: cooking, level: cooking },
        ] as BotWorldState['skills'],
    });
    expect(nextWork(fish!, state(67, 1))).toMatchObject({
        task: 'fish-sharks', finish: { type: 'level', skill: 'Fishing', level: 68 },
    });
    expect(nextWork(cook!, state(68, 9))).toMatchObject({
        task: 'fish-sharks-cook', finish: { type: 'level', skill: 'Cooking', level: 10 },
    });
    expect(nextWork(fish!, state(68, 1))).toMatchObject({ task: 'fish-sharks-guild', inserted: false });
    expect(nextWork(cook!, state(68, 10))).toMatchObject({ task: 'fish-sharks-guild-cook', inserted: false });

    expect(() => selectFishingStage(state(67, 99), false, 'guild')).toThrow('Fishing Guild');
    expect(selectFishingStage(state(68, 10), true, 'guild')).toMatchObject({ label: 'mackerel and cod', spot: 313 });
    expect(selectFishingStage(state(68, 30), true, 'guild')).toMatchObject({ label: 'tuna', spot: 312 });
    expect(selectFishingStage(state(75, 80), true, 'guild')).toMatchObject({ label: 'lobsters', spot: 312 });
    expect(selectFishingStage(state(76, 79), true, 'guild')).toMatchObject({ label: 'lobsters', spot: 312 });
    expect(selectFishingStage(state(76, 80), true, 'guild')).toMatchObject({ label: 'sharks', spot: 313 });
    expect(selectFishingStage(state(76, 1), false)).toMatchObject({ label: 'sharks', spot: 322 });
});

test('checks tutorial, quest prerequisites, and timed completion in order', () => {
    const [step] = parseSteps([{ task: 'pickpocket-men', finish: { type: 'minutes', minutes: 1 },
        requirements: [{ type: 'quest', task: 'cooks-assistant' }] }]);
    expect(nextWork(step!, world(1, 10, false, true))?.task).toBe('skip-tutorial');
    expect(nextWork(step!, world(1, 10))?.task).toBe('cooks-assistant');
    expect(nextWork(step!, world(1, 10, true), 59_999)?.task).toBe('pickpocket-men');
    expect(nextWork(step!, world(1, 10, true), 60_000)).toBeNull();
});

test('runs Biohazard as one journal-backed task after Plague City', () => {
    expect(planCatalog.find(entry => entry.id === 'biohazard')).toMatchObject({
        label: 'Biohazard', category: 'Quests', finishModes: ['complete'], journal: 7352,
    });
    const [step] = parseSteps([{ task: 'biohazard', finish: { type: 'complete' } }]);
    const state = world(1, 28);
    state.questJournal = { 7372: 'not-started', 7352: 'not-started' };
    expect(nextWork(step!, state)).toMatchObject({ task: 'plague-city', inserted: true });
    state.questJournal[7372] = 'complete';
    expect(nextWork(step!, state)).toMatchObject({ task: 'biohazard', inserted: false });
    state.questJournal[7352] = 'in-progress';
    expect(nextWork(step!, state)).toMatchObject({ task: 'biohazard', inserted: false });
    state.questJournal[7352] = 'complete';
    expect(nextWork(step!, state)).toBeNull();
});

test('rejects invalid plans and respects the game finish condition of one-time quests', () => {
    const cook = { task: 'cooks-assistant', finish: { type: 'complete' } };
    expect(() => parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }, cook])).toThrow('final activity');
    expect(() => parseSteps([{ ...cook, finish: { type: 'minutes', minutes: 1 } }])).toThrow('valid finish condition');
    expect(() => parseSteps([{ ...cook, requirements: [{ type: 'quest', task: 'cooks-assistant' }] }])).toThrow('itself');
    expect(nextWork(parseSteps([cook])[0]!, world(1, 10, true))).toBeNull();
});

test('every quest publishes a verification level separately from journal completion', () => {
    const quests = planCatalog.filter(entry => entry.category === 'Quests');
    const lockstepVerified = new Set([
        'dorics-quest', 'death-plateau', 'troll-stronghold', 'tourist-trap',
        'temple-of-ikov', 'waterfall-quest', 'priest-in-peril', 'the-dig-site',
    ]);
    for (const entry of quests) {
        expect(entry.verification).toBe(lockstepVerified.has(entry.id) ? 'lockstep-verified' : 'unverified');
    }
});

test.each([
    ['cooks-assistant', 7333, 'unverified'], ['romeo-and-juliet', 7343, 'unverified'], ['restless-ghost', 7337, 'unverified'],
    ['sheep-shearer', 7344, 'unverified'], ['dorics-quest', 7336, 'lockstep-verified'], ['druidic-ritual', 7355, 'unverified'],
    ['ernest-the-chicken', 7339, 'unverified'],
    ['imp-catcher', 7340, 'unverified'], ['rune-mysteries', 7335, 'unverified'], ['witchs-potion', 7348, 'unverified'],
    ['dwarf-cannon', 7356, 'unverified'], ['demon-slayer', 7334, 'unverified'], ['knights-sword', 7346, 'unverified'],
    ['pirates-treasure', 7341, 'unverified'], ['prince-ali-rescue', 7342, 'unverified'], ['shield-of-arrav', 7345, 'unverified'],
    ['priest-in-peril', 8115, 'lockstep-verified'], ['the-dig-site', 7354, 'lockstep-verified'],
    ['waterfall-quest', 7350, 'lockstep-verified'],
    ['plague-city', 7372, 'unverified'], ['death-plateau', 8438, 'lockstep-verified'], ['troll-stronghold', 191, 'lockstep-verified'],
    ['underground-pass', 9927, 'unverified'], ['regicide', 8576, 'unverified'],
] as const)(
    '%s uses journal %i for completion with a %s label', (task, journal, verification) => {
        expect(planCatalog.find(entry => entry.id === task)).toMatchObject({
            category: 'Quests', finishModes: ['complete'], journal, verification,
        });
        const [step] = parseSteps([{ task, finish: { type: 'complete' } }]);
        const state = world(1, 10);
        state.skills.push({ name: 'Mining', baseLevel: 10, level: 10, experience: 1154 });
        if (task === 'the-dig-site') {
            for (const name of ['Agility', 'Herblore', 'Thieving']) {
                state.skills = state.skills.filter(skill => skill.name !== name);
                state.skills.push({ name, baseLevel: 25, level: 25, experience: 7842 });
            }
        }
        if (task === 'troll-stronghold') {
            state.skills.push({ name: 'Agility', baseLevel: 15, level: 15, experience: 2411 });
            state.questJournal![8438] = 'complete';
        }
        if (task === 'underground-pass' || task === 'regicide') {
            state.questJournal![task === 'regicide' ? 9927 : 7352] = 'complete';
            for (const skill of ['Ranged', 'Thieving', 'Attack', 'Strength', 'Defence', 'Hitpoints']) {
                state.skills = state.skills.filter(entry => entry.name !== skill);
                state.skills.push({ name: skill, baseLevel: 50, level: 50, experience: 101333 });
            }
        }
        if (task === 'regicide') {
            state.skills = state.skills.filter(entry => entry.name !== 'Agility' && entry.name !== 'Crafting');
            state.skills.push({ name: 'Agility', baseLevel: 56, level: 56, experience: 184040 },
                { name: 'Crafting', baseLevel: 10, level: 10, experience: 1154 });
        }
        state.questJournal![journal] = 'in-progress';
        if (task === 'prince-ali-rescue') {
            expect(nextWork(step!, state)).toMatchObject({ task: 'train-hitpoints', inserted: true,
                finish: { type: 'level', skill: 'Hitpoints', level: 20 } });
            state.skills.find(skill => skill.name === 'Hitpoints')!.baseLevel = 20;
        }
        const work = nextWork(step!, state);
        expect(work?.task).toBe(task);
        expect(finished(work!, state, 0)).toBe(false);
        state.questJournal![journal] = 'complete';
        expect(finished(work!, state, 0)).toBe(true);
        expect(nextWork(step!, state)).toBeNull();
    },
);

test('Troll Stronghold queues Death Plateau first and then trains up to 15 Agility', () => {
    const [step] = parseSteps([{ task: 'troll-stronghold', finish: { type: 'complete' } }]);
    const state = world(1, 10);
    const agility = { name: 'Agility', baseLevel: 14, level: 14, experience: 2107 };
    state.skills.push(agility);
    state.questJournal![8438] = 'not-started';
    state.questJournal![191] = 'not-started';
    expect(nextWork(step!, state)).toMatchObject({ task: 'death-plateau', inserted: true });

    state.questJournal![8438] = 'complete';
    const training = nextWork(step!, state)!;
    expect(training).toMatchObject({
        task: 'train-agility-gnome', inserted: true, finish: { type: 'level', skill: 'Agility', level: 15 },
    });
    agility.level = agility.baseLevel = 15;
    Object.assign(state.player!, { worldX: 2485, worldZ: 3420, level: 2 });
    expect(finished(training, state, 0)).toBe(false);
    Object.assign(state.player!, { worldX: 2484, worldZ: 3435, level: 0 });
    expect(finished(training, state, 0)).toBe(true);
    expect(nextWork(step!, state)).toMatchObject({ task: 'troll-stronghold', inserted: false });
});

test('Shield of Arrav preserves a named partner and gang through plan parsing and worker launch', () => {
    const finish = { type: 'complete' };
    const task = 'shield-of-arrav';
    const [step] = parseSteps([{ task, finish, options: { arravPartner: ' A Partner ', arravBlackArm: true } }]);
    expect(step?.options).toEqual({ arravPartner: 'A Partner', arravBlackArm: true });
    const state = world(1, 10);
    state.questJournal![7345] = 'not-started';
    const work = nextWork(step!, state);
    expect(builtInPolicy.taskEnvironment(undefined, undefined, work?.options)).toMatchObject({
        RS_ACTIVITY_ARRAV_PARTNER: 'A Partner', RS_ACTIVITY_ARRAV_BLACK_ARM: '1',
    });
    expect(() => parseSteps([{ task, finish, options: { arravPartner: '<anyone>' } }])).toThrow('valid option value');
    expect(() => parseSteps([{ task: 'witchs-potion', finish, options: { arravPartner: 'A Partner' } }])).toThrow('unavailable');
});

test('accepts bank totals for banking methods and preserves mithril bar targets', () => {
    const finish = { type: 'bank-stock', quantity: 6000 } as const;
    expect(parseSteps([{ task: 'mine-coal-bank', finish }])[0]?.finish).toEqual(finish);
    expect(() => parseSteps([{ task: 'mine-coal-power', finish }])).toThrow('valid finish condition');
    expect(() => parseSteps([{ task: 'mine-iron-bank', finish: { ...finish, quantity: 0 } }])).toThrow('valid finish condition');
    const task = 'smelt-mithril-falador';
    expect(planCatalog.find(entry => entry.id === task)?.bankStockItem).toBe('mithril bars');
    const [step] = parseSteps([{ task, finish }]);
    expect(nextWork(step!, world(1, 10))).toMatchObject({ task, finish, inserted: false });
    expect(parseSteps([{ task, finish: { type: 'forever' } }])[0]?.finish.type).toBe('forever');
    expect(() => parseSteps([{ task, finish: { ...finish, quantity: 0 } }])).toThrow('valid finish condition');
    expect(parseSteps([{ task: 'spin-flax-bank', finish }])[0]?.finish).toEqual(finish);
    expect(planCatalog.find(entry => entry.id === 'spin-wool-bank')?.bankStockIds).toEqual([1759]);
    expect(planCatalog.find(entry => entry.id === 'spin-flax-bank')?.bankStockIds).toEqual([1777]);
    expect(() => parseSteps([{ task: 'train-crafting', finish }])).toThrow('valid finish condition');
});

test('new timer finishes wait for an Agility lap, a Law rune bank return, or a deposited smelting batch', () => {
    const finish = { type: 'minutes', minutes: 1, version: 1 } as const;
    const state = world(50, 50);
    state.inventory = [];
    const check = (task: 'train-agility-gnome' | 'craft-law-runes' | 'smelt-mithril-falador') => {
        const [step] = parseSteps([{ task, finish }]);
        return finished({ task, finish: step!.finish, inserted: false }, state, 60_000);
    };
    Object.assign(state.player!, { worldX: 2485, worldZ: 3420, level: 2 });
    expect(check('train-agility-gnome')).toBe(false);
    Object.assign(state.player!, { worldX: 2484, worldZ: 3435, level: 0 });
    expect(check('train-agility-gnome')).toBe(true);
    expect(check('craft-law-runes')).toBe(false);
    Object.assign(state.player!, { worldX: 3092, worldZ: 3243 });
    state.inventory = [{ id: 563, count: 27 } as BotWorldState['inventory'][number]];
    expect(check('craft-law-runes')).toBe(false);
    state.inventory = [];
    expect(check('craft-law-runes')).toBe(true);
    Object.assign(state.player!, { worldX: 3012, worldZ: 3355 });
    state.inventory = [{ id: 2359, count: 1 } as BotWorldState['inventory'][number]];
    expect(check('smelt-mithril-falador')).toBe(false);
    state.inventory = [];
    expect(check('smelt-mithril-falador')).toBe(true);
});

test.each([
    { task: 'craft-body-runes', level: 99, output: 559, bank: { worldX: 3185, worldZ: 3436 } },
    { task: 'craft-body-runes', level: 20, output: 556, bank: { worldX: 3092, worldZ: 3243 } },
    { task: 'craft-air-runes', level: 55, output: 556, bank: { worldX: 3012, worldZ: 3355 } },
    { task: 'craft-law-runes', level: 55, output: 563, bank: { worldX: 3092, worldZ: 3243 } },
] as const)('$task level $level waits for its rune deposit', ({ task, level, output, bank }) => {
    const state = world(50, 50);
    state.skills.push({ name: 'Runecraft', baseLevel: level } as BotWorldState['skills'][number]);
    const [step] = parseSteps([{ task, finish: { type: 'level', skill: 'Runecraft', level } }]);
    const work = { task, finish: step!.finish, inserted: false };
    state.inventory = [{ id: output, count: 1 } as BotWorldState['inventory'][number]];
    expect(finished(work, state, 0)).toBe(false);
    Object.assign(state.player!, bank);
    expect(finished(work, state, 0)).toBe(false);
    state.inventory = [];
    expect(finished(work, state, 0)).toBe(true);
});

test('bank finish proof reads the existing milestone forms and requires the exact stock and target', () => {
    const legacy = { kind: 'milestone', name: 'mining-bank-target-confirmed', target: 250, banked: 251, item: 385 };
    expect(bankStockObservation(legacy, 250, [385])).toEqual({ observed: 251, items: [385] });
    expect(bankStockObservation({ ...legacy, items: [385] }, 250, [385])).toEqual({ observed: 251, items: [385] });
    expect(bankStockObservation(legacy, 250, [383])).toBeUndefined();
    expect(bankStockObservation({ ...legacy, banked: 249 }, 250, [385])).toBeUndefined();
});

test('supply finish proof requires counts from every declared location and the selected threshold', () => {
    const essence = { kind: 'milestone', name: 'runecraft-essence-exhausted', bankEssence: 0, essence: 0 };
    expect(supplyFinishObservation('essence-exhausted', essence)).toEqual({ observed: 0, items: [1436] });
    expect(supplyFinishObservation('essence-exhausted', { ...essence, bankEssence: undefined })).toBeUndefined();
    const sharks = { kind: 'milestone', name: 'pickpocket-shark-stock-low', banked: 2, carried: 1, limit: 3 };
    expect(supplyFinishObservation('shark-stock-low', sharks, 3)).toEqual({ observed: 3, items: [385] });
    expect(supplyFinishObservation('shark-stock-low', sharks, 2)).toBeUndefined();
    expect(supplyFinishObservation('shark-stock-low', { ...sharks, carried: 2 }, 3)).toBeUndefined();
});

test('alchemy completion requires real depletion of either exact input', () => {
    const entry = { kind: 'milestone', name: 'alch-supplies-exhausted', banked: 0, carried: 0 };
    expect(supplyFinishObservation('alch-supplies-exhausted', { ...entry, itemId: 855 })).toEqual({ observed: 0, items: [855] });
    expect(supplyFinishObservation('alch-supplies-exhausted', { ...entry, itemId: 561 })).toEqual({ observed: 0, items: [561] });
    expect(supplyFinishObservation('alch-supplies-exhausted', { ...entry, itemId: 66 })).toBeUndefined();
    expect(supplyFinishObservation('alch-supplies-exhausted', { ...entry, itemId: 855, banked: 1 })).toBeUndefined();
    expect(supplyFinishObservation('alch-supplies-exhausted', { ...entry, itemId: 561, carried: undefined })).toBeUndefined();
    expect(planCatalog.find(row => row.id === 'high-alch-yew-longbows')).toMatchObject({
        category: 'Combat', finishModes: ['alch-supplies-exhausted'], defaultFinish: 'alch-supplies-exhausted',
    });
});

test('the public catalog offers exactly the finish conditions accepted for each activity', () => {
    for (const entry of planCatalog) {
        const finishes: Record<Finish['type'], Finish> = {
            'melee-levels': { type: 'melee-levels', levels: { Attack: 50, Hitpoints: 60 }, style: 'Balanced' },
            complete: { type: 'complete' }, minutes: { type: 'minutes', minutes: 30 },
            level: { type: 'level', skill: entry.trains?.[0] ?? 'Fishing', level: Math.max(40, entry.minimumFinishLevel ?? 1) },
            'bank-stock': { type: 'bank-stock', quantity: 250 },
            'shark-stock-low': { type: 'shark-stock-low', quantity: 0 },
            'essence-exhausted': { type: 'essence-exhausted' }, 'alch-supplies-exhausted': { type: 'alch-supplies-exhausted' }, forever: { type: 'forever' },
        };
        for (const finish of Object.values(finishes)) {
            const parse = () => parseSteps([{ task: entry.id, finish }]);
            if (entry.finishModes.includes(finish.type)) expect(parse()[0]?.finish).toEqual(finish);
            else expect(parse).toThrow();
        }
        expect(entry.finishModes.includes('bank-stock')).toBe(Boolean(entry.bankStockItem));
    }
});

test('both fishing locations support optional raw or cooked shark totals and keep existing plan steps compatible', () => {
    const fish = planCatalog.filter(entry => entry.category === 'Fishing');
    expect(fish.map(entry => [entry.id, entry.selectors.map(selector => selector.value), entry.bankStockItem])).toEqual([
        ['fish-sharks', ['Catherby', 'Keep raw'], 'raw sharks'],
        ['fish-sharks-cook', ['Catherby', 'Cook'], 'cooked sharks'],
        ['fish-sharks-guild', ['Fishing Guild', 'Keep raw'], 'raw sharks'],
        ['fish-sharks-guild-cook', ['Fishing Guild', 'Cook'], 'cooked sharks'],
    ]);
    for (const entry of fish) {
        expect(entry.finishModes).toEqual(['minutes', 'level', 'bank-stock', 'forever']);
        expect(entry.stockTargetItem).toBeUndefined();
        expect(checkStepCompatibility({ task: entry.id, finish: { type: 'minutes', minutes: 30 }, requirements: [] }))
            .toMatchObject({ status: 'compatible', migrated: false });
    }
});

test('accepts only declared activity options and carries pickpocket banking into eligible prerequisite work', () => {
    const finish = { type: 'forever' };
    const task = 'pickpocket-heroes';
    const options = { banking: true, coordinatePockets: true, stunAlchemy: true } as const;
    expect(planCatalog.find(entry => entry.id === task)?.options).toEqual([
        { id: 'banking', type: 'checkbox', label: 'Bank loot and restock food' },
        { id: 'coordinatePockets', type: 'checkbox', label: 'Coordinate positions with nearby pickpocketers' },
        { id: 'stunAlchemy', type: 'checkbox', label: 'High Alch strung yew longbows during stuns (55 Magic)' },
    ]);
    const [step] = parseSteps([{ task, finish, options }]);
    expect(step?.options).toEqual(options);
    expect(nextWork(step!, world(70, 99))).toMatchObject({ task: 'pickpocket-paladins', inserted: true, options });
    expect(nextWork(step!, world(80, 99))).toMatchObject({ task, inserted: false, options });
    expect(nextWork(step!, world(80, 10))).toMatchObject({ task, inserted: false, options });
    expect(nextWork(step!, world(80, 99, true, true))?.options).toBeUndefined();
    expect(parseSteps([{ task, finish, options: { banking: false } }])[0]?.options).toBeUndefined();
    expect(() => parseSteps([{ task, finish, options: { banking: 'true' } }])).toThrow('valid option');
    expect(() => parseSteps([{ task, finish, options: { unknown: true } }])).toThrow('valid option');
    expect(() => parseSteps([{ task: 'fish-sharks', finish, options }])).toThrow('valid option');
});

test('offers an opt-in essence exhaustion checkbox without changing the Runecraft goal', () => {
    const task = 'craft-body-runes';
    const finish = { type: 'level', skill: 'Runecraft', level: 99 } as const;
    const options = { finishOnEssenceExhausted: true };
    expect(planCatalog.find(entry => entry.id === task)?.options).toContainEqual({
        id: 'finishOnEssenceExhausted', type: 'checkbox', label: expect.any(String),
    });
    expect(parseSteps([{ task, finish, options }])[0]).toMatchObject({ finish, options });
    expect(parseSteps([{ task, finish }])[0]?.options).toBeUndefined();
    expect(parseSteps([{ task, finish, options: { finishOnEssenceExhausted: false } }])[0]?.options).toBeUndefined();
    expect(() => parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' }, options }])).toThrow('valid option');
});

test('the plan API requires worker support before exposing or accepting the essence checkbox', async () => {
    const runtime = {
        botProfile: async () => ({ name: 'Bot' }), botRoster: {}, plans: { get: () => null },
        demo: { allowed: async () => true }, sessions: { authenticate: async () => undefined },
    } as unknown as DashboardWorkerApiRuntime;
    const request = (body?: object) => handleWorkerRequest(new Request('https://fleet.test/bots/activity?view=plan&bot=Bot',
        body && { method: 'POST', body: JSON.stringify(body) }), runtime);
    const craft = (catalog: typeof planCatalog) => catalog.find(entry => entry.id === 'craft-body-runes');
    const legacy = await (await request()).json();
    expect(legacy.canFinishOnEssenceExhausted).toBe(false);
    expect(craft(legacy.catalog)?.options ?? []).toEqual([]);
    expect((await request({ action: 'start', steps: [{
        task: 'craft-body-runes', finish: { type: 'level', skill: 'Runecraft', level: 99 },
        options: { finishOnEssenceExhausted: true },
    }] })).status).toBe(503);

    runtime.plans.supportsFinishOnEssenceExhausted = true;
    const upgraded = await (await request()).json();
    expect(upgraded.canFinishOnEssenceExhausted).toBe(true);
    expect(craft(upgraded.catalog)?.options).toContainEqual({
        id: 'finishOnEssenceExhausted', type: 'checkbox', label: expect.any(String),
    });
});

test('the plan API saves named routines and rejects repeat plans with an indefinite step', async () => {
    const routines: ActivityRoutine[] = [];
    const runtime = {
        botRoster: {}, plans: { listRoutines: () => routines, saveRoutine: (routine: ActivityRoutine) => {
            routines.push(routine);
            return routine;
        } },
        demo: { allowed: async () => true }, sessions: { authenticate: async () => undefined },
        invalidateSnapshot() {}, isPlanEditConflict: (error: unknown) => error instanceof PlanEditConflict,
    } as unknown as DashboardWorkerApiRuntime;
    const request = (body?: object) => handleWorkerRequest(new Request('https://fleet.test/bots/activity?view=plan',
        body && { method: 'POST', body: JSON.stringify(body) }), runtime);
    const draft = { action: 'save-routine', name: 'Shark restock', repeat: { type: 'forever' } };
    const pickpocket = { task: 'pickpocket-heroes', finish: { type: 'shark-stock-low', quantity: 4 } };
    expect((await request({ ...draft, steps: [{ ...pickpocket, finish: { type: 'forever' } }] })).status).toBe(400);
    expect((await request({ ...draft, steps: [pickpocket] })).status).toBe(200);
    expect(await (await request()).json()).toMatchObject({ routines: [{
        name: 'Shark restock', repeat: { type: 'forever' }, steps: [{ ...pickpocket, options: { banking: true } }],
    }] });
});

test('versioned finish rules preserve legacy options and validate alternate conditions against the training method', () => {
    const [runes] = parseSteps([{ task: 'craft-body-runes', finish: { type: 'minutes', minutes: 30, version: 1 },
        options: { finishOnEssenceExhausted: true } }]);
    expect(runes?.finish).toEqual({ type: 'minutes', minutes: 30, version: 1, anyOf: [{ type: 'essence-exhausted' }] });
    expect(runes?.options).toBeUndefined();
    const [melee] = parseSteps([{ task: 'train-cows', finish: { type: 'melee-levels', version: 1,
        levels: { Attack: 50, Hitpoints: 45 }, style: 'Aggressive', anyOf: [{ type: 'minutes', minutes: 30 }] } }]);
    expect(melee?.options).toEqual({ meleeStyle: 'Aggressive' });
    expect(melee?.finish).toEqual({ type: 'melee-levels', version: 1, levels: { Attack: 50, Hitpoints: 45 }, anyOf: [{ type: 'minutes', minutes: 30 }] });
    const work = nextWork(melee!, world(70, 80))!;
    expect(finished(work, world(70, 80), 30 * 60_000)).toBe(true);
    expect(() => parseSteps([{ task: 'train-hill-giants', options: { rangedTraining: true, allowedRangedAmmo: [] },
        finish: { type: 'forever', version: 1 } }])).toThrow('allowedRangedAmmo');
    expect(() => parseSteps([{ task: 'train-hill-giants', options: { rangedTraining: true, allowedRangedAmmo: ['bronze-arrow'] },
        finish: { type: 'level', version: 1, skill: 'Attack', level: 50 } }])).toThrow('selected training method');
    expect(() => parseSteps([{ task: 'craft-body-runes', finish: { type: 'minutes', version: 1, minutes: 30,
        anyOf: [{ type: 'minutes', minutes: 45 }] } }])).toThrow('each finish condition once');
    expect(parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'shark-stock-low', version: 1, quantity: 4 } }])[0]?.finish)
        .toEqual({ type: 'shark-stock-low', version: 1, quantity: 4 });
});

test('the plan API advertises the shared finish contract only when its runtime supports that version', async () => {
    const runtime = {
        botProfile: async () => ({ name: 'Bot' }), botRoster: {}, plans: { get: () => null },
        demo: { allowed: async () => true }, sessions: { authenticate: async () => undefined },
    } as unknown as DashboardWorkerApiRuntime;
    const request = (body?: object) => handleWorkerRequest(new Request('https://fleet.test/bots/activity?view=plan&bot=Bot',
        body && { method: 'POST', body: JSON.stringify(body) }), runtime);
    expect((await (await request()).json()).finishContract).toBeUndefined();
    expect((await request({ action: 'start', steps: [{ task: 'train-cows', finish: { type: 'minutes', minutes: 30, version: 1 } }] })).status).toBe(503);
    runtime.plans.finishRulesVersion = () => 1;
    expect((await (await request()).json()).finishContract).toMatchObject({ version: 1, conditions: { minutes: { minutes: { min: 1 } } } });
});

test('an empty runecrafting bank closes cleanly without needing a talisman', async () => {
    const game = world(80, 99);
    game.inventory = [];
    game.bank = { isOpen: true, items: [], noteMode: false };
    game.skills.push({ name: 'Runecraft', level: 90, baseLevel: 90, experience: 569_937 });
    const actions: string[] = [];
    const context = {
        sdk: { getState: () => game },
        bot: {
            async closeBank() {
                actions.push('close');
                game.bank.isOpen = false;
                return { success: true, message: 'Bank closed' };
            },
            async withdrawItem() { throw new Error('An empty bank must not trigger a withdrawal.'); },
        },
    } as unknown as ScriptContext;
    await craftBodyRunes(context);
    expect(actions).toEqual(['close']);
});

test('creates private profiles and rejects duplicate names case-insensitively', async () => {
    const scratch = mkdtempSync(join(process.cwd(), '.plan-test-'));
    try {
        const legacy = join(scratch, 'legacy');
        mkdirSync(legacy);
        const roster = dashboardRoster(legacy, scratch);
        const bot = await roster.create('NewTest');
        const profile = await Bun.file(join(bot.directory, 'bot.env')).text();
        expect(profile).toContain('BOT_USERNAME=NewTest');
        expect(statSync(join(bot.directory, 'bot.env')).mode & 0o777).toBe(0o600);
        expect(await roster.list()).toEqual([bot]);
        await expect(roster.create('newtest')).rejects.toThrow('already exists');
        await expect(roster.create('../newtest')).rejects.toThrow('alphanumeric');
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
});

test('registers existing credentials privately and rejects duplicates across profile creation methods', async () => {
    const scratch = mkdtempSync(join(process.cwd(), '.plan-test-'));
    try {
        const legacy = join(scratch, 'legacy');
        mkdirSync(join(legacy, 'Legacy Scout'), { recursive: true });
        await Bun.write(join(legacy, 'Legacy Scout', 'bot.env'), 'BOT_USERNAME=Legacy Scout\n');
        const roster = dashboardRoster(legacy, scratch);
        const password = 'Sh#arp =$w0rd';
        const bot = await roster.register('Manual Scout', password);
        const env = join(bot.directory, 'bot.env');
        expect(await botCredentials(bot.name, bot.directory)).toEqual({ username: 'Manual Scout', password });
        expect(statSync(bot.directory).mode & 0o777).toBe(0o700);
        expect(statSync(env).mode & 0o777).toBe(0o600);
        expect(await roster.list()).toContainEqual(bot);
        await expect(roster.register('manual scout', 'different')).rejects.toThrow('already exists');
        await expect(roster.register('legacy scout', 'different')).rejects.toThrow('already exists');
        await expect(roster.register('Demo Scout', 'different', 'demo scout')).rejects.toThrow('already exists');
        const created = await roster.create('NewScout');
        await expect(roster.register('newscout', 'different')).rejects.toThrow('already exists');
        await expect(roster.register('../Escape', password)).rejects.toThrow();
        for (const invalid of ['', ' leading', 'trailing ', 'line\nSERVER=changed', 'a\x00b', 'x'.repeat(21)]) {
            await expect(roster.register('Invalid', invalid)).rejects.toThrow();
        }
        expect((await roster.list()).map(profile => profile.name).sort()).toEqual(['Legacy Scout', 'Manual Scout', created.name].sort());
        expect(await botCredentials(bot.name, bot.directory)).toEqual({ username: 'Manual Scout', password });
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
});

test('the plan API registers an existing bot only from a same-origin dashboard session', async () => {
    const scratch = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const manager = createPlanManager(scratch, async () => { throw new Error('Registration must not start a task.'); });
    try {
        const origin = 'https://127-0-0-1.sslip.io';
        const sessions = dashboardSessions(scratch, async () => origin, join(scratch, 'enrollment.json'));
        const dashboardPassword = 'local-registration-fixture';
        const hash = await Bun.password.hash(dashboardPassword, { algorithm: 'argon2id' });
        await Bun.write(join(scratch, 'password.json'), JSON.stringify({ hash, origin }));
        const login = await sessions.handle(new Request(origin, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
            body: JSON.stringify({ password: dashboardPassword }),
        }), 'login');
        expect(login.status).toBe(200);
        const cookie = login.headers.get('Set-Cookie')!.split(';')[0]!;
        const roster = dashboardRoster(join(scratch, 'legacy'), scratch);
        const { register: _register, ...legacy } = roster;
        let refreshes = 0;
        const runtime = {
            botRoster: legacy, plans: manager, sessions, invalidateSnapshot: () => { refreshes++; },
            demo: { allowed: async (request: Request) => request.headers.get('Authorization') === 'Bearer delegated', profile: async () => null },
        } as unknown as DashboardWorkerApiRuntime;
        const password = 'Manual $ecret=#pw';
        const endpoint = `${origin}/bots/activity?view=plan`;
        const read = () => handleWorkerRequest(new Request(endpoint, { headers: { Cookie: cookie } }), runtime);
        const post = (headers: Record<string, string> = {}, name = 'Manual Scout', secret = password) => handleWorkerRequest(new Request(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ action: 'register', name, password: secret }),
        }), runtime);
        const signedIn = { Cookie: cookie, Origin: origin };

        expect(await (await read()).json()).toMatchObject({ canRegisterExisting: false });
        expect((await post(signedIn)).status).toBe(503);
        runtime.botRoster = roster;
        expect(await (await read()).json()).toMatchObject({ canRegisterExisting: true });
        expect((await post()).status).toBe(401);
        expect((await post({ Cookie: cookie, Origin: 'https://other.example' })).status).toBe(401);
        expect((await post({ Authorization: 'Bearer delegated', Origin: origin })).status).toBe(401);
        expect(await roster.list()).toEqual([]);

        const saved = await post(signedIn);
        expect(saved.status).toBe(201);
        expect(saved.headers.get('Cache-Control')).toBe('no-store');
        expect(await saved.json()).toEqual({ bot: 'Manual Scout' });
        const duplicate = await post(signedIn, 'manual scout', 'replacement password');
        expect([400, 409]).toContain(duplicate.status);
        expect(await duplicate.text()).not.toContain('replacement password');
        expect(refreshes).toBe(1);
        expect(manager.list()).toEqual([]);
        const [bot] = await roster.list();
        expect(await botCredentials(bot!.name, bot!.directory)).toEqual({ username: 'Manual Scout', password });
    } finally {
        manager.close();
        rmSync(scratch, { recursive: true, force: true });
    }
});

test('New bot validates a pool before saving credentials and assigns it before the first plan starts', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const roster = dashboardRoster(join(directory, 'legacy'), directory);
    const store = dashboardRuntimeGroups(directory);
    const pool = store.create('Pickpockets', 'client-and-task');
    const starts: Array<{ bot: string; groupId: string | null }> = [];
    const runtime = {
        botRoster: roster,
        runtimeGroups: { store },
        sessions: { authenticate: async (request: Request) => request.headers.get('Cookie') ?? undefined },
        demo: { allowed: async (request: Request) => request.headers.get('Authorization') === 'Bearer delegated', profile: async () => null },
        plans: { start: (bot: string) => { starts.push({ bot, groupId: store.assignment(bot)?.id ?? null }); } },
        invalidateSnapshot: () => {},
    } as unknown as DashboardWorkerApiRuntime;
    const endpoint = 'https://fleet.test/bots/activity?view=plan';
    const session = { Cookie: 'dashboard-session' };
    const read = async () => (await handleWorkerRequest(new Request(endpoint, { headers: session }), runtime)).json();
    const post = (data: object, signedIn = true) => handleWorkerRequest(new Request(endpoint, {
        method: 'POST', headers: signedIn ? session : { Authorization: 'Bearer delegated' },
        body: JSON.stringify(data),
    }), runtime);
    const steps = [{ task: 'pickpocket-men', finish: { type: 'forever' } }];
    const create = { action: 'create', steps };
    const register = { action: 'register', password: 'local-fixture' };
    try {
        expect((await read()).runtimeGroups).toEqual([pool]);
        for (const action of [create, register]) {
            for (const groupId of ['stale-pool-id', '', {}, 0]) {
                const rejected = await post({ ...action, name: 'Unassigned', groupId });
                expect(rejected.status).toBe(400);
                expect((await rejected.json()).code).toBe('runtime-group-unavailable');
            }
        }
        const unauthorized = await post({ ...register, name: 'Unassigned', groupId: pool.id }, false);
        const unknown = await post({ ...register, name: 'Unassigned', groupId: 'stale-pool-id' }, false);
        expect([unauthorized.status, unknown.status]).toEqual([401, 401]);
        expect(await unknown.json()).toEqual(await unauthorized.json());
        expect(await roster.list()).toEqual([]);
        expect(starts).toEqual([]);
        expect(store.listConfigured()[0]?.members).toEqual([]);

        const saved = await post({ ...register, name: 'Manual_Scout', groupId: pool.id });
        expect(saved.status).toBe(201);
        expect((await saved.json()).bot).toBe('Manual Scout');
        expect(store.assignment('Manual Scout')).toEqual(pool);
        expect(starts).toEqual([]);

        const created = await post({ ...create, groupId: pool.id });
        expect(created.status).toBe(202);
        const { bot } = await created.json();
        expect(bot).toMatch(/^B[a-f0-9]{8}$/);
        expect(starts).toEqual([{ bot, groupId: pool.id }]);
        expect(store.assignment(bot)).toEqual(pool);
        expect((await post({ ...register, name: 'manual scout', groupId: null })).status).toBe(400);
        expect(store.assignment('Manual Scout')).toEqual(pool);

        store.assign('Dedicated', pool.id);
        expect((await post({ ...create, name: 'Dedicated', groupId: null })).status).toBe(202);
        expect(starts.at(-1)).toEqual({ bot: 'Dedicated', groupId: null });
        runtime.runtimeGroups!.store = { ...store, assign: () => { throw new Error('Pool database unavailable'); } };
        for (const [action, name] of [[create, 'SavedCreate'], [register, 'SavedManual']] as const) {
            const failed = await post({ ...action, name, groupId: pool.id });
            expect(failed.status).toBe(409);
            expect(await failed.json()).toMatchObject({ error: expect.any(String), bot: name, profileCreated: true });
            const profile = (await roster.list()).find(entry => entry.name === name)!;
            const saved = await botCredentials(name, profile.directory);
            expect(saved).toEqual({ username: name, password: action === register ? register.password : expect.stringMatching(/^[a-f0-9]{12}$/) });
        }
        expect(starts).toHaveLength(2);
        delete runtime.runtimeGroups;
        expect((await read()).runtimeGroups).toBeUndefined();
        for (const action of [create, register]) {
            expect((await post({ ...action, name: 'Unsupported', groupId: pool.id })).status).toBe(503);
        }
        expect((await roster.list()).map(profile => profile.name)).not.toContain('Unsupported');
        expect((await post({ ...create, name: 'OldDefault' })).status).toBe(202);
        expect(starts.at(-1)).toEqual({ bot: 'OldDefault', groupId: null });
        expect((await post({ ...register, name: 'Old Manual', groupId: null })).status).toBe(201);
        expect(store.assignment('Old Manual')).toBeNull();
    } finally {
        store.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the plan API creates and reopens a bot with spaces in its name', async () => {
    const scratch = mkdtempSync(join(process.cwd(), '.plan-test-'));
    try {
        const roster = dashboardRoster(join(scratch, 'legacy'), scratch);
        const starts: { bot: string; steps: ReturnType<typeof parseSteps> }[] = [];
        const runtime = {
            botRoster: { create: roster.create },
            botProfile: async (bot: string) => (await roster.list()).find(profile => profile.name === bot) ?? null,
            plans: {
                start: (bot: string, steps: ReturnType<typeof parseSteps>) => {
                    const plan = { bot, steps };
                    starts.push(plan);
                    return plan;
                },
                get: (bot: string) => starts.find(plan => plan.bot === bot),
            },
            sessions: { authenticate: async () => undefined },
            demo: { allowed: async () => true, profile: async () => null },
            invalidateSnapshot: () => {},
        } as unknown as DashboardWorkerApiRuntime;
        const url = 'https://fleet.test/bots/activity?view=plan';
        const steps = [{ task: 'pickpocket-men', finish: { type: 'forever' } }];
        const create = (name: string) => handleWorkerRequest(new Request(url, {
            method: 'POST', body: JSON.stringify({ action: 'create', name, steps }),
        }), runtime);

        expect((await create('New Scout')).status).toBe(503);
        runtime.botRoster = roster;
        expect((await create('../New Scout')).status).toBe(400);
        expect(await roster.list()).toEqual([]);

        const response = await create(' New Scout ');
        expect(response.status).toBe(202);
        expect(await response.json()).toMatchObject({ bot: 'New Scout', plan: { bot: 'New Scout', steps: parseSteps(steps) } });
        const [profile] = await roster.list();
        const credentials = await botCredentials(profile!.name, profile!.directory);
        expect(credentials).toEqual({ username: 'New Scout', password: expect.stringMatching(/^[a-f0-9]{12}$/) });
        const plan = await handleWorkerRequest(new Request(`${url}&bot=New%20Scout`), runtime);
        expect(plan.status).toBe(200);
        expect(await plan.json()).toMatchObject({ plan: { bot: 'New Scout' } });

        expect((await create('new scout')).status).toBe(400);
        expect(starts).toHaveLength(1);
        expect(await botCredentials(profile!.name, profile!.directory)).toEqual(credentials);
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
});

async function until(check: () => boolean, timeout = 9_000) {
    const end = Date.now() + timeout;
    while (!check()) {
        if (Date.now() > end) throw new Error('Expected plan state did not arrive.');
        await Bun.sleep(60);
    }
}

test('holds one activity at a time, pauses, and resumes with the saved cursor', async () => {
    const scratch = mkdtempSync(join(process.cwd(), '.plan-test-'));
    let fake = world(1, 10, true);
    const started: string[] = [];
    let status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { fake.tick++; return fake; },
        async start(name) {
            expect(status.task).toBeNull();
            started.push(name);
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { status.task = null; },
    };
    let manager = createPlanManager(scratch, async () => backend);
    try {
        const steps = parseSteps([
            { task: 'cooks-assistant', finish: { type: 'complete' } },
            { task: 'pickpocket-men', finish: { type: 'level', skill: 'Thieving', level: 2 } },
            { task: 'pickpocket-men', finish: { type: 'forever' } },
        ]);
        manager.start('Bot', steps);
        await until(() => started.length === 1);
        expect(manager.get('Bot')?.index).toBe(1);
        expect(() => manager.start('bot', steps)).toThrow('Pause');
        await manager.pause('Bot');
        expect(status.task).toBeNull();
        expect(manager.get('Bot')?.status).toBe('paused');
        manager.close();
        manager = createPlanManager(scratch, async () => backend);
        fake = world(2, 10, true);
        manager.restore();
        expect(manager.active('Bot')).toBe(false);
        manager.resume('Bot');
        await until(() => started.length === 2);
        expect(manager.get('Bot')?.index).toBe(2);
        expect(manager.get('Bot')?.work?.finish.type).toBe('forever');
        await until(() => (manager.get('Bot')?.progress?.elapsed ?? 0) > 0);
        await manager.pause('Bot');
        expect(manager.get('Bot')?.progress).toBeUndefined();
    } finally {
        await manager.pause('Bot');
        manager.close();
        rmSync(scratch, { recursive: true, force: true });
    }
}, 22_000);

test('appends mining without stopping runecrafting and starts after confirmed essence exhaustion', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const game = world(1, 99);
    game.skills.push({ name: 'Mining', baseLevel: 15, level: 15, experience: 2411 });
    const status: ReturnType<PlanBackend['status']> = { bot: 'Pirate', tasks: [], client: null, task: null };
    const started: string[] = [];
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return game; },
        async start(name) {
            started.push(name);
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
            return `run:${started.length}`;
        },
        async stop() { status.task = null; },
    };
    const manager = createPlanManager(directory, async () => backend);
    try {
        manager.start('Pirate', parseSteps([{ task: 'craft-body-runes', finish: { type: 'forever' } }]));
        await until(() => started.length === 1);
        const [next] = parseSteps([{ task: 'mine-iron-bank', finish: { type: 'forever' } }]);
        manager.queueMining('Pirate', next!);
        expect(manager.get('Pirate')?.work?.finish.type).toBe('essence-exhausted');
        expect(started).toEqual(['craft-body-runes']);
        expect(status.task?.name).toBe('craft-body-runes');
        status.task = null;
        status.lastTask = { name: 'craft-body-runes', finishedAt: new Date().toISOString(), exitCode: 0, completion: 'essence-exhausted',
            proof: { runId: 'run:1', items: [1436], observed: 0, at: Date.now() } };
        await until(() => started.length === 2);
        expect(started[1]).toBe('mine-iron-bank');
        expect(manager.get('Pirate')?.index).toBe(1);
    } finally {
        await manager.pause('Pirate');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 16_000);

test('advances opted-in Runecraft steps on verified exhaustion while preserving the target and live task', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const level = { type: 'level', skill: 'Runecraft', level: 99 } as const;
    const timed = { type: 'minutes', minutes: 30 } as const;
    const cases = [
        { bot: 'Level', finish: level, enabled: true, advances: true },
        { bot: 'Timed', finish: timed, enabled: false, advances: true },
        { bot: 'Strict', finish: level, enabled: false, advances: false },
        { bot: 'Prerequisite', finish: level, enabled: true, prerequisite: true, advances: false },
        { bot: 'Unverified', finish: level, enabled: true, unverified: true, advances: false },
        { bot: 'Failed', finish: level, enabled: true, failed: true, advances: false },
    ];
    const fixtures = cases.map(spec => {
        const { bot, finish, prerequisite } = spec;
        const game = world(80, 99);
        game.skills.push({ name: 'Runecraft', level: 90, baseLevel: 90, experience: 569_937 });
        const status: ReturnType<PlanBackend['status']> = { bot, tasks: [], client: null, task: null };
        const started: string[] = [];
        const backend: PlanBackend = {
            status: () => status,
            async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
            async observe() { game.tick++; return game; },
            async start(name) {
                started.push(name);
                status.task = { name, startedAt: new Date().toISOString(), stopping: false };
                return `${bot}:${started.length}`;
            },
            async stop() { status.task = null; },
        };
        const steps = (enabled: boolean) => parseSteps([
            { task: 'craft-body-runes', finish,
                ...(enabled && { options: { finishOnEssenceExhausted: true } }),
                ...(prerequisite && { requirements: [{ type: 'level', skill: 'Runecraft', level: 95 }] }) },
            { task: 'pickpocket-men', finish: { type: 'forever' } },
        ]);
        return { ...spec, status, started, backend, steps };
    });
    const manager = createPlanManager(directory, async bot => fixtures.find(fixture => fixture.bot === bot)!.backend);
    try {
        for (const { bot, steps, enabled } of fixtures) manager.start(bot, steps(enabled));
        await until(() => fixtures.every(({ started }) => started.length === 1));
        expect(manager.get('Prerequisite')?.work).toMatchObject({ task: 'craft-body-runes', inserted: true });

        const timer = fixtures.find(({ bot }) => bot === 'Timed')!;
        await until(() => (manager.get(timer.bot)?.elapsedMs ?? 0) > 0);
        const before = manager.get(timer.bot)!;
        const activeTask = timer.status.task;
        manager.update(timer.bot, timer.steps(true), before.revision);
        await until(() => manager.get(timer.bot)?.work?.options?.finishOnEssenceExhausted === true);
        expect(timer.status.task).toBe(activeTask);
        expect(timer.started).toEqual(['craft-body-runes']);
        expect(manager.get(timer.bot)?.work?.finish).toEqual({ ...timed, anyOf: [{ type: 'essence-exhausted' }] });
        expect(manager.get(timer.bot)!.elapsedMs).toBeGreaterThanOrEqual(before.elapsedMs);

        for (const { bot, status, unverified, failed } of fixtures) {
            status.task = null;
            status.lastTask = { name: 'craft-body-runes', finishedAt: new Date().toISOString(), exitCode: failed ? 1 : 0,
                completion: 'essence-exhausted',
                ...(unverified ? {} : { proof: { runId: `${bot}:1`, items: [1436], observed: 0, at: Date.now() } }) };
        }
        await until(() => fixtures.every(({ bot, advances, started }) =>
            advances ? started.length === 2 : manager.get(bot)?.status === 'blocked'), 13_000);
        for (const { bot, finish, advances, started } of fixtures) {
            const saved = manager.get(bot)!;
            expect(saved.index).toBe(advances ? 1 : 0);
            expect(saved.steps[0]?.finish).toEqual(finish);
            expect(started).toEqual(advances ? ['craft-body-runes', 'pickpocket-men'] : ['craft-body-runes']);
        }
    } finally {
        await Promise.all(fixtures.map(({ bot }) => manager.pause(bot)));
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 26_000);

test('keeps the active child and credited time through plan edits and completed activity removal', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const game = world(80, 99, true);
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    let starts = 0;
    let stops = 0;
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return game; },
        async start(name) {
            expect(status.task).toBeNull();
            starts++;
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { stops++; status.task = null; },
    };
    const manager = createPlanManager(directory, async () => backend);
    const planSteps = (minutes?: number, follow = 'mine-iron-bank') => parseSteps([
        { task: 'cooks-assistant', finish: { type: 'complete' } },
        { task: 'pickpocket-men', finish: minutes === undefined ? { type: 'forever' } : { type: 'minutes', minutes } },
        ...(minutes === undefined ? [] : [{ task: follow, finish: { type: 'forever' } }]),
    ]);
    try {
        const firstRevision = manager.start('Bot', planSteps()).revision;
        await until(() => starts === 1);
        const originalTask = status.task;
        const original = manager.get('Bot')!;
        expect(original.index).toBe(1);
        expect(() => manager.update('Bot', planSteps(5), firstRevision)).toThrow(PlanEditConflict);
        expect(() => manager.update('Bot', planSteps().slice(1), original.revision)).toThrow(PlanEditConflict);

        const db = new Database(join(directory, 'activity-plans.sqlite'));
        db.exec("CREATE TRIGGER reject_plan_edit BEFORE INSERT ON activity_plan WHEN json_extract(new.data, '$.steps[1].finish.minutes') = 7 BEGIN SELECT RAISE(ABORT, 'Test save failure'); END");
        db.close();
        expect(() => manager.update('Bot', planSteps(7), original.revision)).toThrow('Test save failure');
        expect(manager.get('Bot')?.steps).toEqual(planSteps());

        const edited = manager.update('Bot', planSteps(5), original.revision);
        const revision = edited.revision;
        expect(edited.status).toBe('running');
        expect(() => manager.update('Bot', planSteps(6), original.revision)).toThrow(PlanEditConflict);
        await until(() => (manager.get('Bot')?.elapsedMs ?? 0) > 0);
        const elapsed = manager.get('Bot')!.elapsedMs;
        expect(manager.get('Bot')?.revision).toBe(revision);
        expect(status.task).toBe(originalTask);
        expect(stops).toBe(0);

        const futureEdit = manager.update('Bot', planSteps(5, 'mine-coal-bank'), revision);
        const futureRevision = futureEdit.revision;
        expect(futureEdit.elapsedMs).toBe(elapsed);
        await until(() => (manager.get('Bot')?.elapsedMs ?? 0) > elapsed);
        expect(manager.get('Bot')?.revision).toBe(futureRevision);
        expect(status.task).toBe(originalTask);
        const beforeRemoval = manager.get('Bot')!;
        const remaining = beforeRemoval.steps.slice(1);
        expect(() => manager.update('Bot', remaining, futureRevision, [1])).toThrow('Choose completed activities');
        expect(() => manager.update('Bot', remaining, futureRevision, [0, 0])).toThrow('Choose completed activities');
        const cleaned = manager.update('Bot', remaining, futureRevision, [0]);
        expect(cleaned).toMatchObject({ index: 0, steps: remaining, status: 'running',
            elapsedMs: beforeRemoval.elapsedMs, work: beforeRemoval.work });
        expect(cleaned.revision).not.toBe(futureRevision);
        await until(() => (manager.get('Bot')?.elapsedMs ?? 0) > beforeRemoval.elapsedMs);
        expect(manager.get('Bot')?.index).toBe(0);
        expect(status.task).toBe(originalTask);
        expect(starts).toBe(1);
        expect(stops).toBe(0);
    } finally {
        await manager.pause('Bot');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 20_000);

test('an edit during task launch restarts only after the old child stops when launch arguments change', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const game = world(80, 99, true);
    game.skills.push({ name: 'Mining', baseLevel: 15, level: 15, experience: 2411 });
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    const entering = Promise.withResolvers<void>();
    const ready = Promise.withResolvers<void>();
    const targets: Array<number | undefined> = [];
    let stops = 0;
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return game; },
        async start(name, _skill, target) {
            expect(status.task).toBeNull();
            targets.push(target);
            if (targets.length === 1) {
                entering.resolve();
                await ready.promise;
            }
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { stops++; status.task = null; },
    };
    const manager = createPlanManager(directory, async () => backend);
    const steps = (quantity: number) => parseSteps([{ task: 'mine-iron-bank', finish: { type: 'bank-stock', quantity } }]);
    try {
        const plan = manager.start('Bot', steps(10));
        await entering.promise;
        manager.update('Bot', steps(20), plan.revision);
        expect(targets).toEqual([10]);
        ready.resolve();
        await until(() => targets.length === 2);
        expect(targets).toEqual([10, 20]);
        expect(stops).toBe(1);
        expect(manager.get('Bot')?.work?.finish).toEqual({ type: 'bank-stock', quantity: 20 });
    } finally {
        ready.resolve();
        await manager.pause('Bot');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 15_000);

test.each([
    { label: 'banking option', steps: (edited: boolean) => parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'forever' }, options: { banking: edited } }]) },
    { label: 'melee targets', steps: (edited: boolean) => parseSteps([{ task: 'train-cows', finish: {
        type: 'melee-levels', levels: { Attack: edited ? 50 : 40, Hitpoints: 60 }, style: edited ? 'Defensive' : 'Balanced',
    } }]) },
])('editing active $label relaunches the child and persists through resume', async ({ steps }) => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const game = world(80, 99);
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    const launched: unknown[] = [];
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return game; },
        async start(name, _skill, _target, options, _release, meleeGoal) {
            expect(status.task).toBeNull();
            launched.push(meleeGoal ?? (options?.banking === true));
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { status.task = null; },
    };
    let manager = createPlanManager(directory, async () => backend);
    const expected = (edited: boolean) => {
        const { finish, options } = steps(edited)[0]!;
        return finish.type === 'melee-levels' ? finish : options?.banking === true;
    };
    try {
        manager.start('Bot', steps(false));
        await until(() => launched.length === 1);
        manager.update('Bot', steps(true), manager.get('Bot')!.revision);
        await until(() => launched.length === 2);
        expect(launched).toEqual([expected(false), expected(true)]);
        await manager.pause('Bot');
        manager.close();
        manager = createPlanManager(directory, async () => backend);
        expect(manager.get('Bot')?.steps).toEqual(steps(true));
        manager.resume('Bot');
        await until(() => launched.length === 3);
        expect(launched).toEqual([expected(false), expected(true), expected(true)]);
    } finally {
        await manager.pause('Bot');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 20_000);

test('keeps a running child on its release and launches the next step from the updated policy', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const game = world(1, 99);
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    const revisions: Array<string | undefined> = [];
    let stops = 0;
    let newPolicyChecks = 0;
    let release = { revision: 'a'.repeat(40), value: builtInPolicy };
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { game.tick++; return game; },
        async start(name, _skill, _target, _options, selected) {
            expect(status.task).toBeNull();
            revisions.push(selected?.revision);
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { stops++; status.task = null; },
    };
    const manager = createPlanManager(directory, async () => backend, {
        async load() { return release; },
        current: () => release.value,
    });
    try {
        manager.start('Bot', parseSteps([
            { task: 'pickpocket-men', finish: { type: 'level', skill: 'Thieving', level: 2 } },
            { task: 'pickpocket-men', finish: { type: 'forever' } },
        ]));
        await until(() => revisions.length === 1);
        const client = status.client;
        const task = status.task;
        const firstRevision = release.revision;
        release = { revision: 'b'.repeat(40), value: {
            ...builtInPolicy,
            evaluateFinish(...args: NonNullable<Parameters<typeof builtInPolicy.evaluateFinish>>) {
                newPolicyChecks++;
                return builtInPolicy.evaluateFinish(...args);
            },
        } };
        const updatedAtTick = game.tick;
        await until(() => game.tick > updatedAtTick);
        expect(status.task).toBe(task);
        expect(stops).toBe(0);
        expect(newPolicyChecks).toBe(0);
        game.skills.find(skill => skill.name === 'Thieving')!.baseLevel = 2;
        await until(() => revisions.length === 2);
        expect(revisions).toEqual([firstRevision, release.revision]);
        expect(status.client).toBe(client);
        expect(stops).toBe(1);
    } finally {
        await manager.pause('Bot');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 20_000);

test('edits legacy completed plans without restarting and rejects a persisted stale revision', () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const manager = createPlanManager(directory, async () => { throw new Error('Editing must not start a task.'); });
    try {
        const steps = parseSteps([{ task: 'cooks-assistant', finish: { type: 'complete' } }]);
        const db = new Database(join(directory, 'activity-plans.sqlite'));
        db.run('INSERT INTO activity_plan (bot, data) VALUES (?, ?)', ['Bot', JSON.stringify({
            bot: 'Bot', steps, index: 1, elapsedMs: 0, status: 'complete',
        })]);
        db.close();

        expect(manager.get('Bot')?.revision).toBe('legacy');
        const next = parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]);
        const updated = manager.update('Bot', [...steps, ...next], 'legacy');
        expect(updated).toMatchObject({ index: 1, status: 'paused', steps: [...steps, ...next] });
        expect(manager.active('Bot')).toBe(false);
        expect(manager.get('Bot')?.revision).toBe(updated.revision);
        expect(() => manager.update('Bot', steps, 'legacy')).toThrow(PlanEditConflict);
    } finally {
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the plan API clears the last row of a completed plan only on a worker that supports removal', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const manager = createPlanManager(directory, async () => { throw new Error('Removing a completed activity must not start a task.'); });
    try {
        const steps = parseSteps([{ task: 'cooks-assistant', finish: { type: 'complete' } }]);
        const db = new Database(join(directory, 'activity-plans.sqlite'));
        db.run('INSERT INTO activity_plan (bot, data) VALUES (?, ?)', ['Bot', JSON.stringify({
            bot: 'Bot', steps, index: 1, elapsedMs: 0, status: 'complete',
        })]);
        db.close();

        const { supportsCompletedRemoval: _capability, ...oldPlans } = manager;
        const runtime = {
            botProfile: async () => ({ name: 'Bot' }), botRoster: {}, plans: oldPlans, invalidateSnapshot: () => {},
            demo: { allowed: async () => true }, sessions: { authenticate: async () => undefined },
            isPlanEditConflict: (error: unknown) => error instanceof PlanEditConflict,
        } as unknown as DashboardWorkerApiRuntime;
        const request = (body?: object) => handleWorkerRequest(new Request('https://fleet.test/bots/activity?view=plan&bot=Bot',
            body && { method: 'POST', body: JSON.stringify(body) }), runtime);
        const edit = { action: 'update', steps: [], expectedRevision: 'legacy', removedCompletedIndexes: [0] };
        const response = await (await request()).json();
        expect(response.canRemoveCompleted).toBe(false);
        expect(response.catalog.find((entry: { id: string }) => entry.id === 'fish-sharks-cook')).toMatchObject({
            bankStockItem: 'cooked sharks', finishModes: ['minutes', 'level', 'bank-stock', 'forever'],
        });
        expect((await request(edit)).status).toBe(503);
        expect(manager.get('Bot')?.index).toBe(1);

        runtime.plans = manager;
        expect(await (await request()).json()).toMatchObject({ canRemoveCompleted: true });
        expect((await request({ ...edit, removedCompletedIndexes: [] })).status).toBe(400);
        const result = await request(edit);
        expect(result.status).toBe(200);
        expect(await result.json()).toMatchObject({ canRemoveCompleted: true, plan: { index: 0, status: 'complete', steps: [] } });
        expect(manager.get('Bot')).toMatchObject({ index: 0, status: 'complete', steps: [] });
        expect(manager.active('Bot')).toBe(false);
    } finally {
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('clears a running plan after its task stops and leaves no saved plan after restart', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const state = world(1, 10, true);
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    let stopFails = true;
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { state.tick++; return state; },
        async start(name) { status.task = { name, startedAt: new Date().toISOString(), stopping: false }; },
        async stop() {
            if (stopFails) throw new Error('Stop failed.');
            status.task = null;
        },
    };
    let manager = createPlanManager(directory, async () => backend);
    const runtime = {
        botProfile: async () => ({ name: 'Bot' }), botRoster: {}, plans: manager, invalidateSnapshot() {},
        demo: { allowed: async () => true }, sessions: { authenticate: async () => undefined },
        isPlanEditConflict: (error: unknown) => error instanceof PlanEditConflict,
    } as unknown as DashboardWorkerApiRuntime;
    const request = (body?: object) => handleWorkerRequest(new Request('https://fleet.test/bots/activity?view=plan&bot=bot',
        body && { method: 'POST', body: JSON.stringify(body) }), runtime);
    const steps = parseSteps([{ task: 'pickpocket-men', finish: { type: 'forever' } }]);
    try {
        expect(await (await request()).json()).toMatchObject({ canClearPlan: true, plan: null });
        const plan = manager.start('Bot', steps);
        await until(() => !!status.task);
        expect((await request({ action: 'clear', expectedRevision: 'stale' })).status).toBe(409);
        expect(status.task).not.toBeNull();
        expect((await request({ action: 'clear', expectedRevision: plan.revision })).status).toBe(409);
        expect(manager.get('Bot')).toMatchObject({ status: 'blocked', steps });

        stopFails = false;
        await backend.stop();
        const resumed = manager.resume('Bot');
        await until(() => !!status.task);
        const cleared = await request({ action: 'clear', expectedRevision: resumed.revision });
        expect(cleared.status).toBe(200);
        expect(await cleared.json()).toMatchObject({ bot: 'Bot', plan: null });
        expect(status.task).toBeNull();
        expect(status.client).not.toBeNull();
        manager.close();
        manager = createPlanManager(directory, async () => backend);
        manager.restore();
        expect(manager.get('Bot')).toBeNull();
        expect(manager.active('Bot')).toBe(false);
    } finally {
        stopFails = false;
        await manager.pause('Bot');
        manager.close();
        rmSync(directory, { recursive: true, force: true });
    }
}, 20_000);

test('mining site preference survives saved settings and reaches the launched task environment', () => {
    const [step] = parseSteps([{ task: 'mine-coal-bank', finish: { type: 'bank-stock', quantity: 4000 },
        options: { miningSite: 'Coal Trucks' } }]);
    expect(step?.options).toEqual({ miningSite: 'Coal Trucks' });
    expect(planCatalog.find(entry => entry.id === 'mine-coal-bank')?.options).toContainEqual({
        id: 'miningSite', type: 'choice', label: 'Mining site', choices: expect.arrayContaining(['Automatic', 'Coal Trucks']),
    });
    expect(builtInPolicy.taskEnvironment(undefined, 4000, step?.options)).toMatchObject({
        RS_ACTIVITY_MINING_SITE: 'Coal Trucks', RS_ACTIVITY_BANK_TARGET: '4000',
    });
    expect(parseSteps([{ task: 'mine-coal-bank', finish: { type: 'forever' }, options: { miningSite: 'Automatic' } }])[0]?.options).toBeUndefined();
    expect(() => parseSteps([{ task: 'mine-iron-bank', finish: { type: 'forever' }, options: { miningSite: 'Coal Trucks' } }])).toThrow('valid option value');
});

test('Mining prerequisites use banked copper then iron and preserve the requested coal site', () => {
    const [coal] = parseSteps([{ task: 'mine-coal-bank', options: { miningSite: 'Coal Trucks' },
        finish: { type: 'bank-stock', quantity: 50 } }]);
    const [quest] = parseSteps([{ task: 'knights-sword', finish: { type: 'complete' } }]);
    const state = world(1, 10);
    state.questJournal![7346] = 'not-started';
    const mining = { name: 'Mining', level: 31, baseLevel: 1, experience: 0 };
    state.skills.push(mining);
    expect(nextWork(quest!, state)).toMatchObject({ task: 'mine-copper-bank',
        finish: { type: 'level', skill: 'Mining', level: 10 }, inserted: true });
    expect(nextWork(coal!, state)).toMatchObject({ task: 'mine-copper-bank',
        finish: { type: 'level', skill: 'Mining', level: 15 } });
    mining.baseLevel = 15;
    expect(nextWork(coal!, state)).toMatchObject({ task: 'mine-iron-bank',
        finish: { type: 'level', skill: 'Mining', level: 30 } });
    expect(nextWork(coal!, state)?.options).toBeUndefined();
    mining.baseLevel = 30;
    expect(nextWork(coal!, state)).toMatchObject({ task: 'mine-coal-bank', inserted: false,
        options: { miningSite: 'Coal Trucks' }, finish: { type: 'bank-stock', quantity: 50 } });
});

test('Falador resolves only verified shortages, preserving bank targets and existing moulds', () => {
    const [cast, steel] = parseSteps(['make-cannonballs-falador', 'smelt-steel-falador'].map(task =>
        ({ task, finish: { type: 'bank-stock', quantity: 1000 } })));
    const state = world(1, 10);
    state.player!.worldX = 3012;
    state.player!.worldZ = 3355;
    state.inventory = [];
    state.bank = { isOpen: false, items: [] } as unknown as BotWorldState['bank'];
    const stock = (id: number, count = 1) => ({ id, count, slot: 0, name: String(id) });
    const smithing = { name: 'Smithing', level: 35, baseLevel: 1, experience: 0 };
    const mining = { name: 'Mining', level: 30, baseLevel: 1, experience: 0 };
    state.skills.push(mining, smithing);
    state.questJournal![7356] = 'not-started';
    // A stale closed bank observation must not send the bot off to train or quest.
    expect(nextWork(cast!, state)).toMatchObject({ task: cast!.task, inserted: false });
    state.bank.isOpen = true;
    state.bank.items = [stock(2, 1000)];
    expect(nextWork(cast!, state)).toBeNull();
    state.bank.items = [stock(2, 999), stock(2353)];
    expect(nextWork(cast!, state)).toMatchObject({ task: 'train-smithing', finish: { type: 'level', level: 35 } });
    expect(nextWork(steel!, state)).toMatchObject({ task: 'train-smithing', finish: { type: 'level', level: 30 } });
    const envFor = (step: NonNullable<typeof cast>) => builtInPolicy.taskEnvironment('Smithing', undefined, nextWork(step, state)?.options);
    expect(envFor(cast!)).toMatchObject({ RS_ACTIVITY_SMITHING_LEVEL: '35', RS_ACTIVITY_IRON_RESERVE: '0' });
    expect(envFor(steel!)).toMatchObject({ RS_ACTIVITY_SMITHING_LEVEL: '30', RS_ACTIVITY_IRON_RESERVE: '999' });
    state.bank.items = [stock(2, 995), stock(2353)];
    expect(envFor(cast!).RS_ACTIVITY_IRON_RESERVE).toBe('1');
    expect(builtInPolicy.taskEnvironment('Smithing')).toMatchObject({
        RS_ACTIVITY_SMITHING_LEVEL: '', RS_ACTIVITY_IRON_RESERVE: '',
    });
    state.bank.items = [stock(2, 999), stock(2353)];
    smithing.baseLevel = 35;
    expect(nextWork(cast!, state)).toMatchObject({ task: 'dwarf-cannon', inserted: true });
    state.questJournal![7356] = 'in-progress';
    expect(nextWork(cast!, state)?.task).toBe(cast!.task);
    state.questJournal![7356] = 'complete';
    expect(nextWork(cast!, state)?.task).toBe(cast!.task);
    state.questJournal![7356] = 'not-started';
    state.bank.items.push(stock(4));
    expect(nextWork(cast!, state)).toMatchObject({ task: cast!.task, finish: { type: 'bank-stock', quantity: 1000 } });
    state.bank.items = [stock(453, 2)];
    state.inventory = [{ ...stock(4), optionsWithIndex: [] }];
    expect(nextWork(cast!, state)).toMatchObject({ task: 'mine-copper-bank', finish: { level: 15 } });
    mining.baseLevel = 15;
    expect(nextWork(cast!, state)?.task).toBe(cast!.task);
    state.bank.items = [stock(440), stock(453)];
    expect(nextWork(cast!, state)).toMatchObject({ task: 'mine-iron-bank', finish: { level: 30 } });
    state.bank.items = [stock(440), stock(453, 2)];
    expect(nextWork(cast!, state)?.task).toBe(cast!.task);
});
