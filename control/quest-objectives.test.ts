import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createPlanManager, type PlanBackend } from './dashboard-plan-runner';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import type { BotWorldState } from '../sdk/types';
import { combineClaims, evaluateObjective, type Objective } from '../sdk/objectives';
import { planQuestPoints } from '../sdk/quest-route';
import { evaluateStep, nextWork, parseSteps } from './dashboard-plan';
import { activity, activityIds, type ActivityId } from './dashboard-task-catalog';
import { inspectQuestGoal, questPointRoute, questSources } from './quest-objectives';
import { nextActivityRequirement } from './activity-requirements';
import { failPointSource, reobserveReward, startRequirement } from './resolver-progress';
import { smithingXpForLevel } from './tasks/smithing-iron';

function world() {
    return {
        tick: 15, inGame: true, player: { name: 'Tester', hp: 99, worldX: 3222, worldZ: 3222, level: 0, isDead: false, lifeId: 1 },
        questPoints: 0, inventory: [], equipment: [], bank: { isOpen: false, items: [] },
        questJournal: Object.fromEntries(questSources.map(q => [q.journal, 'not-started'])),
        skills: ['Attack', 'Strength', 'Defence', 'Hitpoints', 'Mining', 'Smithing', 'Agility', 'Crafting',
            'Thieving', 'Ranged', 'Fletching', 'Woodcutting'].map((name, i) => ({
            name, level: i < 4 ? 99 : 1, baseLevel: i < 4 ? 99 : 1, experience: 0,
        })),
    } as unknown as BotWorldState;
}
const root = (task: ActivityId) => parseSteps([{ task, finish: { type: 'complete' } }])[0]!;
const dragon = root('dragon-slayer');
const coin = { itemId: 995, quantity: 2, location: 'available' } as const;

test('all and any inspect unknown stock and never charge a retained tool twice', () => {
    const s = world();
    const claim: Objective = { type: 'item', claim: coin };
    const level: Objective = { type: 'level', skill: 'Mining', level: 1 };
    expect(evaluateObjective({ type: 'any', goals: [claim, level] }, s).status).toBe('satisfied');
    const both: Objective = { type: 'all', goals: [claim, level, claim,
        { type: 'item', claim: { ...coin, use: 'consume' } }, { type: 'item', claim: { ...coin, use: 'reserve' } }] };
    expect(evaluateObjective(both, s).status).toBe('unknown');
    s.bank.isOpen = true;
    expect(evaluateObjective(both, s)).toEqual({ status: 'missing',
        unmet: [{ type: 'item', claim: { ...coin, quantity: 6 } }] });
    s.bank.items = [{ ...s.bank.items[0]!, id: 995, count: 6 }];
    expect(evaluateObjective(both, s).status).toBe('satisfied');
    expect(combineClaims([{ ...coin, use: 'consume' }, { ...coin, use: 'consume' }])[0]!.quantity).toBe(4);
});

test('quest stages, access and partner observations are explicit and travel checks plane', () => {
    const s = world();
    s.questJournal![7383] = 'in-progress';
    const goal: Objective = { type: 'all', goals: [{ type: 'quest', journal: 7383, stage: 'map' },
        { type: 'access', key: 'guild' }, { type: 'partner', key: 'trade' },
        { type: 'travel', x: 3223, z: 3222, plane: 0, tolerance: 1 }] };
    const observations = { stages: { 7383: 'map' }, access: { guild: true }, partner: { trade: true } };
    expect(evaluateObjective(goal, s).status).toBe('unknown');
    expect(evaluateObjective(goal, s, observations).status).toBe('satisfied');
    s.player!.level = 1;
    expect(evaluateObjective(goal, s, observations).status).toBe('missing');
});

test('each registered quest has the points from its game reward and one journal', () => {
    const read = (file: string) => readFileSync(new URL('../server/content/' + file, import.meta.url), 'utf8');
    const components = read('pack/interface.pack'), constants = read('scripts/general/configs/quest.constant');
    expect(questSources.map(q => q.task).sort()).toEqual(activityIds.filter(task => activity(task).journal).sort());
    for (const { journal, points } of questSources) {
        const id = components.match(new RegExp('^' + journal + '=questlist:(\\w+)', 'm'))![1]!;
        const key = id === 'fortress' ? 'blackknight' : id;
        expect(constants).toContain('^' + key + '_questpoints = ' + points);
    }
});

