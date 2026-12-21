import { expect, test } from 'bun:test';
import { createPlanReadings } from './dashboard-plan-readings';

const catalog = [{ id:'logs', bankStockIds:[1515] }, { id:'train-magic' }];
const logs = { task:'logs', finish:{ type:'bank-stock', quantity:1000 } };
const timed = { task:'logs', finish:{ type:'minutes', minutes:10 } };
const magic = { task:'train-magic', finish:{ type:'level', skill:'Magic', level:99 } };
const data = (revision:string, steps:object[] = [timed]) => ({ catalog, plan:{ revision, index:0, steps } });
const turn = () => new Promise(resolve => setTimeout(resolve, 0));

test('overlapping fleet reads share one request per account, including queued bank goals', async () => {
    const calls:string[] = [];
    const cache = createPlanReadings(async (path:string) => {
        const params = new URL(path, 'https://fixture.invalid').searchParams;
        const bot = params.get('bot'), view = params.get('view');
        calls.push(bot + '/' + view);
        if (view === 'plan') return bot === 'A Pirate' ? data('logs',[timed,logs]) : data('magic',[magic]);
        return view === 'bank' ? {bank:{items:[]}} : {items:[]};
    }, () => {});
    cache.preload(['A Pirate','Scout']);
    cache.preload(['Scout','A Pirate']);
    await turn();
    expect(calls.sort()).toEqual(['A Pirate/bank','A Pirate/plan','Scout/bank','Scout/equipment','Scout/inventory','Scout/plan']);
    expect(cache.get('A Pirate').bank.items).toEqual([]);
    expect(cache.get('Scout').gear.items).toEqual([]);
});

test('a failed background request keeps the last reading and the next refresh recovers', async () => {
    let version = 0;
    const cache = createPlanReadings(async () => {
        if (++version === 2) throw Error('Offline');
        return data(String(version));
    }, () => {});
    await cache.refresh('A');
    const first = cache.get('A');
    await cache.refresh('A');
    expect(cache.get('A')).toBe(first);
    await cache.refresh('A');
    expect(cache.get('A').data.plan.revision).toBe('3');
});

test('late reads cannot revert a successful save, a clear, removal or sign-out', async () => {
    const pending:Array<(value:object) => void> = [];
    const cache = createPlanReadings(() => new Promise(resolve => pending.push(resolve)), () => {});
    cache.preload(['A']);
    pending.shift()!(data('initial'));
    await turn();
    cache.preload(['A']);
    cache.saved('A', data('saved').plan);
    expect(cache.get('A').data.plan.revision).toBe('saved');
    pending.shift()!(data('old'));
    await turn();
    expect(cache.get('A').data.plan.revision).toBe('saved');
    cache.saved('A', undefined);
    pending.shift()!(data('saved'));
    await turn();
    expect(cache.get('A').data.plan).toBeUndefined();
    cache.preload([]);
    pending.shift()!(data('late'));
    await turn();
    expect(cache.get('A')).toBeUndefined();
});

test('identical reads leave the panel alone, same-revision progress changes still repaint', async () => {
    let xp = 100, paints = 0;
    const cache = createPlanReadings(async () => ({...data('same'), observed:{experience:{Magic:xp}}}),
        () => { paints++; });
    await cache.refresh('A');
    await cache.refresh('A');
    expect(paints).toBe(1);
    xp++;
    await cache.refresh('A');
    expect(paints).toBe(2);
    expect(cache.get('A').data.observed.experience.Magic).toBe(101);
});
