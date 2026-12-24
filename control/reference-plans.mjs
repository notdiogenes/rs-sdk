// Regenerate the contract cases from the pinned SDK planner.
import { solveToolkitRoute, warmToolkitPlanner } from '../sdk/navgrid/planner-engine';
import requests from '../sdk/native-pathfinder/requests.json';
import { writeFileSync } from 'node:fs';
warmToolkitPlanner();
const cases = Object.entries(requests).map(([name, request]) => {
    const reply = solveToolkitRoute(request);
    if (reply.error && reply.reason !== 'insufficient_transport_funds') throw new Error(name + ': ' + reply.error);
    return { name, request, plan: reply.plan, npcStand: reply.npcStand, reason: reply.reason, error: reply.error };
});
writeFileSync('sdk/native-pathfinder/expected.json', JSON.stringify(cases) + '\n');