test.each([7350, 8115, 7354])('stocked quest journal %i requires explicit selection', selected => {
    const state = world();
    for (const {journal} of questSources) if (journal !== selected) state.questJournal![journal] = 'complete';
    expect(() => questPointRoute(state, 1)).toThrow('Currently eligible total 0');
});

test('Fleet Desk earns 32 points once, excluding completed, inaccessible and partner quests', () => {
    const s = world();
    s.questJournal![7368] = 'complete';
    s.questPoints = 6;
    const used = new Set<ActivityId>();
    while (s.questPoints < 32) {
        const work = nextWork(dragon, s)!;
        const quest = questSources.find(q => q.task === work.task)!;
        expect(work.pointRoute?.before).toBe(s.questPoints);
        expect(work.inserted).toBe(true);
        expect(used.has(work.task)).toBe(false);
        expect(['dragon-slayer', 'merlins-crystal', 'shield-of-arrav', 'lost-city', 'regicide']).not.toContain(work.task);
        used.add(work.task);
        s.questPoints += quest.points;
        s.questJournal![quest.journal] = 'complete';
    }
    expect(nextWork(dragon, s)).toMatchObject({ task: 'dragon-slayer', inserted: false });
    s.questJournal![7383] = 'complete';
    expect(nextWork(dragon, s)).toBeNull();
});

test('saved reward waits for live points, then resumes the parent without awarding twice', () => {
    const s = world();
    s.questPoints = 31;
    const work = nextWork(dragon, s)!;
    const progress = JSON.parse(JSON.stringify(startRequirement(dragon, work)));
    s.questJournal![activity(work.task).journal!] = 'complete';
    expect(() => reobserveReward(progress, s)).toThrow('Waiting for the quest point reward');
    s.questPoints = 32;
    reobserveReward(progress, s);
    expect(progress.verified).toEqual({ task: work.task, tick: s.tick, points: 32 });
    expect(progress.pendingReward).toBeUndefined();
    expect(nextWork(dragon, s)).toMatchObject({ task: 'dragon-slayer', inserted: false });
});

test('an unstarted failed option is skipped after restart, an active stage stays with its controller', () => {
    const s = world();
    s.questPoints = 31;
    const work = nextWork(dragon, s)!;
    const progress = startRequirement(dragon, work);
    s.questJournal![activity(work.task).journal!] = 'in-progress';
    expect(failPointSource(progress, work, s, 'interrupted')).toBe(false);
    s.questPoints = 32;
    const resume = reobserveReward(JSON.parse(JSON.stringify(progress)), s);
    expect(evaluateStep(dragon, s, 0, undefined, [], resume)).toMatchObject({ work: { task: work.task, inserted: true } });
    s.questPoints = 31;
    s.questJournal![activity(work.task).journal!] = 'not-started';
    expect(failPointSource(progress, work, s, 'unavailable')).toBe(true);
    const restored: typeof progress = JSON.parse(JSON.stringify(progress));
    const decision = evaluateStep(dragon, s, 0, undefined, restored.failed.map(f => f.task));
    expect('work' in decision && decision.work.task !== work.task).toBe(true);
    expect(() => evaluateStep(dragon, s, 0, undefined, activityIds)).toThrow('Currently eligible total 31');
});

test('costed choices account for travel, work, funds, risk and restricted sources', () => {
    const s = world();
    const rewards = questSources.filter(q => ['romeo-and-juliet', 'goblin-diplomacy', 'merlins-crystal'].includes(q.task));
    const costs = new Map([
        ['romeo-and-juliet' as const, { work: 5, travel: 2, coins: 0, risk: 0 }],
        ['goblin-diplomacy' as const, { work: 1, travel: 1, coins: 1, risk: 1 }],
        ['merlins-crystal' as const, { work: 1, travel: 0, coins: 0, risk: 0 }],
    ]);
    const blocked = new Map<ActivityId, string>([['merlins-crystal', 'access']]);
    expect(planQuestPoints(rewards, s, 5, { costs, blocked }).tasks).toEqual(['goblin-diplomacy']);
    const route = planQuestPoints(rewards, s, 5, { costs, blocked, weights: { work: 1, travel: 1, coins: 1, risk: 6 } });
    expect(route.tasks).toEqual(['romeo-and-juliet']);
    expect(route.rejected.get('merlins-crystal')).toBe('access');
});

