import { runScript } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { alchYewLongbows } from './yew-longbow-alchemy';

const result = await runScript(ctx => alchYewLongbows(ctx, auditEvent), { printState: false });
if (!result.success) process.exitCode = 1;
