import { expect, spyOn, test } from 'bun:test';
import { requestToolkitRoute } from '../navgrid/planner-client';
import { solveToolkitRoute, warmToolkitPlanner } from '../navgrid/planner-engine';
import { handleToolkitPlannerRequest } from '../navgrid/planner-service';
import type { PlanOpts } from '../navgrid/levels';

const wanderer = { from: { x: 3222, z: 3221, level: 0 }, to: { x: 2656, z: 3283, level: 0 } };
const biohazard = { from: { x: 2615, z: 3332, level: 0 }, to: { x: 3203, z: 3397, level: 0 } };

test('shared requests keep their separate capabilities and match the local toolkit solver', async () => {
    warmToolkitPlanner();
    const requests = [
        { ...wanderer, opts: { graph: 'v3', maxPortals: 6, maxMs: 8000, transports: { coins: 0, quests: [] }, teleports: {} } },
        { ...biohazard, opts: {
            graph: 'v3', maxPortals: 6, maxMs: 8000, transports: { coins: 210, quests: [] },
            teleports: { inv: new Map([[554, 3], [556, 1]]), deny: new Set(['varrock']), only: new Set(['lumbridge']) },
        } },
    ] satisfies Array<typeof wanderer & { opts: PlanOpts }>;
    const expected = requests.map((request, id) => solveToolkitRoute({ ...request, id }).plan);
    expect(expected.every(plan => plan?.length)).toBe(true);
    const socket = process.env.RS_TOOLKIT_PLANNER_SOCKET;
    const intercept = async (...[url, init]: Parameters<typeof globalThis.fetch>) => {
        expect(init && 'unix' in init && init.unix).toBe('/fleet/toolkit.sock');
        return handleToolkitPlannerRequest(new Request(url, init), query => {
            expect(query.opts.transports).toEqual(requests.find(item => item.from.x === query.from.x)!.opts.transports);
            expect(query.opts.teleports).toEqual(query.from.x === wanderer.from.x ? {} : {
                inv: { 554: 3, 556: 1 }, deny: ['varrock'], only: ['lumbridge'],
            });
            return solveToolkitRoute(query);
        });
    };
    const fetch = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(intercept, {
        preconnect: globalThis.fetch.preconnect,
    }));
    process.env.RS_TOOLKIT_PLANNER_SOCKET = '/fleet/toolkit.sock';
    try {
        const replies = await Promise.all(requests.map(({ from, to, opts }) => requestToolkitRoute(from, to, opts)));
        expect(replies.map(reply => reply.plan)).toEqual(expected);
        expect(replies.map(reply => reply.shared?.pid)).toEqual([process.pid, process.pid]);
        expect(replies[0]?.id).not.toBe(replies[1]?.id);
        expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
        fetch.mockRestore();
        if (socket === undefined) delete process.env.RS_TOOLKIT_PLANNER_SOCKET;
        else process.env.RS_TOOLKIT_PLANNER_SOCKET = socket;
    }
}, 30_000);

test('drops an expired queued route before searching', async () => {
    const reply = await handleToolkitPlannerRequest(new Request('http://toolkit-planner/route', {
        method: 'POST', body: JSON.stringify({ id: 42, ...wanderer, opts: {}, queuedAt: 0, queueDeadline: 1 }),
    }), () => { throw new Error('Expired routes must never reach the solver'); });
    expect(await reply.json()).toMatchObject({ id: 42, plan: null, reason: 'route_search_unavailable',
        error: 'The shared toolkit planner queue timed out.' });
});
