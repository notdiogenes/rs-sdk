import assert from 'node:assert/strict';
import test from 'node:test';
import { groupParticipants, transferDraft, transferSteps } from './dashboard-transfers.js';
import { itemOrders } from './dashboard-item-orders.js';

const names = [...'ABCDEFGHI'];
const fleet = names.map(name => ({
    name, managed:true, known:true, live:true, bankOrder:[385], bank:{385:5}, pack:{},
}));

for (const [mode, title] of [[1,'Distribute'],[2,'Collect'],[3,'Restock']]) {
    test(title + ' chooses the same owner and workers for all 72 ordered pairs', () => {
        for (const a of names) for (const b of names) {
            if (a === b) continue;
            const group = groupParticipants(fleet, [a,b]);
            assert.deepEqual(group, groupParticipants(fleet, [b,a]));
            const {owner, selected} = group;
            assert.equal(owner, names.findIndex(n => n !== a && n !== b));
            const draft = {...transferDraft(fleet, owner), mode, selected, target:6};
            const steps = transferSteps(draft, fleet, () => true, () => 0, 10);
            assert.deepEqual(steps.map(step => step.partner), [a,b].sort());
            const orders = itemOrders(steps.map(step => ({
                kind:'Custom', step, b:owner, to:[names.indexOf(step.partner)],
            })), names, 10);
            assert.equal(orders.length, 1);
            assert.equal(orders[0].bot, names[owner]);
            assert.equal(orders[0].payload.steps.length, 2);
        }
    });
}

test('all selected, unmanaged, departed, duplicate and empty selections', () => {
    assert.deepEqual(groupParticipants(fleet, [...names].reverse()), {owner:0, selected:[1,2,3,4,5,6,7,8]});
    const mixed = [{...fleet[0], managed:false}, ...fleet.slice(1)];
    assert.deepEqual(groupParticipants(mixed, ['B','D']), {owner:2, selected:[1,3]});
    for (const selection of [['A','C'], ['B','missing'], ['C','C'], []])
        assert.equal(groupParticipants(mixed, selection), null);
});
