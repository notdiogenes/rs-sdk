import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, InventoryItem } from '../../sdk/types';
import { BotActions } from '../../sdk/actions';
import type { BotSDK } from '../../sdk/index';
import { activityIds } from '../dashboard-task-catalog';
import { activityLoadoutOwner, prepareManagedActivity } from './managed-loadout';
import { assessLoadout, reconcileBankLoadout } from './loadout';
import { prepareIkovRangedLoadout } from './quests/temple-of-ikov-supplies';
import { fitQuestBankSpace } from './quests/shared';
import { planBronzeLoad } from '../../sdk/bronze';

const names: Record<number,string> = {1351:'Bronze axe',946:'Knife',855:'Yew longbow',1777:'Bow string',
    66:'Yew longbow',1515:'Yew logs',1381:'Staff of air',86:"Lucien's pendant",78:'Ice arrows',2347:'Hammer',
    385:'Shark',436:'Copper ore',438:'Tin ore',2349:'Bronze bar',995:'Coins',1265:'Bronze pickaxe',1933:'Pot of flour',1925:'Bucket',1944:'Egg'};
const makeItem = (id: number, slot: number, count = 1): InventoryItem => ({id,slot,count,name:names[id]!,optionsWithIndex:[]});

function fixture(ids: number[], worn: InventoryItem[] = [], stack: InventoryItem[] = []) {
    const state = {
        inGame:true, player:{worldX:3185,worldZ:3436,level:0,lifeId:1,isDead:false,hp:99,maxHp:99,combat:{inCombat:false}},
        questJournal:{7378:'not-started'}, skills:[{name:'Mining',level:1,baseLevel:1},{name:'Ranged',level:40,baseLevel:40}],
        inventory:[...ids.map((id,slot)=>makeItem(id,slot)), ...stack], equipment:worn,
        bank:{isOpen:false,items:[]},
    } as unknown as BotWorldState;
    const events: string[]=[];
    const ok = {success:true,message:'ok'};
    const banked = new Map<number,number>();
    let rejectUnequip = false, partial = Infinity;
    function add(item: InventoryItem) {
        const slot = Array.from({length:28},(_,i)=>i).find(i=>!state.inventory.some(row=>row.slot===i))!;
        state.inventory.push({...item,slot});
    }
    const ctx = {sdk:{
        waitForReady:async()=>{}, getState:()=>state, getStateAge:()=>0, getInventory:()=>state.inventory,
        getEquipment:()=>state.equipment, getSkill:(name:string)=>state.skills.find(item=>item.name===name),
        isBankOpen:()=>state.bank.isOpen, getBankItems:()=>state.bank.items,
    },bot:{
        openBank:async()=>{state.bank.isOpen=true;events.push('open');return ok;},
        closeBank:async()=>{state.bank.isOpen=false; events.push('close');return ok;},
        depositItem:async(item:InventoryItem,amount:number)=>{
            expect(state.bank.isOpen).toBe(true);
            const matching=state.inventory.filter(row=>row.id===item.id);
            let remaining=Math.min(partial,amount===-1?matching.reduce((a,b)=>a+b.count,0):amount);
            for(const row of matching) {
                const removed=Math.min(row.count,remaining);
                row.count-=removed; remaining-=removed;
                banked.set(row.id,(banked.get(row.id)??0)+removed);
            }
            state.inventory=state.inventory.filter(row=>row.count>0);
            events.push('deposit '+item.id);
            return ok;
        },
        unequipItem:async(item:InventoryItem)=>{
            expect(state.bank.isOpen).toBe(false);
            if (!rejectUnequip) {
                expect(state.inventory.length).toBeLessThan(28);
                state.equipment=state.equipment.filter(row=>row.slot!==item.slot);
                add(item);
            }
            events.push('unequip '+item.id);
            return ok;
        },
    }} as unknown as ScriptContext;
    return {ctx,state,banked,events,reject:()=>{rejectUnequip=true},partial:(limit:number)=>{partial=limit}};
}

const wayfarer = [1351,946,...Array(9).fill(855),...Array(4).fill(1777),66,...Array(3).fill(1515)];

test('recorded 19-slot Wayfarer backpack is cleaned before Ikov Ranged preparation, retaining a knife', async()=>{
    const f=fixture(wayfarer,[makeItem(1381,3)]);
    expect(f.state.inventory).toHaveLength(19);
    await prepareIkovRangedLoadout(f.ctx);
    expect(f.state.inventory.map(i=>i.id)).toEqual([946]);
    expect(f.state.equipment).toEqual([]);
    expect(f.banked.get(855)).toBe(9);
    expect(f.banked.get(66)).toBe(1);
    expect(f.banked.get(1777)).toBe(4);
    expect(f.banked.get(1515)).toBe(3);
    expect(f.banked.get(1381)).toBe(1);
    expect(f.state.bank.isOpen).toBe(false);
    const before=f.events.length;
    await prepareIkovRangedLoadout(f.ctx);
    expect(f.events).toHaveLength(before);
});