test('a Knight’s Sword reward can reduce the forecast once, never the live skill test', () => {
    const s = world();
    s.skills.find(v => v.name === 'Mining')!.baseLevel = 10;
    expect(questPointRoute(s, 1, { smithingXpNeeded: smithingXpForLevel(35) }).remainingSmithingXp).toBe(0);
    const smithingXpNeeded = smithingXpForLevel(50);
    const plan = questPointRoute(s, 1, { smithingXpNeeded });
    expect(plan.tasks).toEqual(['knights-sword']);
    expect(plan.remainingSmithingXp).toBe(smithingXpNeeded - 12725);
    expect(evaluateObjective({ type: 'level', skill: 'Smithing', level: 35 }, s).status).toBe('missing');
    s.questJournal![7346] = 'complete';
    s.questPoints = 1;
    expect(questPointRoute(s, 2, { smithingXpNeeded }).smithingXp).toBe(0);
});

test('Regicide advances through live journals and Heroes explicitly requires an independent partner', () => {
    const s = world();
    for (const skill of s.skills) skill.baseLevel = 99;
    for (const task of ['plague-city', 'biohazard', 'underground-pass', 'regicide'] as const) {
        expect(nextWork(root('regicide'), s)?.task).toBe(task);
        s.questJournal![activity(task).journal!] = 'complete';
    }
    expect(nextWork(root('regicide'), s)).toBeNull();
    s.questJournal![7363] = 'not-started';
    const hero = inspectQuestGoal('heroes-quest', s);
    expect(hero.blockers).toContain('Missing partner for heroes-quest');
    expect(hero.unmet).toContainEqual({ type: 'points', points: 55 });
    expect(hero.unmet).toContainEqual({ type: 'quest', journal: 7383 });
});

test('Fleet Desk reloads the saved parent and observes reward progress before selecting work', async () => {
    const s = world();
    s.questPoints = 31;
    const path = mkdtempSync(join(process.cwd(), '.plan-test-'));
    const started: ActivityId[] = [];
    const status: ReturnType<PlanBackend['status']> = { bot: 'Bot', tasks: [], client: null, task: null };
    const backend: PlanBackend = {
        status: () => status,
        async prepare() { status.client = { startedAt: new Date().toISOString(), stopping: false }; },
        async observe() { s.tick++; return s; },
        async start(name) {
            started.push(name);
            status.task = { name, startedAt: new Date().toISOString(), stopping: false };
        },
        async stop() { status.task = null; },
    };
    let manager = createPlanManager(path, async () => backend);
    try {
        manager.start('Bot', [dragon]);
        while (!started.length) await Bun.sleep(30);
        const task = started[0]!;
        expect(manager.get('Bot')?.resolution?.pendingReward).toEqual({ task, before: 31, target: 32 });
        await manager.pause('Bot');
        manager.close();
        s.questJournal![activity(task).journal!] = 'complete';
        manager = createPlanManager(path, async () => backend);
        manager.restore();
        manager.resume('Bot');
        while (!manager.get('Bot')?.evidenceWait?.includes('quest point reward')) await Bun.sleep(30);
        expect(started).toEqual([task]);
        s.questPoints = 32;
        while (started.length < 2) await Bun.sleep(30);
        expect(started).toEqual([task, 'dragon-slayer']);
        expect(manager.get('Bot')?.resolution?.verified).toMatchObject({ task, points: 32 });
    } finally {
        await manager.pause('Bot');
        manager.close();
        rmSync(path, { recursive: true, force: true });
    }
}, 30_000);

test('Heroes checks the partner before work and carries the gang selection into Shield of Arrav', () => {
    const s = world();
    const step = root('heroes-quest');
    expect(() => nextWork(step, s)).toThrow('opposite-gang partner');
    step.options = { arravPartner: 'tEsTeR' };
    expect(() => nextWork(step, s)).toThrow('opposite-gang partner');
    step.options = { arravPartner: 'Partner', arravBlackArm: true };
    expect(nextWork(step, s)).toMatchObject({ task: 'shield-of-arrav', options: step.options, inserted: true });
    for (const journal of [7345, 7367, 7368, 7383]) s.questJournal![journal] = 'complete';
    s.questPoints = 54;
    expect(nextWork(step, s)?.pointRoute).toMatchObject({ target: 55, before: 54 });
    s.questPoints = 55;
    expect(nextWork(step, s)).toMatchObject({ task: 'heroes-quest', inserted: false });
    s.questJournal![7363] = 'in-progress';
    delete step.options;
    expect(nextWork(step, s)).toMatchObject({ task: 'heroes-quest', inserted: false });
    s.questJournal![7363] = 'complete';
    expect(nextWork(step, s)).toBeNull();
});

