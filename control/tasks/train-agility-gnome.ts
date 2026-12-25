import { taskEnv } from '../fleet-task';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { runScript, type ScriptContext } from '../../sdk/runner';
import { gnomeAgilityObstacle, gnomeCourse, type CourseStep } from '../gnome-agility-course';
import { reportTaskActivity } from '../dashboard-task-activity';
import { enterGnomeStronghold, leaveGnomeStronghold } from './gnome-stronghold';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

// The east pipe has its own server-side occupancy check.
const alternatePipe: Pick<CourseStep, 'approach' | 'locations'> = {
    approach: [2487, 3430],
    locations: [{ id: 4058, at: [2487, 3431] }],
};

async function attemptObstacle({ bot, sdk }: ScriptContext, step: CourseStep, route: Pick<CourseStep, 'approach' | 'locations'> = step) {
    const [x, z] = route.approach;
    const before = sdk.getState();
    if (!before?.player) throw new Error('No player state at the Gnome Stronghold course.');
    const { level, lifeId } = before.player;
    const approach = await bot.walkTo(x, z, 0);
    if (!approach.success) {
        if (route === alternatePipe) {
            auditEvent('check', 'gnome-agility-obstacle', { obstacle: step.name, outcome: 'alternate-unreachable', message: approach.message });
            return undefined;
        }
        throw new Error(step.activity + '. ' + approach.message);
    }
    const targets = await sdk.scanNearbyLocs(6);
    const target = targets.find(loc => (loc.level === level || step === gnomeCourse.log) &&
        route.locations.some(({ id, at }) => loc.id === id && loc.x === at[0] && loc.z === at[1]));
    if (!target && route === alternatePipe) {
        auditEvent('check', 'gnome-agility-obstacle', { obstacle: step.name, outcome: 'alternate-not-observed' });
        return undefined;
    }
    if (!target && step !== gnomeCourse.log) {
        throw new Error('Could not find the Gnome Stronghold obstacle ' + step.name + ' on plane ' + level + '.');
    }
    // The map stores the balance log on its bridge plane. A ground-plane scan
    // may omit it even though its live operation is reachable from below.
    const loc = target ?? { id: 2295, x: 2474, z: 3435 };

    const xp = sdk.getSkill('Agility')?.experience ?? 0;
    const action = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1);
    const landed = action.success ? await sdk.waitForCondition(s => {
        const player = s.player;
        const gained = s.skills.some(skill => skill.name === 'Agility' && skill.experience > xp);
        return !player || player.isDead || player.lifeId !== lifeId ||
            (gained && gnomeAgilityObstacle(player) !== step);
    }, 14_000, { expectedTimeout: true }).catch(() => null) : null;

    const after = sdk.getState();
    if (!after?.player || after.player.isDead || after.player.lifeId !== lifeId) {
        throw new Error('The character died or changed sessions while training Agility.');
    }
    const gained = (sdk.getSkill('Agility')?.experience ?? 0) - xp;
    auditEvent('check', 'gnome-agility-obstacle', {
        obstacle: step.name, outcome: landed && gained > 0 ? 'complete' : 'unconfirmed', xp: gained,
        target: { id: loc.id, x: loc.x, z: loc.z, observed: !!target }, dispatch: action.message,
        before: auditFrame(before), after: auditFrame(after),
    });
    return !!landed && gained > 0;
}

export async function trainAgility(ctx: ScriptContext, targetLevel: number, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    const start = sdk.getState()?.player;
    if ((sdk.getSkill('Agility')?.baseLevel ?? 0) < targetLevel && start?.level === 0) {
        reportTaskActivity('Travel to the Gnome Stronghold');
        await enterGnomeStronghold(ctx);
    }
    let lastStep: CourseStep | undefined;
    let failures = 0;
    while (true) {
        const player = sdk.getState()?.player;
        if (!player || player.isDead) throw new Error('The character is unavailable for Agility training.');
        const step = gnomeAgilityObstacle(player);
        if (!step) throw new Error('Start on ground level or inside the Gnome Stronghold course.');
        if (step === gnomeCourse.log && player.level === 0 && (sdk.getSkill('Agility')?.baseLevel ?? 0) >= targetLevel) break;
        if (step !== lastStep) {
            reportTaskActivity(step.activity);
            auditEvent('phase', 'gnome-agility-' + step.name);
            lastStep = step;
            failures = 0;
        }
        await bot.dismissBlockingUI();
        const retry = step === gnomeCourse.pipe && failures === 1;
        if (retry) reportTaskActivity(step.activity,{
            decision:`Attempt ${failures + 1} · alternate pipe approach at ${alternatePipe.approach.join(', ')}`,
        });
        const alternate = retry
            ? await attemptObstacle(ctx, step, alternatePipe) : undefined;
        if (alternate ?? await attemptObstacle(ctx, step)) {
            failures = 0;
            await checkpoint?.();
        } else if (++failures >= 3) {
            throw new Error('No verified progress on the Gnome Stronghold obstacle ' + step.name + ' after three attempts.');
        }
    }
    reportTaskActivity('Leave Gnome Stronghold after the final lap');
    await leaveGnomeStronghold(ctx);
    auditEvent('milestone', 'gnome-agility-target-reached', { level: sdk.getSkill('Agility')?.baseLevel, targetLevel });
}

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connect to the game for Gnome Stronghold Agility');
    const level = taskEnv().RS_PLANNED === '1' ? Infinity : 15;
    return runScript(withTaskUpdateCheckpoints((ctx, checkpoint) => trainAgility(ctx, level, checkpoint)), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
