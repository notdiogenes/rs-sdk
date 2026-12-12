import { expect, test } from 'bun:test';
import { directMealSources } from './food-direct';
import type { QuestContext } from './quests/shared';

function fixture() {
    const player = { worldX: 2691, worldZ: 3204, lifeId: 1, level: 0, hp: 70, combat: { inCombat: false } };
    const inventory: {id:number; count:number}[] = [];
    const state = { inGame: true, player, inventory, equipment: [] as {slot:number; id:number}[], skills: [{name:'Magic', level:37}], nearbyNpcs: [],
        prayers:{prayerLevel:43,prayerPoints:43} };
    const drops = [{ id: 1895, x: 2691, z: 3218 }, { id: 1895, x: 2691, z: 3203 }];
    const data = { gain:true, stale:false, landing:true, changeLife:false, casts:0, requests:[] as number[] };
    const ctx = { sdk: {
        getState: () => state, getStateAge: () => data.stale ? 11000 : 0,
        scanGroundItems: async () => {
            if (data.changeLife) player.lifeId++;
            return drops;
        },
        sendClickComponent: async (id:number) => {
            expect(id).toBe(1170);
            data.casts++;
            if (data.landing) Object.assign(player,{level:0,worldX:2965,worldZ:3378});
            return {success:true};
        },
        waitForCondition: async () => null,
    }, bot: { pickupItem: async (i:typeof drops[number]) => {
        data.requests.push(i.z);
        if (data.gain) inventory.push({id:i.id,count:1});
        return {success:true};
    }}} as unknown as QuestContext;
    const list = directMealSources(ctx);
    const pick = (id:string) => list.find(s => s.id === id)!;
    return {player,inventory,drops,data,state,list,pick};
}

test('local food uses nine independent routes and selects only the addressed tile',async () => {
    const {pick,list,data} = fixture();
    expect(new Set(list.map(s => s.id)).size).toBe(9);
    expect(pick('spawn-2691-3218').blocked?.()).toBeTruthy();
    await pick('spawn-2691-3203').work();
    expect(data.requests).toEqual([3203]);
    expect(data.casts).toBe(0);
});
test('a contested spawn or acknowledged pickup without a gain does not count',async () => {
    const {pick,drops,data} = fixture();
    const actual = drops.pop()!;
    const source = pick('spawn-2691-3203');
    await expect(source.work()).rejects.toThrow('not present');
    expect(data.requests).toEqual([]);
    drops.push(actual);
    data.gain=false;
    await expect(source.work()).rejects.toThrow('Missing local meal gain');
    data.gain=true;
    await source.work();
    expect(data.requests).toEqual([3203,3203]);
});
test('fresh life, free space, plane and proximity are mandatory at dispatch',async () => {
    const {pick,player,data,inventory} = fixture();
    const source = pick('spawn-2691-3203');
    player.level=1;
    expect(source.blocked?.()).toBeTruthy();
    player.level=0;
    inventory.push(...Array.from({length:28},()=>({id:1,count:1})));
    expect(source.blocked?.()).toBeTruthy();
    inventory.length=0;
    data.stale=true;
    expect(()=>source.blocked?.()).toThrow('Fresh living player');
    data.stale=false;
    data.changeLife=true;
    await expect(source.work()).rejects.toThrow('Fresh living player');
    expect(data.requests).toEqual([]);
});
test('upper-floor pickup requires return resources and an observed plane-zero arrival',async () => {
    for (const land of [false,true]) {
        const {pick,player,data,drops,inventory}=fixture();
        const source=pick('spawn-2975-3381');
        Object.assign(player,{worldX:2975,worldZ:3382,level:1});
        drops.push({id:2140,x:2975,z:3381});
        expect(source.blocked?.()).toBeTruthy();
        inventory.push({id:555,count:1},{id:556,count:3},{id:563,count:1});
        data.landing=land;
        if (land) await source.work();
        else await expect(source.work()).rejects.toThrow('landing not confirmed');
        expect(data.casts).toBe(1);
        expect(data.requests).toEqual([3381]);
    }
});
test('no unavailable NPC search escalates to travel or combat',() => {
    const {list}=fixture();
    for (const source of list.filter(s=>s.id.startsWith('drop-'))) expect(source.blocked?.()).toBeTruthy();
});

test('a staff of air only covers return runes in the right hand', () => {
    const { state, pick, player, inventory } = fixture();
    const source = pick('spawn-2975-3381');
    Object.assign(player, { worldX: 2975, worldZ: 3382, level: 1 });
    inventory.push({ id: 555, count: 1 }, { id: 563, count: 1 });
    expect(source.blocked?.()).toBeTruthy();
    state.equipment.push({ id: 1381, slot: 5 });
    expect(source.blocked?.()).toBeTruthy();
    state.equipment[0]!.slot = 3;
    expect(source.blocked?.()).toBeUndefined();
    inventory.pop();
    expect(source.blocked?.()).toBeTruthy();
});
