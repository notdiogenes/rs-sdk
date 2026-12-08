import { candidateModule } from './candidate';
const { BotSDK } = await candidateModule<typeof import('../../../sdk/index')>('sdk/index.ts');

const sendShopBuy = BotSDK.prototype.sendShopBuy;
let fired = false;
BotSDK.prototype.sendShopBuy = async function (slot, amount) {
    if (process.env.REGICIDE_PREP_FAULT === 'reject-first-shop-buy' && !fired) {
        fired = true;
        const state = this.getState();
        console.log(JSON.stringify({ phase: 'fault-applied', fault: 'reject-first-shop-buy', slot, amount,
            tick: state?.tick, inventory: state?.inventory?.map(({ id, count }) => ({ id, count })) }));
        return { success: false, message: 'Bench rejected the first shop dispatch', reason: 'bench_rejection', phase: 'dispatch' };
    }
    return sendShopBuy.call(this, slot, amount);
};

const sendInteractNpc = BotSDK.prototype.sendInteractNpc;
BotSDK.prototype.sendInteractNpc = async function (npcIndex, option) {
    const target = this.getNearbyNpcs().find(npc => npc.index === npcIndex);
    if (process.env.REGICIDE_PREP_FAULT === 'reject-first-pickpocket' && !fired &&
        target?.optionsWithIndex.some(entry => entry.opIndex === option && /^pickpocket$/i.test(entry.text))) {
        fired = true;
        console.log(JSON.stringify({ phase: 'fault-applied', fault: 'reject-first-pickpocket',
            tick: this.getState()?.tick, npc: target.name, op: option }));
        return { success: false, message: 'Bench rejected the first pickpocket dispatch',
            reason: 'bench_rejection', phase: 'dispatch' };
    }
    return sendInteractNpc.call(this, npcIndex, option);
};
