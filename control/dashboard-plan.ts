import { fletchingSelection, isFletchingTask } from './fletching-selection';
import { woodcuttingSelection } from './woodcutting-routes';
import { nextRequirement, type RequirementSource } from './requirements';
import { gnomeAgilityObstacle, gnomeCourse } from './gnome-agility-course';
import { bankLocations } from './bank-locations';
import type { BotWorldState } from '../sdk/types';
import { meleeGoalMet, parseMeleeGoal } from './melee-training';
import { upgradeActivityOptions } from './dashboard-activity-compatibility';
import { activity, activityIds, activityOptionsFor, finishContract, finishModesFor, initialSettingsVersion, isActivity, inTutorialDestination,
    onTutorial, parseActivityOptions, trainingSkills,
    type ActivityId, type ActivityOptions, type Finish, type FinishCondition, type Requirement, type TrainingSkill } from './dashboard-task-catalog';

export type { Finish } from './dashboard-task-catalog';
export type Step = { task: ActivityId; finish: Finish; requirements: Requirement[]; options?: ActivityOptions; configurationVersion?: number };
export type Work = { task: ActivityId; finish: Finish; inserted: boolean; reason?: string; options?: ActivityOptions };
export type VerifiedFinish = { condition: FinishCondition; observed: FinishObservation; source: string; items?: readonly number[] };
export type FinishBaselines = Record<string, FinishObservation>;
type StepDecision = { work: Work } | { completion: VerifiedFinish };
export type PlanRepeat =
    | { type: 'forever' }
    | { type: 'cycles'; cycles: number }
    | { type: 'minutes'; minutes: number }
    | { type: 'level'; skill: TrainingSkill; level: number };
export type RoutineLink = { name: string; revision: string };
export type ActivityRoutine = { name: string; revision?: string; steps: Step[]; repeat?: PlanRepeat };

export function finishConditions(finish: Finish): FinishCondition[] {
    const { version: _version, anyOf, ...primary } = finish;
    return [primary, ...anyOf ?? []];
}

export function finishConditionOf<T extends FinishCondition['type']>(finish: Finish, type: T) {
    return finishConditions(finish).find(condition => condition.type === type) as Extract<FinishCondition, { type: T }> | undefined;
}

export class PlanConfigurationConflict extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PlanConfigurationConflict';
    }
}

const isLevel = (value: unknown): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 99;
const isSkill = (value: unknown): value is TrainingSkill =>
    trainingSkills.some(skill => skill === value);

function fields(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a plan step or requirement.');
    return value as Record<string, unknown>;
}

export function parsePlanRepeat(value: unknown, steps: readonly Step[]): PlanRepeat | undefined {
    if (value == null) return;
    const repeat = fields(value);
    if (steps.some(step => step.finish.type === 'forever')) {
        throw new Error('Give every activity a finish condition before repeating the plan.');
    }
    if (repeat.type === 'forever') return { type: 'forever' };
    if (repeat.type === 'level' && isSkill(repeat.skill) && isLevel(repeat.level)) {
        return { type: 'level', skill: repeat.skill, level: repeat.level };
    }
    if (repeat.type === 'cycles' && typeof repeat.cycles === 'number' && Number.isSafeInteger(repeat.cycles) &&
        repeat.cycles >= 1 && repeat.cycles <= 10_000) return { type: 'cycles', cycles: repeat.cycles };
    if (repeat.type === 'minutes' && typeof repeat.minutes === 'number' && Number.isSafeInteger(repeat.minutes) &&
        repeat.minutes >= 1 && repeat.minutes <= 10_080) return { type: 'minutes', minutes: repeat.minutes };
    throw new Error('Choose a valid repeat goal. Use 1–10,000 cycles, 1–10,080 minutes, or a skill level from 1 to 99.');
}

function parseRequirement(value: unknown): Requirement {
    const req = fields(value);
    if (req.type === 'level' && isSkill(req.skill) && isLevel(req.level)) {
        return { type: 'level', skill: req.skill, level: req.level };
    }
    if (req.type === 'quest' && isActivity(req.task) && activity(req.task).journal) {
        return { type: 'quest', task: req.task };
    }
    throw new Error('Choose a supported quest or a skill level between 1 and 99.');
}

function inRange(value: unknown, { min, max }: { min: number; max: number }): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

