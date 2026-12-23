import { skillXpForLevel } from '../sdk/production';
import { explanation, type ActivityExplanation } from './activity-explanation-contract';
import { fishingProgression } from './fishing-progression';
import { artisanProgression } from './artisan-progression';
import { planCatalog, type Finish, type Requirement } from './dashboard-task-catalog';
import { dependencies, identity } from './progression-spec';

type Step = { task:string; finish:Finish; requirements?: readonly Requirement[] };
type Skills = { levels?: Record<string,number>; experience?: Record<string,number> };
type Stock = readonly { id:number; count:number }[];
const activities = new Map<string,typeof planCatalog[number]>(planCatalog.map(m => [m.id,m]));
const fmt = (value:number) => value.toLocaleString('en-US');

// Read-only and indexed like the saved steps, including repeated tasks. The
// worker derives these projections before filtering bank items for the client.
export function controllerProgression(steps:readonly Step[], skills?:Skills, bank?:Stock) {
    return steps.map(({task,finish,requirements}) => {
        const meta = activities.get(task);
        const reasons:Record<string,ActivityExplanation> = {};
        if (!meta || !finish) return;
        for (const rule of dependencies([...(meta.requirements ?? []), ...(requirements ?? [])],planCatalog)) {
            const key = identity(rule);
            const need = rule.type === 'level' ? `${rule.skill} ${rule.level}` : activities.get(rule.task)?.label;
            if (!key || !need) continue;
            const xp = rule.type === 'level' && skills?.experience?.[rule.skill];
            const remaining = rule.type === 'level' && typeof xp === 'number' && skillXpForLevel(rule.level) - xp;
            const reason = explanation({
                purpose: `${meta.label} requires ${need}.`,
                quantity: remaining && remaining > 0 ? `${fmt(remaining)} XP remaining for ${need}.` : undefined,
            });
            if (reason) reasons[key] = reason;
        }
        const route = finish.type === 'level' && !finish.anyOf?.length
            ? artisanProgression(task,finish.level,skills?.levels ?? {},bank) : undefined;
        const production = fishingProgression(task,finish,skills,bank);
        return {task, reasons, route, production};
    });
}
