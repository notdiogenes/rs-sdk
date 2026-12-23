import { expect, test } from 'bun:test';
import { controllerProgression } from './controller-progression';
import { artisanProgression } from './artisan-progression';
import { planCatalog } from './dashboard-task-catalog';
import { planMilestones, queueChildren } from './dashboard-plan-stages';
import { explainGoals } from './dashboard-goal-work';
import { renderPlan } from './dashboard-roster-plan';

const task = 'fletch-yew-strung-longbow-bank';
const finish = { type: 'level', skill: 'Fletching', level: 99 } as const;
const step = { task, finish };
const target = { ...finish, level: 70 };
const work = { task: 'train-fletching', inserted: true, finish: target };
const observed = { levels: { Fletching: 26, Woodcutting: 53 }, experience: { Fletching: 5750, Woodcutting: 40625 } };
const history = { 0: { cursor: { run: 'one' }, rows: [{ task: work.task, target, title: 'Train Fletching', state: 'Running' }] } };

function groups(status: string, reading = {}) {
    const data = { catalog: planCatalog, observed, progression:controllerProgression([step],observed), plan: { status, steps: [step], index: 0, work, history } };
    return explainGoals(planMilestones(data, reading), data, reading);
}

test('the blocked yew goal shows actual unlocks, conditional logging and the authored finish once', () => {
    const stages = groups('blocked');
    const [prep, wood, bows] = stages[0].children;
    expect(stages).toHaveLength(1);
    expect(prep.status).toBe('Blocked');
    expect(prep.children.map((r: { image: number }) => r.image)).toEqual([56, 60, 58, 64, 62]);
    expect(prep.children[0].detail).toBe('Fletching 26 → 35');
    expect(prep.children.at(-1).detail).toBe('Fletching 55 → 70');
    expect(wood).toMatchObject({ status: 'Conditional', children: [{ detail: 'Woodcutting 53 → 60' }] });
    expect(bows).toMatchObject({ title: 'String and bank yew longbows', detail: 'Fletching 70 → 99' });
    const html = renderPlan({ groups: stages, open: new Set(['active-0']), selection: 'active-0/level:Fletching:70/cut-56' }, {}, {});
    expect(html).toContain('Knife + oak logs');
    expect(html).not.toContain('Woodcutting 99');
});

test('a live batch attaches its receipt to the recipe and preserves the route', () => {
    const phase = 'Make oak longbows';
    const audit = { run: { id: 'one' }, evidence: [{ id: 41, at: 1, data: {
        kind: 'task-event', name: 'fleet-activity', label: phase, explanation: { purpose: 'Use the logs in the backpack.' },
    } }] };
    const prep = groups('running', { phase, audit })[0].children[0];
    expect(prep.children).toHaveLength(5);
    expect(prep.children[0]).toMatchObject({ title: phase, status: 'Running', event: 41, run: 'one' });
});

test('explicit Woodcutting 99 continues on willows, fixed yew stays on yew, and queued levels have no live state', () => {
    const levels = observed.levels;
    expect(artisanProgression('train-woodcutting', 99, levels)?.rows).toMatchObject([
        { title: 'Chop willow logs', detail: 'Woodcutting 53 → 99' },
    ]);
    expect(artisanProgression('chop-yew-drop', 99, levels)?.rows).toMatchObject([
        { title: 'Chop yew logs', detail: 'Woodcutting 60 → 99' },
    ]);
    const data = { catalog: planCatalog, observed, progression:controllerProgression([step],observed), plan: { steps: [step], index: -1, status: 'paused' } };
    const rows = queueChildren(data, step, planCatalog.find(m => m.id === task), []);
    expect(JSON.stringify(rows)).not.toMatch(/Running|Blocked|Paused|NaN/);
    expect(rows.at(-1).image).toBe(855);
});
