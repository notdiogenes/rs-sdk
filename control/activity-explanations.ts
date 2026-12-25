import { mindRunecraftLevel } from '../sdk/strike-runes';
import { explanation, type ActivityExplanation } from './activity-explanation-contract';
export * from './activity-explanation-contract';
type Data = Record<string,any>;
const count = (n:unknown): n is number => Number.isSafeInteger(n) && Number(n)>=0;
const fmt = (n:number) => n.toLocaleString('en-US');
const label = (s:unknown): s is string => typeof s==='string' && s.trim().length>0 && s.length<=100 && !/[<>\r\n]/.test(s);

// The controller exposes the reason for delegated work and the actual handoff.
// A repeat loop only wraps when another cycle is guaranteed by the cycle count.
export function explainWork(plan:Data,catalog:readonly Data[]): ActivityExplanation | undefined {
    const step=plan.steps?.[plan.index];
    if (!step || plan.status==='complete') return;
    const work=plan.work;
    const title=(task:string)=>catalog.find(m=>m.id===task)?.label;
    const goal=title(step.task);
    if (work?.inserted && label(goal)) {
        const rule=work.finish;
        const route=work.pointRoute;
        if (count(route?.target) && count(route?.before) && route.target>route.before) {
            const n=route.target-route.before;
            return {purpose:`${goal} needs ${n===1?'one more quest point':fmt(n)+' more quest points'}.`};
        }
        if (rule?.type==='level' && label(rule.skill) && count(rule.level))
            return {purpose:`${goal} requires level ${rule.level} ${rule.skill}.`};
        if (label(work.reason) && work.reason.startsWith('Requires '))
            return {purpose:`${goal} requires ${work.reason.slice(9)}.`};
        if (rule?.type==='complete' && work.task!==step.task && label(title(work.task)))
            return {purpose:`${title(work.task)} is a prerequisite for ${goal}.`};
    }
    const rule=step.finish;
    if (!rule || rule.anyOf?.length || step.options?.finishOnEssenceExhausted) return;
    const repeat=plan.repeat;
    const wrap=repeat?.type==='forever' || (repeat?.type==='cycles' && (plan.cycles||0)+1<repeat.cycles);
    const next=plan.steps[plan.index+1] || (wrap && plan.steps.length>1 && plan.steps[0]);
    const after=next && title(next.task);
    const action=label(after) ? `the plan moves on to “${after}”` : 'this step ends';
    if (work?.inserted) return;
    if (rule.type==='shark-stock-low' && count(rule.quantity))
        return {decision:`At the next restock check with ${fmt(rule.quantity)} or fewer cooked sharks in the bank and backpack combined, ${action}.`};
    if (rule.type==='essence-exhausted')
        return {decision:`When a restock check finds no rune essence in the backpack or bank, ${action}.`};
    if (label(after) && rule.type==='bank-stock' && count(rule.quantity))
        return {outcome:`Once the bank confirms the target, ${action}.`};
    if (label(after) && rule.type==='level' && label(rule.skill) && count(rule.level))
        return {purpose:`At ${rule.skill} level ${rule.level}, ${action}.`};
    if (label(after) && rule.type==='minutes') return {purpose:`When the timer finishes, ${action}.`};
}

export function explainSupply(d:Data) {
    if (!label(d.need) || !label(d.goal)) return;
    const purpose=d.goal!==d.need ? `${d.need} is needed for ${d.goal}.` : undefined;
    const quantity=count(d.remaining) && d.remaining>0 && /^\d+ × /.test(d.need)
        ? `The current shortfall is ${fmt(d.remaining)} ${d.need.replace(/^\d+ × /,'')}.` : undefined;
    return explanation({purpose,quantity});
}

export function explainTool(offer:Data) {
    if (offer.reason==='No verified round trip' && count(offer.remaining))
        return {decision:`${offer.reason} · ${fmt(offer.remaining)} left to mine`};
    if (!Number.isFinite(offer.saving) || offer.saving<0 || !count(offer.remaining) || !offer.remaining) return;
    const future=count(offer.future) && offer.future>0;
    const workload=fmt(offer.remaining)+' left to mine for this order'+(future?` and ${fmt(offer.future)} expected later`:'');
    const costs=count(offer.travel)?'the price and the detour to the shop':'the purchase cost';
    return {decision:offer.saving>0
        ? `With ${workload}, the planner expected faster mining to outweigh ${costs}.`
        : `With ${workload}, the planner expected no upgrade to justify ${costs}.`};
}


