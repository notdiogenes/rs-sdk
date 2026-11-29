import { createDashboardRuntime } from './dashboard-runtime';
import { startDashboardWeb } from './dashboard-web';
import { handleWorkerRequest } from './dashboard-worker-api';

export type { Bot, ControlActivity, Snapshot } from './dashboard-runtime';

const [botsDir, configDir] = process.argv.slice(2);
if (!botsDir || !configDir) throw new Error('Expected the bot directory and control config directory');

// Compatibility entry point for installations that have not yet split the services.
const runtime = await createDashboardRuntime(botsDir, configDir);
await startDashboardWeb(runtime.runtimeDir, request => handleWorkerRequest(request, runtime.execution));
