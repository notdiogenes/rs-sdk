// Run as a fresh Fleet Desk SDK task entry, never inside the test runner's
// module registry. Only the combat controller is imported here: eagerly
// importing fish-sharks in the fixture would mask the original import stall.
import assert from 'node:assert/strict';
import { trainHillGiants } from '../tasks/train-hill-giants';
import { fixture, item, cooked, harpoon } from './fishing-bank';

const key = 983;
const partial = Number(process.env.RS_TEST_COMBAT_BANKED ?? 0);
const f = fixture('catherby', [item(harpoon), { ...item(315, 2), name: 'Shrimps' },
    ...(partial ? [item(cooked, partial)] : [])], [item(key)]);
Object.assign(f.state.player!, { worldX: 3185, worldZ: 3436 });
f.state.equipment = [{ ...item(1305), name: 'Dragon longsword', slot: 3 }] as typeof f.state.equipment;
const depart = new Error('Verified next combat journey');
const travel = f.ctx.bot.travelTo.bind(f.ctx.bot);
f.ctx.bot.travelTo = async (target, options) => {
    // Stop at the next real Hill Giants transition, not at a fishing callback.
    if (target.x === 3115 && target.z === 3449) {
        assert.equal(f.state.bank.isOpen, false);
        assert.equal(f.stored(cooked), 246);
        assert.equal(f.state.inventory.filter(row => row.id === cooked).length, 4);
        assert.equal(f.state.inventory.filter(row => row.id === key).length, 1);
        assert.equal(f.state.equipment[0]!.id, 1305);
        assert.equal(f.state.player!.worldX, 3185);
        assert.equal(f.state.player!.worldZ, 3436);
        assert.equal(f.state.player!.lifeId, 1);
        assert.ok(f.log.casts > 1);
        assert.equal(f.log.cooks, 251 - partial); // First fish burns, so produce a replacement.
        throw depart;
    }
    return travel(target, options);
};
await assert.rejects(trainHillGiants(f.ctx, undefined, undefined, false), error => error === depart);
console.log('Verified 250-shark reserve, 4 withdrawn, 246 banked, Hill Giants departure');
