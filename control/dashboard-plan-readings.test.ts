import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { createPlanReadings } from './dashboard-plan-readings.js';
import { readingBatch, readingVersion } from './dashboard-reading-batch.js';

const names = ['A Vagrant','A Bohemian','A Wayfarer','A Pirate'];
const catalog = [{id:'train-magic'},{id:'logs',bankStockIds:[1515]}];
const plan = (revision:string) => ({revision,index:0,steps:[{task:'logs',finish:{type:'bank-stock',quantity:1000}}]});
const turn = () => new Promise(resolve => setTimeout(resolve,0));

function fixture() {
    let clock = 1000, hidden = false, offline = false, catalogRevision = 1;
    const readings = new Map(names.map(name => [name,{data:{plan:plan('one'), observed:{experience:{Magic:100}}},
        bank:{items:[{id:1515,count:10}]},pack:{items:[]},gear:{items:[]}}]));
    const calls:URLSearchParams[] = [], paints:string[] = [];
    const request = async (path:string) => {
        const query = new URL(path,'https://fixture.invalid').searchParams;
        calls.push(query);
        if (offline) throw Error('Offline');
        const scope = query.get('scope');
        const list = scope === 'plans' ? catalog : {stackable:[]};
        const catalogVersion = scope + ':' + catalogRevision;
        const shared = scope === 'plans' ? {skills:[]} : {canUseItemCommands:true};
        const batch = await readingBatch(query.getAll('bot'),JSON.parse(query.get('known') || '{}'),async (name:string) => readings.get(name));
        return {...batch,catalogVersion,sharedVersion:scope,
            ...(query.get('catalog') !== catalogVersion && {catalog:list}),
            ...(query.get('shared') !== scope && {shared})};
    };
    const cache = createPlanReadings(request,(name:string) => paints.push(name),() => hidden,() => clock);
    return {cache,calls,paints,readings,request,advance:(ms:number) => clock+=ms,
        setHidden:(value:boolean) => hidden=value,setOffline:(value:boolean) => offline=value,
        updateCatalog:() => catalogRevision++};
}

test('one plan batch and one item batch warm the whole roster, even with overlapping preloads', async () => {
    const f = fixture();
    await Promise.all([f.cache.preload(names),f.cache.preload([...names].reverse())]);
    await turn();
    assert.equal(f.calls.length,2);
    assert.deepEqual(f.calls[0]!.getAll('bot'),names);
    assert.equal(f.calls[1]!.get('scope'),'items');
    for (const name of names) assert.equal(f.cache.get(name).data.plan.revision,'one');
    const items = f.cache.peekItems(names);
    assert.ok(items);
    assert.equal(items.rows.length,4);
    await f.cache.readItems(names);
    assert.equal(f.calls.length,2);
});

test('known metadata and unchanged accounts are omitted, same revision XP updates repaint only that bot', async () => {
    const f = fixture();
    await f.cache.preload(names); await turn();
    f.paints.length=0;
    f.readings.get(names[0]!)!.data.observed.experience.Magic++;
    f.advance(15000);
    await f.cache.preload(names); await turn();
    assert.deepEqual(f.paints,[names[0]]);
    assert.equal(f.calls.at(-1)!.get('catalog'),'plans:1');
    assert.equal(Object.keys(JSON.parse(f.calls.at(-1)!.get('known')!)).length,4);
    f.paints.length=0;
    f.updateCatalog();
    await f.cache.preload(names,true); await turn();
    assert.equal(f.paints.length,4);
});

test('hidden tabs make no background reads and stale plans survive transient failures', async () => {
    const f = fixture();
    await f.cache.preload(names); await turn();
    const before = f.cache.get(names[0]);
    f.advance(60000);
    f.setHidden(true);
    await f.cache.preload(names);
    assert.equal(f.calls.length,2);
    f.setHidden(false); f.setOffline(true);
    await f.cache.preload(names); await turn();
    assert.equal(f.cache.get(names[0]),before);
    f.setOffline(false);
    await f.cache.preload(names,true); await turn();
    assert.equal(f.cache.get(names[0]).data.plan.revision,'one');
});

