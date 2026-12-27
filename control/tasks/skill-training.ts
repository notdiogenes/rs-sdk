import { interruptedGnomeLap } from '../gnome-agility-course';
import { skillLevel } from '../../sdk/activity-requirements';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { activity, type ActivityId, type TrainingSkill } from '../dashboard-task-catalog';
import type { MeleeGoal } from '../melee-training';
import { fletchingSelection } from '../fletching-selection';
import { woodcuttingSelection } from '../woodcutting-routes';
import { adventure } from './adventure';
import { craftBodyRunes } from './craft-body-runes';
import { fishSharks } from './fish-sharks';
import { killChaosDruids } from './kill-chaos-druids';
import { targets } from './pickpocket';
import { createArtisanTrainer } from './quests/artisan-training';
import { trainAgility } from './train-agility-gnome';
import { trainCows } from './train-cows';
import { trainHillGiants } from './train-hill-giants';
import { requireFreshSupply } from './supply-freshness';
import { trainAdditionalSkill } from './training-supplies';
import type { TaskCheckpoint } from './update-checkpoint';

/** Run the selected catalog trainer with the prerequisite's own target.
 * The parent's environment may describe an entirely different activity. */
export async function trainSkill(ctx: ScriptContext, task: ActivityId, skill: TrainingSkill, level: number,
    checkpoint?: TaskCheckpoint) {
    const meta = activity(task);
    if (meta.provider !== 'skill' || !meta.trains?.includes(skill) || !Number.isInteger(level) || level < 1 || level > 99)
        throw new Error(`Unsupported training request for ${skill} ${level} via ${task}.`);
    const { sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life)
            throw new Error(`${skill} training requires fresh state in the same life.`);
        requireFreshSupply(sdk.getStateAge(), `${skill} training requires fresh state in the same life.`);
        return s;
    }
    if (skillLevel(current(), skill) >= level) return;
    const check: TaskCheckpoint = async () => {
        current();
        await checkpoint?.();
        current();
    };
    check.isRequested = checkpoint?.isRequested;
    async function train() {
        switch (skill) {
            case 'Woodcutting':
                return createArtisanTrainer(ctx, { checkpoint: check }).trainWoodcutting(level, woodcuttingSelection(task));
            case 'Fletching':
                return createArtisanTrainer(ctx, { checkpoint: check }).trainFletching(level, fletchingSelection('train-fletching'));
            case 'Crafting':
                return createArtisanTrainer(ctx, { checkpoint: check }).trainStandaloneCrafting(level);
            case 'Agility': return trainAgility(ctx, level, check);
            case 'Hitpoints': return adventure(ctx, check).trainHitpoints(level);
            case 'Thieving': {
                const target = targets[task];
                if (!target) throw new Error('Unknown pickpocket trainer ' + task);
                await adventure(ctx, check).pickpocket(target, false, undefined, undefined, level);
                return;
            }
            case 'Fishing': case 'Cooking':
                return fishSharks(ctx, meta.trains!.includes('Cooking'), check,
                    task.includes('-guild') ? 'guild' : 'catherby', undefined, { skill, level });
            case 'Runecraft': return craftBodyRunes(ctx, check, level);
            case 'Ranged': return trainHillGiants(ctx, check, undefined, true, level);
            case 'Attack': case 'Strength': case 'Defence': {
                const goal: MeleeGoal = { type: 'melee-levels', levels: { [skill]: level }, style: 'Balanced' };
                if (task === 'train-hill-giants') return trainHillGiants(ctx, check, goal, false);
                if (task === 'kill-chaos-druids') return killChaosDruids(ctx, check, goal);
                return trainCows(ctx, check, goal);
            }
            case 'Prayer': case 'Magic': case 'Firemaking': case 'Herblore':
                return trainAdditionalSkill(ctx, skill, level, check, current);
            default: throw new Error('Use the dedicated provider for ' + skill);
        }
    }
    const interrupted = skill === 'Agility' ? undefined : interruptedGnomeLap(current().player);
    if (interrupted) {
        // Target the observed level so the existing trainer finishes just this
        // lap, verifies each landing and leaves the stronghold before banking.
        const target = skillLevel(current(), 'Agility');
        auditEvent('decision', 'resume-gnome-lap', { task, obstacle: interrupted.name, target });
        await trainAgility(ctx, target, check);
        current();
    }
    await train();
    const observed = skillLevel(current(), skill);
    auditEvent('check', 'training-level', { task, skill, level, observed });
    if (observed < level) throw new Error(`${task} stopped at ${skill} ${observed}, still need ${level}.`);
}
