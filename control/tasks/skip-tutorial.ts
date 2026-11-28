import { runScript } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { leaveTutorial } from './tutorial';

reportTaskActivity('Connecting to the game to leave Tutorial Island');
const result = await runScript(leaveTutorial, { printState: false, timeout: 90_000 });

if (!result.success) process.exitCode = 1;