test('batch isolates failed and missing bots from unchanged bots', async () => {
    const read = async (name:string) => {
        if (name === 'A Pirate') throw Error('Offline');
        if (name === 'A Wayfarer') return null;
        return {plan:plan(name)};
    };
    const before = await readingBatch(names,{},read);
    assert.deepEqual(Object.keys(before.rows).sort(),['A Bohemian','A Vagrant']);
    const after = await readingBatch(names,before.versions,read);
    assert.deepEqual(Object.keys(after.rows),[]);
    assert.deepEqual(Object.keys(after.versions).sort(),['A Bohemian','A Vagrant']);
});

test('explicit refreshes during a pending read share one fresh result', async () => {
    const f = fixture();
    const name = names[0]!;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const cache = createPlanReadings(async (path: string) => {
        const reply = structuredClone(await f.request(path));
        await gate;
        return reply;
    }, () => {});
    const stale = cache.refresh(name);
    await turn();
    f.readings.get(name)!.data.plan = plan('fresh');
    const first = cache.refresh(name);
    const second = cache.refresh(name);
    release();
    await Promise.all([stale, first, second]);
    assert.equal(cache.get(name).data.plan.revision, 'fresh');
    assert.equal(f.calls.length, 2);
});

test('accepted saves and sign-out cannot be reversed by earlier reads', async () => {
    const f = fixture();
    let hold = false;
    let release: (() => void) | undefined;
    const cache = createPlanReadings(async (path:string) => {
        const data = await f.request(path);
        if (hold && new URL(path,'https://fixture.invalid').searchParams.get('scope')==='plans') {
            hold = false;
            await new Promise<void>(resolve => release=resolve);
        }
        return data;
    },()=>{});
    await cache.preload(names); await turn();
    hold = true;
    const pending = cache.preload(names,true);
    await turn();
    f.readings.get(names[0]!)!.data.plan = plan('accepted');
    cache.saved(names[0],plan('accepted'));
    assert.equal(cache.get(names[0]).data.plan.revision,'accepted');
    release!(); await pending; await turn();
    assert.equal(cache.get(names[0]).data.plan.revision,'accepted');
    hold = true;
    const signingOut = cache.preload(names,true);
    await turn();
    await cache.preload([]);
    release!(); await signingOut; await turn();
    assert.equal(cache.get(names[0]),undefined);
    assert.equal(cache.peekItems(names),undefined);
});

test('item refresh forces a single batch, mutation invalidation and removal discard known versions', async () => {
    const f = fixture();
    await f.cache.preload(names); await turn();
    await f.cache.readItems(names,true);
    assert.equal(f.calls.length,3);
    f.cache.invalidateItems();
    await f.cache.readItems(names);
    assert.deepEqual(JSON.parse(f.calls.at(-1)!.get('known')!),{});
    await f.cache.preload(names.slice(1)); await turn();
    assert.equal(f.cache.get(names[0]),undefined);
    assert.equal(f.cache.peekItems(names),undefined);
});

test('warm reads resolve without network latency and new reads remain batched at larger roster sizes', async () => {
    const f = fixture();
    await f.cache.preload(names); await turn();
    let reads = f.calls.length;
    for (let i=0;i<100;i++) {
        assert.ok(f.cache.get(names[i%names.length]));
        assert.ok(f.cache.peekItems(names));
        await f.cache.readItems(names);
    }
    assert.equal(f.calls.length,reads);
    const large = Array.from({length:80},(_,i)=>'Bot '+i);
    for (const name of large) f.readings.set(name,f.readings.get(names[0]!)!);
    await f.cache.preload(large); await turn();
    assert.equal(f.calls.length,reads+2);
    assert.equal(f.calls.at(-1)!.getAll('bot').length,80);
    assert.equal(readingVersion({x:1}),readingVersion({x:1}));
});

test('cold selected plan arrives before the rest of the fleet and catalog is reused', async () => {
    const f = fixture();
    await f.cache.preload(names,false,names[0]); await turn();
    assert.deepEqual(f.calls[0]!.getAll('bot'),[names[0]]);
    assert.deepEqual(f.calls[1]!.getAll('bot'),names.slice(1));
    assert.equal(f.calls[1]!.get('catalog'),'plans:1');
    assert.equal(f.calls[2]!.get('scope'),'items');
    assert.equal(f.paints[0],names[0]);
});
