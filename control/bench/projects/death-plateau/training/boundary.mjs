// The parent boundary rejects non-local accounts and stops on the ordinary
// Tenzing handoff. Sample the real SDK immediately before the two gated calls.
await import('../boundary.mjs');
import { resolve } from 'node:path';
const { BotSDK } = await import(resolve('sdk/index.ts'));

function record(sdk, action, target) {
    const state = sdk.getState();
    const skill = name => state.skills.find(s => s.name === name);
    const count = id => state.inventory.reduce((n, i) => n + (i.id === id ? i.count : 0), 0);
    const observation = {
        kind: 'check', name: 'plateau-before-trout', action, target, tick: state.tick,
        life: state.player.lifeId, alive: !state.player.isDead && state.player.hp > 0,
        fishing: skill('Fishing').baseLevel, cooking: skill('Cooking').baseLevel,
        raw: count(335), cooked: count(333), rods: count(309), feathers: count(314),
    };
    console.log('[rs-activity-audit] ' + JSON.stringify(observation));
}

const interact = BotSDK.prototype.sendInteractNpc;
BotSDK.prototype.sendInteractNpc = function (index, option, ...rest) {
    const npc = this.getState()?.nearbyNpcs.find(entry => entry.index === index);
    if (npc?.id === 315) {
        const text = npc.optionsWithIndex.find(o => o.opIndex === option)?.text;
        record(this, 'fish', { id: npc.id, option: text });
    }
    return interact.call(this, index, option, ...rest);
};

const use = BotSDK.prototype.sendUseItemOnLoc;
BotSDK.prototype.sendUseItemOnLoc = function (slot, x, z, id, ...rest) {
    const item = this.getInventory().find(entry => entry.slot === slot);
    if (item?.id === 335) record(this, 'cook', { id, x, z, item: item.id });
    return use.call(this, slot, x, z, id, ...rest);
};