test('fresh Ikov quest keeps a single eligible bow, one knife and protected quest items',async()=>{
    const f=fixture([...wayfarer,86],[makeItem(1381,3)],[makeItem(78,27,300)]);
    await prepareIkovRangedLoadout(f.ctx,false);
    expect(f.state.inventory.map(i=>i.id).sort((a,b)=>a-b)).toEqual([78,86,855,946]);
    expect(f.state.inventory.find(i=>i.id===78)?.count).toBe(300);
    expect(f.banked.get(855)).toBe(8);
});

test('full bag and worn equipment clear in one deposit and one equipment batch, partial fills retry',async()=>{
    const f=fixture(Array(28).fill(855),[makeItem(1381,3),makeItem(1351,4)]);
    f.partial(10);
    const policy={retain:()=>0,keepEquipment:()=>false,freeSlots:28};
    await reconcileBankLoadout(f.ctx,policy,async()=>{await f.ctx.bot.openBank()});
    expect(assessLoadout(f.state.inventory,f.state.equipment,policy).ready).toBe(true);
    expect(f.banked.get(855)).toBe(28);
    expect(f.events.filter(e=>e==='open')).toHaveLength(2);
    expect(f.events.indexOf('deposit 855')).toBeLessThan(f.events.indexOf('unequip 1381'));
});

test('unconfirmed removal cannot be credited or deposit the wrong copy',async()=>{
    const f=fixture([1381],[makeItem(1381,3)]);
    f.reject();
    await expect(reconcileBankLoadout(f.ctx, {retain:()=>1,keepEquipment:()=>false,freeSlots:0}, async()=>{await f.ctx.bot.openBank()}))
        .rejects.toThrow('Could not verify removal');
    expect(f.state.equipment).toHaveLength(1);
    expect(f.banked.size).toBe(0);
});

test('protected load can choose a smaller ore batch without aborting',async()=>{
    const f=fixture(Array(21).fill(385));
    expect(await fitQuestBankSpace(f.ctx,16,/^Shark$/i)).toBe(7);
    const load=planBronzeLoad(8,'stock',()=>0,id=>id===2349?0:8,7,false);
    expect(load.pairs).toBe(3);
    const banked=planBronzeLoad(8,'stock',()=>0,id=>id===2349?8:0,8,false);
    expect(banked.bars).toBe(8);
});

test('managed entry covers catalog, defers active quest and enclosed recovery, skips a ready loadout',async()=>{
    expect(activityIds.every(id=>['agility','fresh-quest','checkpoint'].includes(activityLoadoutOwner(id)))).toBe(true);
    const f=fixture([855]);
    f.state.questJournal![7378]='in-progress';
    await prepareManagedActivity(f.ctx,'train-agility-gnome');
    expect(f.events).toEqual([]);
    f.state.questJournal![7378]='not-started';
    f.state.player!.worldZ=9852;
    await prepareManagedActivity(f.ctx,'train-agility-gnome');
    expect(f.events).toEqual([]);
    f.state.player!.worldZ=3436;
    await prepareManagedActivity(f.ctx,'train-agility-gnome');
    expect(f.state.inventory).toEqual([]);
    const n=f.events.length;
    await prepareManagedActivity(f.ctx,'train-agility-gnome');
    expect(f.events).toHaveLength(n);
});

test.each([false,true])('BotActions requires observed slot and quantity change (valid %s)', async valid=>{
    const worn=makeItem(1381,3);
    const state={inventory:[makeItem(1381,0)],equipment:[worn]} as unknown as BotWorldState;
    const sdk={getState:()=>state,getInventory:()=>state.inventory,getEquipment:()=>state.equipment,
        sendUseEquipmentItem:async()=>{
            if(valid){state.equipment=[];state.inventory.push(makeItem(1381,1));}
            return {success:true};
        },
        waitForCondition:async(predicate:(s:BotWorldState)=>boolean)=>{
            if(!predicate(state)) throw Error('timeout');
            return state;
        }};
    const bot=new BotActions(sdk as unknown as BotSDK);
    bot.dismissBlockingUI=async()=>{};
    expect((await bot.unequipItem(worn)).success).toBe(valid);
});

test('fresh Cook quest keeps its ingredients, banks previous output and preserves a resumed quest', async () => {
    const f=fixture([855,855,1933,1933,1944,1925],[makeItem(1381,3)]);
    f.state.questJournal![7333]='in-progress';
    await prepareManagedActivity(f.ctx,'cooks-assistant');
    expect(f.events).toEqual([]);
    f.state.questJournal![7333]='not-started';
    await prepareManagedActivity(f.ctx,'cooks-assistant');
    expect(f.state.inventory.map(row=>row.id).sort()).toEqual([1925,1933,1944]);
    expect(f.banked.get(855)).toBe(2);
    expect(f.banked.get(1933)).toBe(1);
    expect(f.banked.get(1381)).toBe(1);
    expect(f.state.equipment).toEqual([]);
});