type FinishKind = FinishCondition['type'];
type Condition<Type extends FinishKind> = Extract<FinishCondition, { type: Type }>;
type FinishObservation = number | string | Record<string, number>;
type FinishRule<Type extends FinishKind> = {
    parse(ending: Record<string, unknown>, meta: ReturnType<typeof activity>, ranged?: boolean): Condition<Type> | undefined;
    baseline?(condition: Condition<Type>, state: BotWorldState): FinishObservation;
    observe?(condition: Condition<Type>, work: Work, state: BotWorldState, elapsedMs: number,
        baseline?: FinishObservation): FinishObservation | undefined;
};

export function atFinishPoint(work: Work, state: BotWorldState, activityFor = activity) {
    const meta = activityFor(work.task);
    const finish = meta.finishAt;
    if (!finish) return true;
    const player = state.player;
    if (finish === 'gnome-lap-start') {
        return !!player && player.level === 0 && gnomeAgilityObstacle(player) === gnomeCourse.log;
    }
    if (finish.bank) {
        const bank = bankLocations[finish.bank];
        if (!player || player.level !== 0 || Math.max(Math.abs(player.worldX - bank.x), Math.abs(player.worldZ - bank.z)) > 4) return false;
    }
    const outputs = 'depositItemIds' in finish ? finish.depositItemIds : finish.depositOutput ? meta.bankStockIds : undefined;
    return !outputs || Array.isArray(state.inventory) && !outputs.some(id => state.inventory.some(item => item.id === id && item.count > 0));
}

const finishRules: { [Type in FinishKind]: FinishRule<Type> } = {
    'melee-levels': {
        parse(ending, _meta, ranged) {
            if (ranged) throw new Error('Choose a Ranged target for this training method.');
            return parseMeleeGoal(ending);
        },
        observe(condition, _work, state) {
            if (meleeGoalMet(condition, state.skills)) return Object.fromEntries(state.skills.flatMap(skill =>
                Object.hasOwn(condition.levels, skill.name) ? [[skill.name, skill.baseLevel]] : []));
        },
    },
    complete: {
        parse: () => ({ type: 'complete' }),
        observe(_condition, work, state) {
            const complete = work.task === 'skip-tutorial'
                ? !!state.player && inTutorialDestination(state.player.worldX, state.player.worldZ, state.player.level)
                : questComplete(state, work.task);
            return complete ? 'complete' : undefined;
        },
    },
    'essence-exhausted': { parse: () => ({ type: 'essence-exhausted' }) },
    forever: { parse: () => ({ type: 'forever' }) },
    'bank-stock': {
        parse(ending) {
            if (inRange(ending.quantity, finishContract.conditions['bank-stock'].quantity)) return { type: 'bank-stock', quantity: ending.quantity };
        },
    },
    'shark-stock-low': {
        parse(ending) {
            if (inRange(ending.quantity, finishContract.conditions['shark-stock-low'].quantity)) return { type: 'shark-stock-low', quantity: ending.quantity };
            throw new Error('Choose a low-stock threshold of 0–100,000 cooked sharks.');
        },
    },
    minutes: {
        parse(ending) {
            if (inRange(ending.minutes, finishContract.conditions.minutes.minutes)) return { type: 'minutes', minutes: ending.minutes };
        },
        baseline: () => 0,
        observe(condition, work, state, elapsedMs, baseline) {
            const minutes = Math.floor((elapsedMs - (typeof baseline === 'number' ? baseline : 0)) / 60_000);
            if (minutes >= condition.minutes && atFinishPoint(work, state)) return minutes;
        },
    },
    level: {
        parse(ending, meta, ranged) {
            if (isSkill(ending.skill) && meta.trains?.includes(ending.skill) && inRange(ending.level, finishContract.conditions.level.level)) {
                if (ranged !== undefined && (ending.skill === 'Ranged') !== ranged) {
                    throw new Error('Choose a skill for the selected training method.');
                }
                if (meta.minimumFinishLevel !== undefined && ending.level < meta.minimumFinishLevel) {
                    throw new Error(`Choose a target of ${ending.skill} ${meta.minimumFinishLevel} or higher for ${meta.label}.`);
                }
                return { type: 'level', skill: ending.skill, level: ending.level };
            }
        },
        observe(condition, work, state) {
            const observed = skillLevel(state, condition.skill);
            if (observed >= condition.level && atFinishPoint(work, state)) return observed;
        },
    },
};

