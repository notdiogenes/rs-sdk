// Controller forecast, using the same areas, level gates, recipes and shop
// eligibility as execution. No forecast credits an item, purchase or catch.
import { fishRecipes } from '../sdk/fish-recipes';
import { skillXpForLevel } from '../sdk/production';
import { cookedSharkId, defaultCombatFoodReserve, meleeFoodActivities, meleeFoodIds, meleeFoodTripTarget } from './combat-food-policy';
import { bankedCookingRecipe, eligibleFishingStage, fishingAreaName, fishingStages, guildToolSpawns, type FishingArea, type FishingStage } from './fishing-methods';
import { eligibleFishingMerchants, shops } from './fishing-shops';
import type { ActivityExplanation } from './activity-explanation-contract';
import type { Finish } from './dashboard-task-catalog';

type Stock = readonly {id:number;count:number}[];
type Skills = { levels?:Record<string,number>; experience?:Record<string,number> };
export type FishingForecastRow = {
    key:string; title:string; image:string|number; status:'Conditional'|'Planned'|'Complete';
    label?:string; detail?:string; value?:number; max?:number; explanation?:ActivityExplanation;
    children?:FishingForecastRow[];
};
const fmt=(n:number)=>n.toLocaleString('en-US');
const amount=(stock:Stock|undefined,id:number)=>stock?.reduce((sum,item)=>sum+(item.id===id?item.count:0),0);
const row=(key:string,title:string,image:number|string,detail?:string):FishingForecastRow=>({key,title,image,status:'Conditional',detail});
function levelGoal(skills:Skills|undefined,skill:'Fishing'|'Cooking',target:number,method:string):FishingForecastRow {
    const level=skills?.levels?.[skill], xp=skills?.experience?.[skill], max=skillXpForLevel(target);
    return {key:'fish-skill:'+skill,title:level===undefined || level>=target?'Train '+skill+' to '+target:'Train '+skill+' '+level+' → '+target,
        image:skill,status:level!==undefined&&level>=target?'Complete':'Planned',
        detail:level===undefined?'No reading':level>=target?'Level '+level:xp!==undefined?fmt(xp)+' / '+fmt(max)+' XP':'Level '+level+' / '+target,
        ...(xp!==undefined&&{value:Math.min(xp,max),max}),
        explanation:{purpose:method+' requires '+skill+' '+target+'.',
            ...(xp!==undefined&&xp<max&&{quantity:fmt(max-xp)+' XP remaining.'})}};
}
export function tackleForecast(stage:FishingStage, bank?:Stock, area:FishingArea='catherby'):FishingForecastRow {
    const {tool}=stage;
    const stock=amount(bank,tool.id);
    const branches=[row('bank-tool:'+tool.id,'Check bank and backpack for '+tool.name,tool.id,
        stock===undefined?'Bank stock unknown':fmt(stock)+' in last bank reading')];
    // The guild has actual pickup sources for these three tools. Prefer
    // carried/banked tackle first; all purchases are conditional, not receipts.
    if (area==='guild' && guildToolSpawns[tool.id])
        branches.push(row('guild-tool:'+tool.id,'Collect '+tool.name+' at the Fishing Guild',tool.id));
    if (stock===undefined||stock===0) {
        const eligible=eligibleFishingMerchants(tool.id);
        branches.push(...eligible.map((merchant,index)=>row('merchant-'+shops[merchant].id,
            (index===0?'Check ':'If unavailable, check ')+shops[merchant].name,tool.id)));
        if (eligible.length) branches.push(row('restock:'+tool.id,'If shops are empty, recheck restocking stock',tool.id));
    }
    return {...row('tackle:'+tool.id,'Obtain '+tool.name,tool.id),
        explanation:{purpose:'Tackle used to catch '+stage.label+'.'},children:branches};
}

