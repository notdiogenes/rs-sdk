import { checkStepCompatibility, evaluateFinish, evaluateStep, finished, nextWork } from './dashboard-plan';
import { activity, activityIds, finishContract, isActivity, type ActivityOptions } from './dashboard-task-catalog';
import type { MeleeGoal } from './melee-training';

export { workerPolicyVersion } from './dashboard-task-policy-contract';
export { activity, activityIds, isActivity, checkStepCompatibility, evaluateFinish, evaluateStep, finished, nextWork };
export const finishRulesVersion = finishContract.version;

// Both sides of a pair run under the same Fleet Desk policy process.
// The quest controller also verifies the two names, guild roles and fresh replies.
const heroesRun = 'fleet:' + crypto.randomUUID();

export function taskEnvironment(skill?: string, bankTarget?: number, options?: ActivityOptions, meleeGoal?: MeleeGoal,
    sharkStockLimit?: number): Record<`RS_ACTIVITY_${string}`, string> {
    return {
        RS_ACTIVITY_MELEE_GOAL: meleeGoal ? JSON.stringify(meleeGoal) : '',
        RS_ACTIVITY_MELEE_STYLE: options?.meleeStyle ?? '',
        RS_ACTIVITY_RANGED_TRAINING: options?.rangedTraining ? '1' : '',
        RS_ACTIVITY_BLOCKED_RANGED_AMMO: options?.blockedRangedAmmo ? JSON.stringify(options.blockedRangedAmmo) : '',
        RS_ACTIVITY_ALLOWED_RANGED_AMMO: options?.allowedRangedAmmo ? JSON.stringify(options.allowedRangedAmmo) : '',
        RS_ACTIVITY_SKILL: skill ?? '',
        RS_ACTIVITY_PENDING_FOOD_RESERVE: options?.pendingFoodReserve ? String(options.pendingFoodReserve) : '',
        RS_ACTIVITY_TRAINING_LEVEL: options?.trainingLevel ? String(options.trainingLevel) : '',
        RS_ACTIVITY_SMITHING_LEVEL: options?.smithingGoal ? String(options.smithingGoal.level) : '',
        RS_ACTIVITY_IRON_RESERVE: options?.smithingGoal ? String(options.smithingGoal.reserveIron) : '',
        RS_ACTIVITY_BANK_TARGET: bankTarget === undefined ? '' : String(bankTarget),
        RS_ACTIVITY_MINING_SITE: options?.miningSite ?? '',
        RS_ACTIVITY_PICKPOCKET_COORDINATE: options?.coordinatePockets ? '1' : '',
        RS_ACTIVITY_PICKPOCKET_ALCH: options?.stunAlchemy ? '1' : '',
        RS_ACTIVITY_PICKPOCKET_BANKING: options?.banking ? '1' : '',
        RS_ACTIVITY_SHARK_STOCK_LIMIT: sharkStockLimit === undefined ? '' : String(sharkStockLimit),
        RS_ACTIVITY_TICK_MANIPULATION: options?.tickManipulation ? '1' : '',
        RS_ACTIVITY_HEROES_PARTNER: options?.arravPartner ?? '',
        RS_ACTIVITY_HEROES_RUN: options?.arravPartner ? heroesRun : '',
        RS_ACTIVITY_ARRAV_PARTNER: options?.arravPartner ?? '',
        RS_ACTIVITY_ARRAV_BLACK_ARM: options?.arravBlackArm ? '1' : '',
    };
}