function parseFinishCondition(ending: Record<string, unknown>, task: ActivityId, ranged?: boolean): FinishCondition {
    const meta = activity(task);
    const modes = finishModesFor(meta);
    const type = modes.find(mode => mode === ending.type);
    const parsed = type && finishRules[type].parse(ending, meta, ranged);
    if (parsed) return parsed;
    if (modes.length === 1 && modes[0] === 'bank-stock') throw new Error(`Choose a target of 1–100,000 ${meta.bankStockItem} in the bank.`);
    throw new Error('Choose a valid finish condition for each activity. Durations must be 1–10,080 minutes.');
}

function parseStepFinish(task: ActivityId, raw: unknown, options: ActivityOptions | undefined, final: boolean) {
    const fieldsForFinish = fields(raw);
    const { version, anyOf } = fieldsForFinish;
    if ((version !== undefined || anyOf !== undefined) && version !== finishContract.version) {
        throw new Error('This finish rule uses an unsupported schema version.');
    }
    const modern = version === finishContract.version;
    const combat = activity(task).options?.some(option => option.id === 'meleeStyle');
    const ranged = modern && combat ? options?.rangedTraining === true : undefined;
    if (modern && ((ranged && options?.meleeStyle) || (!ranged && (options?.allowedRangedAmmo || options?.blockedRangedAmmo)) ||
        (options?.allowedRangedAmmo && options?.blockedRangedAmmo))) throw new Error('Choose settings for the active combat method and ammo policy.');
    const primary = parseFinishCondition(fieldsForFinish, task, ranged);
    if (primary.type === 'forever' && !final) throw new Error('An indefinite grind must be the final activity.');
    if (anyOf !== undefined && (!Array.isArray(anyOf) || anyOf.length > finishContract.maxAlternates)) {
        throw new Error(`Choose up to ${finishContract.maxAlternates} alternate finish conditions.`);
    }
    const alternates = (Array.isArray(anyOf) ? anyOf : []).map(rawAlternate => {
        const alternate = fields(rawAlternate);
        if (alternate.anyOf !== undefined || alternate.version !== undefined || alternate.type === 'forever') {
            throw new Error('Choose a single supported condition for each alternate.');
        }
        return parseFinishCondition(alternate, task, ranged);
    });
    if (modern && options?.finishOnEssenceExhausted && primary.type !== 'essence-exhausted' &&
        !alternates.some(condition => condition.type === 'essence-exhausted')) alternates.push({ type: 'essence-exhausted' });
    const conditions = [primary, ...alternates];
    const types = new Set(conditions.map(condition => condition.type === 'melee-levels' ? 'level' : condition.type));
    if (types.size !== conditions.length || alternates.length > finishContract.maxAlternates) {
        throw new Error('Choose each finish condition once.');
    }
    const enabled = { ...options };
    if (types.has('shark-stock-low')) enabled.banking = true;
    if (modern) {
        delete enabled.finishOnEssenceExhausted;
        for (const condition of conditions) {
            if (condition.type !== 'melee-levels') continue;
            if (condition.style && condition.style !== 'Balanced') enabled.meleeStyle ??= condition.style;
            delete condition.style;
        }
    }
    const finish: Finish = modern ? { ...primary, version, ...(alternates.length && { anyOf: alternates }) } : primary;
    return { finish, options: Object.keys(enabled).length ? enabled : undefined };
}

export function parseSteps(value: unknown): Step[] {
    if (!Array.isArray(value) || !value.length || value.length > 12) throw new Error('Add between 1 and 12 activities.');
    return value.map((entry, index) => {
        const { task, finish, requirements = [], options } = fields(entry);
        if (!isActivity(task) || ['Setup', 'Legacy'].includes(activity(task).category)) {
            throw new Error('Choose an activity from the plan catalog.');
        }
        if (!Array.isArray(requirements) || requirements.length > 4) throw new Error('Use at most four requirements per activity.');
        const parsed = requirements.map(parseRequirement);
        if (parsed.some(req => req.type === 'quest' && req.task === task)) throw new Error('A quest cannot require itself.');
        const meta = activity(task);
        const parsedFinish = parseStepFinish(task, finish, parseActivityOptions(task, options), index === value.length - 1);
        return {
            task, requirements: parsed, configurationVersion: meta.settingsVersion ?? initialSettingsVersion,
            ...(parsedFinish.options && { options: parsedFinish.options }), finish: parsedFinish.finish,
        };
    });
}