export function sharkProductionForecast(skills:Skills|undefined, bank:Stock|undefined, target:number, cook:boolean, area:FishingArea) {
    const methods=fishingStages(area), exact=methods.at(-1)!;
    const rows:FishingForecastRow[]=[levelGoal(skills,'Fishing',exact.level,'Catching sharks')];
    if(cook) rows.push(levelGoal(skills,'Cooking',fishRecipes.shark.level,'Cooking sharks'));
    const fishing=skills?.levels?.Fishing,cooking=skills?.levels?.Cooking;
    const current=fishing!==undefined&&(!cook||cooking!==undefined)?eligibleFishingStage(fishing,cook?cooking:undefined,area):undefined;
    const product=cook?cookedSharkId:fishRecipes.shark.raw, banked=amount(bank,product);
    if (cook && cooking!==undefined && bank) {
        const raw=bankedCookingRecipe(bank,cooking,fishRecipes.shark.raw,false);
        if (raw) rows.push({...row('banked-raw:'+raw.raw,'Cook banked '+raw.name.replace(/^Raw /,'').toLowerCase()+' first',raw.cooked,
            fmt(amount(bank,raw.raw)!)+' raw at last bank reading'),
            explanation:{purpose:raw.raw===fishRecipes.shark.raw?'Use the existing raw shark stock before catching more.':'Use eligible banked fish to train Cooking before catching more.'}});
    }
    const seen=new Set<number>();
    for (const stage of methods.slice(current?methods.indexOf(current):0)) {
        const next=methods[methods.indexOf(stage)+1];
        const gate='Fishing '+stage.level+(cook?' · Cooking '+stage.fish.cooking:'');
        const unlock=next?' → Fishing '+next.level+(cook?' · Cooking '+next.fish.cooking:''):'';
        const children:FishingForecastRow[]=[];
        if (!seen.has(stage.tool.id)) { children.push(tackleForecast(stage,bank,area)); seen.add(stage.tool.id); }
        rows.push({...row('method:'+stage.fish.id,(cook?'Catch and cook ':'Catch ')+stage.label+' at '+fishingAreaName[area],stage.fish.id,gate+unlock),
            explanation:{purpose:next?`Advance when Fishing reaches ${next.level}${cook?' and Cooking reaches '+next.fish.cooking:''}.`:
                `Use ${stage.tool.name} to catch sharks${cook?' and cook them at the range':''}.`,
                ...(current===stage&&{decision:'Eligible at the last observed base levels.'})},children});
    }
    rows.push({...row('bank','Bank '+fmt(target)+' '+(cook?'cooked sharks':'raw sharks'),product,
        banked===undefined?'Bank stock unknown':fmt(banked)+' / '+fmt(target)+' banked at last reading'),
        ...(banked!==undefined&&{value:Math.min(banked,target),max:target})});
    return rows;
}

export function fishingProgression(task:string, finish:Finish, skills?:Skills, bank?:Stock):FishingForecastRow|undefined {
    if ((meleeFoodActivities as readonly string[]).includes(task)) {
        const defence=skills?.levels?.Defence, trip=defence===undefined?undefined:meleeFoodTripTarget(defence);
        const food=bank?.reduce((n,item)=>n+(meleeFoodIds.has(item.id)?item.count:0),0);
        const target=defaultCombatFoodReserve, banked=amount(bank,cookedSharkId);
        return {...row('fishing-order','Replenish combat food when needed',cookedSharkId,
            [banked===undefined?'Bank stock unknown':fmt(banked)+' / '+fmt(target)+' cooked sharks at last bank reading',trip!==undefined&&trip+' food per trip'].filter(Boolean).join(' · ')),
            explanation:{purpose:trip===undefined?'Gather and cook sharks if the combat bank cannot fill a trip.':
                'Withdraw up to '+trip+' usable food per trip; replenish '+target+' cooked sharks only when the combat bank cannot fill that trip.',
                ...(food!==undefined&&{quantity:fmt(food)+' usable food in the last bank reading.'})},
            children:[
                row('trip-load',trip===undefined?'Withdraw combat trip food':'Withdraw '+trip+' usable food for combat','inventory',
                    food===undefined?'Bank stock unknown':fmt(food)+' usable food at last bank reading'),
                ...sharkProductionForecast(skills,bank,target,true,'catherby').map(step=>step.key==='bank'?{...step,detail:undefined}:step),
                row('return','Return to combat bank and withdraw trip food','inventory'),
            ]};
    }
    if (/^fish-sharks(?:-guild)?(?:-cook)?$/.test(task)&&finish.type==='bank-stock') {
        const cook=task.endsWith('-cook'), area=task.includes('-guild')?'guild':'catherby';
        return {...row('fish-production','Fishing production route',cook?cookedSharkId:fishRecipes.shark.raw),
            children:sharkProductionForecast(skills,bank,finish.quantity,cook,area).filter(row=>row.key!=='bank')};
    }
}
