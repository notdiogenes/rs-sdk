import { runScript } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { adventure } from './adventure';
import { leaveTutorial } from './tutorial';

reportTaskActivity('Connecting to the game to pickpocket men in Lumbridge');
const result = await runScript(async ctx => {
    await leaveTutorial(ctx);
    await adventure(ctx).pickpocket('men');
}, { printState: false });

if (!result.success) process.exitCode = 1;
