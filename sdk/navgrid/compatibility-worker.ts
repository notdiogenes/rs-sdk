// Used only for graph modes or very long grid searches outside native coverage.
import { parentPort } from 'node:worker_threads';
import { handleToolkitPlannerRequest } from './planner-service';
import { installToolkitTransports } from './levels';

let catalog: string | undefined;
parentPort!.on('message', async ({ id, body, text }: { id: number; body: string; text?: string }) => {
    try {
        if (text !== undefined && text !== catalog) {
            installToolkitTransports(JSON.parse(text));
            catalog = text;
        }
        const response = await handleToolkitPlannerRequest(new Request('http://toolkit/route', { method: 'POST', body }));
        parentPort!.postMessage({ id, status: response.status, reply: await response.text() });
    } catch {
        parentPort!.postMessage({ id, status: 503, reply: '' });
    }
});
