import assert from 'node:assert/strict';
import { executionContext } from '../../sdk/execution-context';
import { runScript } from '../../sdk/runner';
import { runFleetTravel } from '../dashboard-command-actions';

const scenario = process.argv[2];
const result = await runScript(async ({ sdk, bot }) => {
    await sdk.waitForReady();
    const travel = (x: number, y: number) => runFleetTravel({ sdk, bot }, { action: 'travel', x, y, level: 0 }, console.log);
    const enter = () => {
        if (scenario !== 'browser') return travel(3495, 3489);
        // Keep the actual engine state, but model an external SDK omitting its journal after login.
        const read = sdk.getState.bind(sdk);
        assert.equal(read()?.questJournal?.[8115], 'complete');
        sdk.getState = () => {
            const state = read();
            return state && { ...state, questJournal: undefined };
        };
        const parent = executionContext.getStore();
        return executionContext.run({ ...parent, signal: parent?.signal ?? new AbortController().signal,
            travelCompletions: new Set([8115]) }, () => travel(3510, 3480));
    };
    // Reaching Canifis alone misses a gate that carried us through, back, then through again.
    const gates: number[] = [];
    const interact = sdk.sendInteractLoc.bind(sdk);
    sdk.sendInteractLoc = async (...args) => {
        if (args[2] === 3444 || args[2] === 3445) gates.push(args[2]);
        return interact(...args);
    };
    let talks = 0;
    const talk = sdk.sendInteractNpc.bind(sdk);
    sdk.sendInteractNpc = async (...args) => {
        if (sdk.getState()?.nearbyNpcs.find(n => n.index === args[0])?.id === 1049) talks++;
        return talk(...args);
    };
    // Interrupt the first warning in the actual engine, without changing quest state.
    let interrupted = false;
    const click = sdk.sendClickDialog.bind(sdk);
    sdk.sendClickDialog = async option => {
        if (scenario === 'interrupted' && talks === 1 && !interrupted) {
            interrupted = true;
            return sdk.sendCloseModal();
        }
        return click(option);
    };
    if (scenario === 'incomplete') {
        await assert.rejects(enter(), /Priest in Peril|No travel route/i);
        assert.equal(talks, 0);
        return;
    }
    assert.equal((await enter()).status, 'succeeded');
    assert.equal(interrupted, scenario === 'interrupted');
    assert.equal(talks, scenario === 'direct' ? 0 : scenario === 'lost' || interrupted ? 2 : 1);
    if (scenario === 'surface') assert.deepEqual(gates, [3444, 3445]);
    if (scenario === 'repeat') {
        assert.equal((await travel(3405, 3506)).status, 'succeeded');
        assert.equal((await enter()).status, 'succeeded');
        assert.equal(talks, 1);
        assert.deepEqual(gates, [3445, 3444, 3444, 3445]);
    }
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