export function checkStepCompatibility(saved: Step): { status: 'compatible'; step: Step; migrated: boolean } | { status: 'review'; reason: string } {
    if (!isActivity(saved.task)) return { status: 'review', reason: 'This activity is no longer available. Choose another activity.' };
    const meta = activity(saved.task);
    try {
        const options = upgradeActivityOptions(meta.label, meta, saved.configurationVersion, saved.options);
        const step = parseSteps([{ ...saved, options }])[0]!;
        return { status: 'compatible', step, migrated: (saved.configurationVersion ?? initialSettingsVersion) !== step.configurationVersion };
    } catch (error) {
        return { status: 'review', reason: error instanceof Error ? error.message : 'Review the saved activity settings before continuing.' };
    }
}

function skillLevel(state: BotWorldState, name: TrainingSkill) {
    const result = state.skills.find(skill => skill.name === name)?.baseLevel;
    if (result === undefined || result < 1) throw new Error(`Waiting for ${name} game data.`);
    return result;
}

function questComplete(state: BotWorldState, id: ActivityId) {
    const journal = activity(id).journal;
    const progress = journal && state.questJournal?.[journal];
    if (!progress) throw new Error(`Waiting for the journal entry for ${activity(id).label}.`);
    return progress === 'complete';
}

export function finishEvidence(condition: FinishCondition, observed: FinishObservation, items?: readonly number[]): VerifiedFinish {
    const rule = finishContract.conditions[condition.type];
    return { condition, observed, source: 'evidence' in rule ? rule.evidence : 'activity state', ...(items && { items }) };
}

const baselineKey = (condition: FinishCondition) => JSON.stringify(condition);

export function captureFinishBaselines(work: Work, state: BotWorldState, previous?: FinishBaselines): FinishBaselines | undefined {
    const baselines: FinishBaselines = {};
    for (const condition of finishConditions(work.finish)) {
        const capture = finishRules[condition.type].baseline as FinishRule<FinishKind>['baseline'];
        if (!capture) continue;
        const key = baselineKey(condition);
        baselines[key] = previous?.[key] ?? capture(condition, state);
    }
    return Object.keys(baselines).length ? baselines : undefined;
}

export function evaluateFinish(work: Work, state: BotWorldState, elapsedMs: number, baselines?: FinishBaselines,
    checkBank = false): VerifiedFinish | undefined {
    let waiting: unknown;
    for (const condition of finishConditions(work.finish)) {
        try {
            if (checkBank && condition.type === 'bank-stock' && state.bank?.isOpen) {
                const ids = activity(work.task).bankStockIds;
                if (!ids?.length || !Array.isArray(state.bank.items)) continue;
                const stock = state.bank.items.filter(item => ids.includes(item.id));
                if (stock.some(item => !Number.isSafeInteger(item.count) || item.count < 0)) continue;
                const observed = stock.reduce((total, item) => total + item.count, 0);
                if (Number.isSafeInteger(observed) && observed >= condition.quantity) return finishEvidence(condition, observed, ids);
            }
            const observe = finishRules[condition.type].observe as FinishRule<FinishKind>['observe'];
            const observed = observe?.(condition, work, state, elapsedMs, baselines?.[baselineKey(condition)]);
            if (observed !== undefined) return finishEvidence(condition, observed);
        } catch (error) { waiting ??= error; }
    }
    if (waiting) throw waiting;
}

export function finished(work: Work, state: BotWorldState, elapsedMs: number) {
    return !!evaluateFinish(work, state, elapsedMs);
}

function met(req: Requirement, state: BotWorldState) {
    return req.type === 'level' ? skillLevel(state, req.skill) >= req.level
        : isActivity(req.task) && questComplete(state, req.task);
}