test('two Fleet Desk workers on different gateways exchange only opposite-gang observations', async () => {
    const { taskEnvironment } = await import('./dashboard-task-policy');
    const { openHeroesPartner } = await import('./tasks/quests/heroes-quest/gang-partner-sync');
    const local = (name: string, partner: string, role: 'black-arm' | 'phoenix') => {
        const s = world();
        Object.assign(s.player!, { name });
        const ctx = { sdk: { getState: () => s } } as unknown as Parameters<typeof openHeroesPartner>[0];
        const options = taskEnvironment(undefined, undefined, { arravPartner: partner });
        const link = openHeroesPartner(ctx, role, { ...options, BOT_USERNAME: name, SERVER: 'local-game',
            GATEWAY_URL: 'local-' + name });
        return { link, s: s as Parameters<typeof link.publish>[0] };
    };
    const a = local('First', 'Second', 'phoenix');
    const b = local('Second', 'First', 'black-arm');
    b.link.publish(b.s, 'cupboard-ready', 'b');
    expect(a.link.read()?.signal).toBe('cupboard-ready');
    a.link.publish(a.s, 'phoenix-ready', 'a', 'b');
    expect(b.link.read('b')?.signal).toBe('phoenix-ready');
    expect(b.link.read('other')).toBeUndefined();
    const mismatch = local('Second', 'First', 'phoenix');
    mismatch.link.publish(mismatch.s, 'phoenix-ready', 'c');
    expect(() => a.link.read()).toThrow('opposite gang');
    expect(() => local('First', 'First', 'phoenix')).toThrow('distinct account');
});

test('nested alternatives cannot reuse reserved stock or spend both alternatives', () => {
    const s = world();
    s.bank = { ...s.bank, isOpen: true, items: [{ ...s.bank.items[0]!, id: 995, count: 2 }] };
    const spend: Objective = { type: 'item', claim: { ...coin, use: 'consume' } };
    const reserve: Objective = { type: 'item', claim: { ...coin, use: 'reserve' } };
    const goal: Objective = { type: 'all', goals: [reserve, { type: 'any', goals: [
        spend, { type: 'level', skill: 'Mining', level: 2 },
    ] }] };
    expect(evaluateObjective(goal, s)).toEqual({ status: 'missing',
        unmet: [{ type: 'item', claim: { ...coin, quantity: 4 } }] });
    s.skills.find(entry => entry.name === 'Mining')!.baseLevel = 2;
    expect(evaluateObjective(goal, s).status).toBe('satisfied');
});

test('Fleet Desk ranks Smithing XP before redundant training and waits for the actual award', () => {
    const s = world();
    s.questPoints = 31;
    s.skills.find(v => v.name === 'Mining')!.baseLevel = 10;
    const step = parseSteps([{ task: 'dragon-slayer', finish: { type: 'complete' },
        requirements: [{ type: 'level', skill: 'Smithing', level: 35 }] }])[0]!;
    const next = nextWork(step, s)!;
    expect(next.task).toBe('knights-sword');
    expect(next.pointRoute?.forecast).toMatchObject({
        smithingXpNeeded: smithingXpForLevel(35), remainingSmithingXp: 0,
        rejected: { 'shield-of-arrav': 'unknown prerequisite' },
    });
    s.questJournal![7346] = 'complete';
    s.questPoints = 32;
    expect(nextWork(step, s)?.task).toBe('train-smithing');
    const skill = s.skills.find(v => v.name === 'Smithing')!;
    skill.baseLevel = 35;
    skill.experience = 12725;
    expect(nextWork(step, s)?.task).toBe('dragon-slayer');
});

test('a banked ship kit or unknown bank does not trigger speculative Smithing training', () => {
    const s = world();
    s.questPoints = 31;
    s.skills.find(v => v.name === 'Mining')!.baseLevel = 10;
    expect(nextWork(dragon, s)?.pointRoute?.forecast?.smithingXpNeeded).toBe(0);
    s.bank.isOpen = true;
    expect(nextWork(dragon, s)?.task).toBe('knights-sword');
    s.bank.items = [{ ...s.bank.items[0]!, id: 1539, count: 12 }];
    expect(nextWork(dragon, s)?.pointRoute?.forecast?.smithingXpNeeded).toBe(0);
});

