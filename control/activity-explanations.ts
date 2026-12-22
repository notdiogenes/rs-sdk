// Shared by the task process, plan controller and read-only audit projection.
// Only authored, player-facing sentences cross this boundary. A missing
// explanation is valid. Never substitute logs, variable names or raw payloads.
export type ActivityExplanation = Partial<Record<'purpose'|'decision'|'quantity'|'outcome',string>>;
const parts = ['purpose','decision','quantity','outcome'] as const;
type Data = Record<string,any>;
const count = (n:unknown): n is number => Number.isSafeInteger(n) && Number(n)>=0;
const fmt = (n:number) => n.toLocaleString('en-US');
const label = (s:unknown): s is string => typeof s==='string' && s.trim().length>0 && s.length<=100 && !/[<>\r\n]/.test(s);

export function explanation(value:unknown): ActivityExplanation | undefined {
    if (!value || typeof value!=='object' || Array.isArray(value)) return;
    const out:ActivityExplanation={};
    for (const key of parts) {
        const text=(value as Data)[key];
        if (typeof text==='string' && text.trim() && text.length<=360 && !/[\r\n]/.test(text)) out[key]=text.trim();
    }
    return Object.keys(out).length ? out : undefined;
}

export function explanationText(value:unknown) {
    const safe=explanation(value);
    return safe ? [...new Set(parts.map(k=>safe[k]).filter((s):s is string=>!!s))] : [];
}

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
    if (offer.reason==='No verified round trip')
        return {decision:'The planner could not verify a round trip to the shop, so it kept the current pickaxe.'};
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
    const bank=ranking.mode==='bank' && label(site.bank?.name);
    const comparison=bank?'tree count, travel to the grove and the bank trip':'tree count and travel to the grove';
    const details=count(site.trees) && label(ranking.tree)
        ? `${grove} has ${fmt(site.trees)} ${ranking.tree} tree${site.trees===1?'':'s'}${bank?`. Logs go to ${site.bank.name}`:''}.` : undefined;
    return explanation({decision:because || (first && ranking.groves.length>1 ?
        `${grove} ranked first after comparing ${comparison}.` : undefined),quantity:details});
}

export function explainSwitch(d:Data) {
    if (!label(d.grove)) return;
    if (d.reason==='occupied') return {decision:`Other players were using all the available trees at ${d.grove}.`};
    if (d.reason==='no-reachable-tree') return {decision:`There were no reachable trees at ${d.grove}.`};
    if (d.reason==='repeated-action-failures') return {decision:`Repeated attempts to chop at ${d.grove} failed.`};
}

export function explainStaff(d:Data) {
    if (!d.buy || !Number.isFinite(d.purchaseCost) || !Number.isFinite(d.craftCost) ||
        d.purchaseCost>=d.craftCost) return;
    return {purpose:'An equipped staff of air supplies the Air runes for casting.',
        decision:'The planner estimated that buying it would take less effort than gathering essence and crafting the remaining Air runes.'};
}

export function explainRune(rune:string,d:Data,batch?:Data) {
    const wind=d.name==='wind-strike-demand';
    if (!wind && d.name!=='camelot-demand') return;
    if (rune==='Air' && wind && d.rc===1 && count(d.bootstrap) && d.bootstrap>0 && d.mind?.inputs>0) {
        const enough=batch && batch.essenceUsed===d.bootstrap && count(batch.level) && batch.level>=2;
        const amount=d.bootstrap===1?'one piece of rune essence':fmt(d.bootstrap)+' pieces of rune essence';
        return {
            purpose:'Crafting Mind runes requires level 2 Runecraft.',
            decision:d.worn===true?'The equipped gear already supplied Air runes, so this trip was for training.':undefined,
            outcome:enough ? `Using ${amount} raised Runecraft from level 1 to ${batch.level}.` :
                batch ? undefined : `The planner expects ${amount} at the Air altar to reach level 2.`,
        };
    }
    if (wind && rune==='Mind' && d.mind?.inputs>0)
        return {purpose:'Each Wind Strike needs one Mind rune.',
            decision:d.worn===true?'Equipped gear covered the Air runes for these casts.':undefined,
            quantity:count(d.casts) && d.casts>0 ? `The order was based on ${fmt(d.casts)} estimated casts, after counting existing runes.` : undefined};
    if (!wind && rune==='Law' && d.laws?.inputs>0)
        return {purpose:'These Law runes are for casting Camelot Teleport.'};
    if (rune==='Air' && d.airInputs>0 && d.worn===false && !d.staff && !d.buy && !d.bootstrap)
        return {purpose:`The equipped gear did not cover the Air runes needed for ${wind?'Wind Strike':'Camelot Teleport'}.`};
}

export function explainMining(d:Data,order?:Data) {
    if (d.resource!=='essence' || !order || d.target!==order.target || !count(d.target)) return;
    const wind=order.name==='wind-strike-demand';
    const other=wind?order.mind?.inputs:order.laws?.inputs;
    const air=order.airInputs;
    if (!count(air) || !count(other) || air+other!==d.target) return;
    return {purpose:`The essence is for ${wind?'Wind Strike':'Camelot Teleport'} supplies.`,
        quantity:air && other?`The order sets aside ${fmt(air)} for Air runes and ${fmt(other)} for ${wind?'Mind':'Law'} runes.`:undefined};
}

// Older launches have typed events but no prose. Interpret only explicit
// signals, never error messages, phase slugs, scores in isolation or chat.
export function explainSignal(d:Data):ActivityExplanation | undefined {
    const declared=explanation(d.explanation);
    if (d.truncated) return;
    if (declared) return declared;
    switch (d.name) {
        case 'woodcutting-switch-grove': return explainSwitch(d);
        case 'woodcutting-respawn':
            if (d.stumps>0) return {decision:'Only stumps were available. The script waits here for regrowth and checks the trees again.'};
            break;
        case 'thieving-stun': return {decision:'The next pickpocket attempt will wait until the stun cooldown ends.'};
        case 'thieving-hp-check':
            if (d.outcome==='recover-first' && count(d.hp) && count(d.lowThreshold) && d.hp<=d.lowThreshold)
                return {decision:`Hitpoints fell to ${d.hp}, at or below the safety threshold of ${d.lowThreshold}. Recovery takes priority over another attempt.`};
            break;
        case 'mining-upgrade': case 'mining-upgrade-skipped': return explainTool(d);
        case 'requirement-source': return explainSupply(d);
        case 'requirement-training-fallback':
            if (d.reason==='initial-sources-exhausted' && label(d.goal))
                return {decision:`The available sources for ${d.goal} were exhausted. The planner can now consider training to unlock another source.`};
            break;
        case 'cooking-batch-completed':
            if (d.bankTarget>0 && count(d.sharksProcessed) && d.sharksProcessed>0 && count(d.sharksCooked) && d.sharksCooked<d.sharksProcessed)
                return {outcome:`Only ${fmt(d.sharksCooked)} of the last ${fmt(d.sharksProcessed)} sharks were successfully cooked. Burnt sharks do not count toward the bank target.`};
            break;
    }
}
