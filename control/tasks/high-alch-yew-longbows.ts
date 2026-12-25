import { runScript, type ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { reportTaskActivity } from '../dashboard-task-activity';
import { alchYewLongbows } from './yew-longbow-alchemy';

export function runFleetTask(connection?: ScriptContext) {
    return runScript(ctx => alchYewLongbows(ctx, auditEvent, reportTaskActivity), { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
