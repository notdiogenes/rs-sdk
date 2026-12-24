import type { Finish, Requirement } from './dashboard-task-catalog';
import { skillXpForLevel } from '../sdk/production';
import { camelotDemand, lawBatch, lawLevel, lawTalisman, magicTrainingRules } from '../sdk/magic-training';
import { teleportById } from '../sdk/navgrid/teleports';
import { runeEssence } from '../sdk/strike-runes';

// A finish must opt into a measurement. Only the runner can complete an authored step.
export const measures = {
    complete:'completion', level:'skill', 'melee-levels':'skills', 'bank-stock':'stock',
    minutes:'time', 'essence-exhausted':'depletion', 'alch-supplies-exhausted':'depletion', 'shark-stock-low':'depletion', forever:'open',
} as const satisfies Record<Finish['type'],string>;

type Step = {task:string; finish:Finish; requirements?:readonly Requirement[]};
type Meta = {id:string; requirements?:readonly Requirement[]; journal?:number};
type Rules = ReturnType<typeof magicTrainingRules>;
type Stock = {availability?:string; items?:{id:number;count:number}[]};
type Reading = {bank?:Stock; pack?:Stock; gear?:Stock; observed?:{
    levels?:Record<string,number>; experience?:Record<string,number>; quests?:Record<number,string>}};
export type Objective = {
    key:string; type:'level'|'group'|'finish'; title?:string; image?:number|string;
    target?:Extract<Requirement,{type:'level'}>; requires:Requirement[]; waived?:boolean;
};
const level = (skill:'Magic'|'Runecraft', level:number) => ({type:'level' as const,skill,level});
const quest = (task:string) => ({type:'quest' as const,task});
export const unlocks:Record<string,{title:string;image:number}> = {
    'rune-mysteries':{title:'Unlock rune essence mining',image:runeEssence},
};

export function identity(rule?: Requirement | Finish) {
    if (rule?.type === 'quest') return 'quest:' + rule.task;
    if (rule?.type === 'level') return 'level:' + rule.skill + ':' + rule.level;
}

// Route providers describe durable dependencies in the same vocabulary as a
// saved plan. Temporary stocks can waive work but never introduce a new goal.
type Route = (step:Step, rules:Rules, reading:Reading) => Objective[];
const routes:Record<string,Route> = {
    'train-magic'(step,rules,{bank,pack,gear,observed}) {
        const finish = step.finish;
        const unlock = teleportById('camelot')!.magicLevel!;
        if (!rules.members || finish.type !== 'level' || finish.skill !== 'Magic' || finish.level <= unlock ||
            Math.ceil((skillXpForLevel(finish.level)-skillXpForLevel(unlock))/Math.max(1,55.5*rules.rate)) < lawBatch) return [];
        const xp = observed?.experience?.Magic;
        const rc = observed?.levels?.Runecraft;
        let supplied = false, access = false;
        if (xp !== undefined && rc && bank?.items && pack?.availability === 'live' && pack.items &&
            gear?.availability === 'live' && gear.items) {
            const demand = camelotDemand({bank:{isOpen:true,items:bank.items},inventory:pack.items,equipment:gear.items,
                skills:[{name:'Magic',experience:Math.max(xp,skillXpForLevel(unlock))},{name:'Runecraft',level:rc,baseLevel:rc}],
                magicRules:rules,questJournal:observed?.quests} as unknown as Parameters<typeof camelotDemand>[0],finish.level);
            supplied = !demand.laws.inputs;
            access = demand.canCraft;
        }
        const essence = quest('rune-mysteries');
        return [
            {key:'strike',type:'level',target:level('Magic',unlock),requires:[essence]},
            {key:'law-quests',type:'group',title:'Unlock Law runes',image:lawTalisman,
                requires:[quest('death-plateau'),quest('troll-stronghold')],waived:supplied || access},
            {key:'runecraft',type:'level',target:level('Runecraft',lawLevel),requires:[essence],waived:supplied},
        ];
    },
};

export const routeTasks = Object.keys(routes);
export const needsSupplies = (step?: Step) => !!step && !!routes[step.task] && step.finish.type === 'level';

export function objectives(step:Step, catalog:readonly Meta[], rules:Rules = magicTrainingRules(), reading:Reading = {}) {
    const meta = catalog.find(entry => entry.id === step.task);
    const requires = [...meta?.requirements ?? [], ...step.requirements ?? []];
    const path = routes[step.task]?.(step,rules,reading) ?? [];
    const final:Objective = {key:'finish',type:'finish',requires};
    return [...path,final];
}

// Resolve transitive requirements once per objective and guard against catalog cycles.
export function dependencies(rules:readonly Requirement[], catalog:readonly Meta[]) {
    const seen = new Set<string>(), result:Requirement[] = [];
    function visit(rule:Requirement) {
        const key = identity(rule)!;
        if (seen.has(key)) return;
        seen.add(key);
        if (rule.type === 'quest') {
            const meta = catalog.find(entry => entry.id === rule.task);
            for (const child of meta?.requirements ?? []) visit(child);
        }
        result.push(rule);
    }
    for (const rule of rules) visit(rule);
    return result;
}
