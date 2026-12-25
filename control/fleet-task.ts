import { executionContext } from '../sdk/execution-context';
import { runScript, type RunOptions, type RunResult, type ScriptContext, type ScriptFunction } from '../sdk/runner';

/** Importing an entry must never start a character. The adapter owns its connection. */
export type FleetTask = ((connection?: ScriptContext) => Promise<RunResult>) & { reconnect?: boolean };

export function defineFleetTask(script: ScriptFunction,
    options: Omit<RunOptions, 'connection' | 'disconnectAfter' | 'autoConnect'> = {},
    failed?: (result: RunResult) => void): FleetTask {
    const start: FleetTask = async connection => {
        const result = await runScript(script, { ...options, printState: connection ? false : options.printState, connection });
        if (!result.success) failed?.(result);
        return result;
    };
    if (options.onDisconnect === 'wait') start.reconnect = true;
    return start;
}

/** Resolve these inside a run. The same imported module can serve many accounts. */
export function taskEnv(): Readonly<Record<string, string | undefined>> {
    return executionContext.getStore()?.fleet?.env ?? process.env;
}

export function taskDirectory() {
    const fleet = executionContext.getStore()?.fleet;
    if (!fleet) return process.cwd();
    if (!fleet.cwd) throw new Error('Missing account working directory');
    return fleet.cwd;
}
