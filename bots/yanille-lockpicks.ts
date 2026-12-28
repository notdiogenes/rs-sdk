// From Yanille bank. One inventory by default. --count=N banks exactly N new picks.
import { runScript } from '../sdk/runner';
import { collect } from '../control/tasks/yanille-lockpicks';

if (import.meta.main) {
    const arg = process.argv.find(a => a.startsWith('--count='))?.slice(8);
    const run = await runScript(ctx => collect(ctx, arg === undefined ? undefined : Number(arg)), { printState: false });
    if (!run.success) process.exitCode = 1;
}
