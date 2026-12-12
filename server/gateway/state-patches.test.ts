import { expect, test } from 'bun:test';
import { StatePublisher, applyPatch } from './state-patches';
import { repeatsLastFanout } from './state-fanout';
import type { BotWorldState } from './types';

test('native patch preserves old subscriber snapshots, same-tick changes and removed fields', () => {
    const publisher = new StatePublisher();
    const current = { tick: 1, revision: 1, skills: [{ level: 5 }], ack: 3 as number | undefined };
    const send = () => JSON.parse(JSON.stringify(publisher.next(current)));
    const first = send();
    expect(first.sequence).toBe(1);
    const duplicate = applyPatch(first.state, 1, send()) as BotWorldState;
    expect(repeatsLastFanout(first.state, duplicate)).toBeTrue();
    current.ack = undefined;
    current.revision++;
    const diff = send();
    expect(diff).toEqual({ type: 'state_patch', base: 2, changes: { revision: 2 }, removed: ['ack'] });
    const next = applyPatch(duplicate, 2, diff);
    expect(next).toEqual(JSON.parse(JSON.stringify(current)));
    expect(first.state.ack).toBe(3);
    expect(repeatsLastFanout(duplicate, next!)).toBeFalse();
    current.tick++;
    current.skills = [{ level: 6 }];
    expect(applyPatch(next, 3, send())).toEqual(JSON.parse(JSON.stringify(current)));
});

test('missing or stale base needs a new full snapshot', () => {
    const patch = { base: 2, changes: { tick: 3 }, removed: [] };
    for (const seq of [1, 3, undefined]) expect(applyPatch({ tick: 1 }, seq, patch)).toBeNull();
    expect(applyPatch(null, 2, patch)).toBeNull();
    expect(applyPatch({}, 2, { base: 2, removed: [] })).toBeNull();
    expect(new StatePublisher().next({ tick: 4 })).toEqual({ type: 'state', state: { tick: 4 }, sequence: 1 });
});