// A switch identifies the grove being abandoned. Only a subsequent, matching
// phase tells us which grove the script actually tried next.
export function explainGrove(grove:string, ranking:Data, prior?:Data) {
    if (!label(grove) || !Array.isArray(ranking.groves)) return;
    const site=ranking.groves.find((s:Data)=>s?.grove?.name===grove);
    if (!site) return;
    const first=ranking.groves[0]===site;
    const previous=prior?.grove;
    const because=label(previous) && previous!==grove ? explainSwitch(prior!)?.decision : undefined;
    const details=count(site.trees) && label(ranking.tree)
        ? `${grove} has ${fmt(site.trees)} ${ranking.tree} tree${site.trees===1?'':'s'}.` : undefined;
    return explanation({decision:because || (first && ranking.groves.length>1 ?
        `${grove} ranked first among ${fmt(ranking.groves.length)} groves.` : undefined),quantity:details});
}

export function explainSwitch(d:Data) {
    if (!label(d.grove)) return;
    if (d.reason==='yew-respawn' && count(d.estimatedWaitTicks) && count(d.switchTicks)) {
        return {decision:`All yews at ${d.grove} were down. The estimated ${fmt(d.estimatedWaitTicks)}-tick wait exceeded the ${fmt(d.switchTicks)}-tick travel allowance.`};
    }
    if (d.reason==='occupied') return {decision:`Other players were using all the available trees at ${d.grove}.`};
    if (d.reason==='no-reachable-tree') return {decision:`There were no reachable trees at ${d.grove}.`};
    if (d.reason==='repeated-action-failures') return {decision:`Repeated attempts to chop at ${d.grove} failed.`};
}

export function explainStaff(d:Data) {
    if (!d.buy || !Number.isFinite(d.purchaseCost) || !Number.isFinite(d.craftCost) ||
        d.purchaseCost>=d.craftCost) return;
    // Costs are relative planner weights. Show the comparison and its workload,
    // never present a score as elapsed time or money.
    if (!count(d.casts) || !d.casts) return;
    return {decision:`For ${fmt(d.casts)} estimated casts, buying the staff required less effort in the plan than crafting Air runes.`};
}

export function explainRune(rune:string,d:Data,batch?:Data) {
    const wind=d.name==='wind-strike-demand';
    if (!wind && d.name!=='camelot-demand') return;
    if (rune==='Air' && wind && count(d.rc) && d.rc>0 && d.rc<mindRunecraftLevel && count(d.bootstrap) && d.bootstrap>0 && d.mind?.inputs>0) {
        const enough=batch && batch.essenceUsed===d.bootstrap && count(batch.level) && batch.level>=mindRunecraftLevel;
        const amount=d.bootstrap===1?'one piece of rune essence':fmt(d.bootstrap)+' pieces of rune essence';
        return {
            purpose:`Crafting Mind runes requires level ${mindRunecraftLevel} Runecraft.`,
            decision:d.worn===true ? `Air runes covered by equipment · Runecraft ${d.rc} → ${mindRunecraftLevel}` : undefined,
            outcome:enough ? `Using ${amount} raised Runecraft from level ${d.rc} to ${batch.level}.` :
                batch ? undefined : `The planner expects ${amount} at the Air altar to reach level ${mindRunecraftLevel}.`,
        };
    }
    if (rune==='Air' && (d.worn!==false || d.staff || d.buy || d.bootstrap)) return;
    const inputs = rune==='Air' ? d.airInputs : wind && rune==='Mind' ? d.mind?.inputs :
        !wind && rune==='Law' ? d.laws?.inputs : undefined;
    if (!count(inputs) || !inputs || !count(d.casts) || !d.casts) return;
    const spell = wind ? 'Wind Strike' : 'Camelot Teleport';
    return {purpose:`${spell} · ${fmt(d.casts)} estimated casts`,
        quantity:`${fmt(inputs)} essence for ${rune} runes after accounting for stock.`};
}

export function explainMining(d:Data,order?:Data) {
    if (d.resource!=='essence' || !order || !['wind-strike-demand','camelot-demand'].includes(order.name) || d.target!==order.target || !count(d.target)) return;
    const wind=order.name==='wind-strike-demand';
    const other=wind?order.mind?.inputs:order.laws?.inputs;
    const air=order.airInputs;
    if (!count(air) || !count(other) || air+other!==d.target) return;
    return {purpose:`The essence is for ${wind?'Wind Strike':'Camelot Teleport'} supplies.`,
        quantity:air && other?`The order sets aside ${fmt(air)} for Air runes and ${fmt(other)} for ${wind?'Mind':'Law'} runes.`:undefined};
}

export function explainCooking(d:Data) {
    if (d.bankTarget>0 && count(d.sharksProcessed) && d.sharksProcessed>0 && count(d.sharksCooked) && d.sharksCooked<d.sharksProcessed)
        return {outcome:`${fmt(d.sharksCooked)} of the last ${fmt(d.sharksProcessed)} sharks were successfully cooked for the bank target of ${fmt(d.bankTarget)}.`};
}