export function evaluateStep(saved: Step, state: BotWorldState, elapsedMs = 0, baselines?: FinishBaselines): StepDecision {
    const compatibility = checkStepCompatibility(saved);
    if (compatibility.status === 'review') throw new PlanConfigurationConflict(compatibility.reason);
    const { step } = compatibility;
    const player = state.player;
    if (!player) throw new Error('Waiting for live player data.');
    if (onTutorial(player.worldX, player.worldZ)) {
        return { work: { task: 'skip-tutorial', finish: { type: 'complete' }, inserted: true, reason: 'Leave Tutorial Island' } };
    }
    const finish = step.options?.finishOnEssenceExhausted && !finishConditionOf(step.finish, 'essence-exhausted')
        ? { ...step.finish, anyOf: [...step.finish.anyOf ?? [], { type: 'essence-exhausted' } as const] }
        : step.finish;
    const requested: Work = { task: step.task, finish, inserted: false, ...(step.options && { options: step.options }) };
    const completion = evaluateFinish(requested, state, elapsedMs, baselines, true);
    if (completion) return { completion };

    function sources(req: Requirement, visited: ReadonlySet<string>): RequirementSource<Requirement, Work>[] {
        if (req.type === 'quest') {
            if (!isActivity(req.task) || visited.has(req.task)) throw new Error('These quest requirements cannot be resolved.');
            const meta = activity(req.task);
            return [{ id: req.task, requires: meta.requirements,
                work: { task: req.task, finish: { type: 'complete' }, inserted: true, reason: `Requires ${meta.label}` },
            }];
        }
        const providers = activityIds.filter(id => {
            const meta = activity(id);
            return !visited.has(id) && meta.prerequisiteTraining !== false && meta.trains?.includes(req.skill);
        });
        const threshold = (id: ActivityId) => activity(id).requirements?.reduce((max, entry) =>
            entry.type === 'level' && entry.skill === req.skill ? Math.max(max, entry.level) : max, 1) ?? 1;
        const candidates = providers.filter(id => threshold(id) < req.level).sort((a, b) => threshold(b) - threshold(a));
        const best = candidates.find(id => (activity(id).requirements ?? []).every(entry => met(entry, state)));
        if (!best) {
            const fallback = candidates.at(-1);
            if (!fallback) throw new Error(`No activity can train ${req.skill} to ${req.level}.`);
            const earlier = activity(fallback).requirements?.find(requirement => !met(requirement, state));
            if (!earlier) throw new Error(`Cannot satisfy ${req.skill} ${req.level}.`);
            return [{ id: fallback, requires: [earlier],
                work: { task: fallback, finish: { type: 'level', skill: req.skill, level: req.level }, inserted: true,
                    reason: `Requires ${req.skill} ${req.level}` },
            }];
        }
        const unlocks = candidates.filter(id => threshold(id) > threshold(best) &&
            (activity(id).requirements ?? []).every(entry => entry.type === 'level' && entry.skill === req.skill || met(entry, state)))
            .map(threshold);
        const level = Math.min(req.level, ...unlocks);
        return [{ id: best,
            work: { task: best, finish: { type: 'level', skill: req.skill, level }, inserted: true,
                reason: `Requires ${req.skill} ${req.level}` },
        }];
    }

    // Meet fixed requirements in catalog order, then any requirements added by the user.
    const missing = [...(activity(step.task).requirements ?? []), ...step.requirements].find(req => !met(req, state));
    if (!missing) return { work: requested };
    const prerequisite = nextRequirement(missing, {
        key: req => req.type === 'level' ? `${req.skill}:${req.level}` : `quest:${req.task}`,
        met: req => met(req, state), sources,
    })?.source.work;
    if (!prerequisite) throw new Error('These quest or level requirements cannot be resolved.');
    let task = prerequisite.task;
    if (task === 'train-woodcutting' && activity(step.task).category === 'Woodcutting' &&
        woodcuttingSelection(step.task).mode === 'drop') {
        task = 'train-woodcutting-drop';
    }
    if (task === 'train-fletching' && isFletchingTask(step.task) && fletchingSelection(step.task).mode === 'drop') {
        task = 'fletch-auto-auto-drop';
    }
    const options = activityOptionsFor(task, step.options);
    return { work: { ...prerequisite, task, ...(options && { options }) } };
}

export function nextWork(saved: Step, state: BotWorldState, elapsedMs = 0): Work | null {
    const result = evaluateStep(saved, state, elapsedMs);
    return 'work' in result ? result.work : null;
}
