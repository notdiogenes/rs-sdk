// Hold only the first actual contested pickup until the public drop has been claimed by the rival.
import { existsSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../../../../sdk/actions';
import { auditEvent } from '../../../../sdk/audit-trace';

const { BOT_USERNAME, SERVER, GATEWAY_URL, HEROES_PICKAXE_DIR: dir } = process.env;
const id = Number(process.env.HEROES_CRAB_ITEM);
if (!dir || ![1265,1267].includes(id) || !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') ||
    !/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? ''))
    throw new Error('Requires an isolated drop trial.');
const ready = join(dir,'ready'), claim = join(dir,'claim'), taken = join(dir,'taken');
const pickup = BotActions.prototype.pickupItem;
BotActions.prototype.pickupItem = async function (target) {
    if (typeof target !== 'object' || !('id' in target) || target.id !== id)
        return pickup.call(this, target);
    BotActions.prototype.pickupItem = pickup;
    const sdk = this['sdk'], lifeId = sdk.getState()?.player?.lifeId;
    const {x,z} = target;
    function observe() {
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.level !== 0 || s.player.lifeId !== lifeId ||
            s.player.isDead || s.player.hp <= 0 || s.inventory.some(i => i.id === id))
            throw new Error('Wrong race state.');
        return s.tick;
    }
    const start = observe();
    writeFileSync(ready, JSON.stringify({x,z,itemId:id,level:0}), {flag:'wx'});
    renameSync(ready,claim);
    while (!existsSync(taken)) {
        await sdk.waitForTicks(1);
        observe();
    }
    const resume = observe();
    const result = await pickup.call(this, target);
    auditEvent('check','heroes-crab-race',{start,resume,tick:observe(),x,z,itemId:id,lifeId,
        success:result.success, reason:result.reason});
    return result;
};