test('reload, death and a delayed Smithing award cannot authorize a second provider', () => {
    const s = world();
    s.questPoints = 31;
    s.skills.find(v => v.name === 'Mining')!.baseLevel = 10;
    s.bank.isOpen = true;
    const work = nextWork(dragon, s)!;
    let saved = startRequirement(dragon, work);
    expect(saved.pendingReward?.smithingBefore).toBe(0);
    s.questJournal![7346] = 'in-progress';
    const resumed = evaluateStep(dragon, s, 0, undefined, [], reobserveReward(saved, s));
    if (!('work' in resumed)) throw new Error('Missing quest resume');
    saved = JSON.parse(JSON.stringify(startRequirement(dragon, resumed.work, saved)));
    s.questJournal![7346] = 'complete';
    s.questPoints = 32;
    s.inGame = false;
    expect(() => reobserveReward(saved, s)).toThrow('living player');
    s.inGame = true;
    s.player!.isDead = true;
    expect(() => reobserveReward(saved, s)).toThrow('living player');
    s.player!.isDead = false;
    s.player!.lifeId++;
    expect(() => reobserveReward(saved, s)).toThrow('Waiting for the Smithing reward');
    expect(saved.pendingReward).toBeDefined();
    s.skills.find(v => v.name === 'Smithing')!.experience = 12725;
    reobserveReward(saved, s);
    expect(saved.pendingReward).toBeUndefined();
    expect(saved.verified?.task).toBe('knights-sword');
    expect(nextWork(dragon, s)?.task).toBe('dragon-slayer');
});

test('a depleted quest pool unlocks an eligible point source through the registered Mining trainer', () => {
    const s = world();
    s.questPoints = 31;
    const failed = activityIds.filter(id => id !== 'knights-sword' && id !== 'mine-copper-bank');
    expect(() => nextActivityRequirement([], s, { root: 'dragon-slayer', failed,
        available: id => id === 'knights-sword' })).toThrow('Currently eligible total 31');
    expect(evaluateStep(dragon, s, 0, undefined, failed)).toMatchObject({ work: {
        task: 'mine-copper-bank', inserted: true, finish: { type: 'level', skill: 'Mining', level: 10 },
    } });
    s.skills.find(v => v.name === 'Mining')!.baseLevel = 10;
    expect(evaluateStep(dragon, s, 0, undefined, failed)).toMatchObject({ work: { task: 'knights-sword' } });
    s.questJournal![7346] = 'complete';
    s.questPoints = 32;
    expect(nextWork(dragon, s)?.task).toBe('dragon-slayer');
});

test('Heroes reaches the 55-point entry handoff from zero with one unavailable quest', () => {
    const s = world();
    const goal = root('heroes-quest');
    goal.options = { arravPartner: 'Partner', arravBlackArm: true };
    const done = new Set<ActivityId>();
    for (let i = 0; i < 50; i++) {
        const decision = evaluateStep(goal, s, 0, undefined, ['sheep-shearer']);
        if (!('work' in decision)) throw new Error('Premature completion');
        const work = decision.work;
        expect(work.task).not.toBe('sheep-shearer');
        if (work.task === 'heroes-quest') {
            expect(s.questPoints).toBeGreaterThanOrEqual(55);
            for (const required of ['shield-of-arrav', 'dragon-slayer', 'lost-city', 'merlins-crystal'] as const) {
                expect(done.has(required)).toBe(true);
            }
            expect(work.options?.arravPartner).toBe('Partner');
            return;
        }
        const finish = work.finish;
        if (finish.type === 'level') {
            const skill = s.skills.find(v => v.name === finish.skill)!;
            expect(skill.baseLevel).toBeLessThan(finish.level);
            skill.baseLevel = skill.level = finish.level;
        } else {
            const reward = questSources.find(source => source.task === work.task)!;
            expect(done.has(work.task)).toBe(false);
            if (work.task === 'dragon-slayer') expect(s.questPoints).toBeGreaterThanOrEqual(32);
            done.add(work.task);
            s.questJournal![reward.journal] = 'complete';
            s.questPoints! += reward.points;
        }
    }
    throw new Error('No Heroes handoff');
});
