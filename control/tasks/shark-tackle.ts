import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { fletchingKnife } from '../fletching-selection';
import { woodcuttingTrees } from '../woodcutting-routes';
import { pickUpArtisanKnife } from './artisan-tools';
import { depositLoadoutSurplus } from './loadout';
import { travel } from './quests/shared';
import { resolveItemSupply } from './supply-sources';
import { axes } from './woodcutting-training';

export const gauntlets = 775;
export const knife = fletchingKnife.id;
export const log = woodcuttingTrees.normal.log;
const tools = [knife, log];

// Optional bank sources do not make tackle a hard prerequisite. Check the
// observed pack even when a withdrawal was not acknowledged by the client.
async function takeOne({ bot, sdk }: ScriptContext, id: number) {
    if (sdk.getInventory().some(i => i.id === id)) return true;
    const row = sdk.getBankItems().find(i => i.id === id && i.count > 0);
    if (!row) return false;
    await bot.withdrawItem(row, 1, { asNote: false });
    return sdk.getInventory().some(i => i.id === id);
}

export async function wearCookingGauntlets(ctx: ScriptContext, reopen: () => Promise<void>) {
    const { bot, sdk } = ctx;
    if (sdk.getEquipment().some(i => i.id === gauntlets) || !await takeOne(ctx, gauntlets)) return;
    const gloves = sdk.getInventory().find(i => i.id === gauntlets);
    if (!gloves) return;
    await bot.closeBank();
    if (!sdk.isBankOpen()) await bot.equipItem(gloves);
    const equipped = sdk.getEquipment().some(i => i.id === gauntlets);
    auditEvent(equipped ? 'milestone' : 'setback', 'shark-cooking-gauntlets', { equipped });
    await reopen();
    if (!equipped) await depositLoadoutSurplus(ctx, id => id === gauntlets ? 0 : Infinity);
}

// Called once, with an open Guild bank and no protected supplies. Leave the bank
// open. The normal harpoon path needs neither a knife nor a log.
export async function prepareSharkTackle(ctx: ScriptContext, remaining: number, returnToBank: () => Promise<void>) {
    const { bot, sdk } = ctx;
    const held = (id: number) => countItems(sdk.getInventory(), id);
    const banked = (id: number) => sdk.getBankItems().some(i => i.id === id && i.count > 0);
    const needs = (id: number) => !held(id) && !banked(id);
    const axe = axes.find(a => held(a.id) || banked(a.id));
    // Avoid a trip for an order of two ordinary loads or less.
    if (tools.some(needs) && (remaining <= 54 || (needs(log) && !axe))) return false;
    const pickup = needs(knife);
    const cut = needs(log) ? axe : undefined;
    if (cut && !await takeOne(ctx, cut.id)) return false;
    for (const id of tools) if (banked(id)) await takeOne(ctx, id);
    if ((pickup || cut) && (pickup || held(knife)) && (cut || held(log))) {
        await bot.closeBank();
        if (!sdk.isBankOpen()) {
            if (!held(knife)) {
                reportTaskActivity('Collecting a knife for three-tick shark fishing');
                await resolveItemSupply(ctx, { itemId: knife, name: 'Knife', count: () => held(knife), sources: [{
                    id: 'temple-knife', acquire: () => pickUpArtisanKnife(ctx), recover: () => true,
                }] });
            }
            if (held(knife) && !held(log) && cut && held(cut.id)) {
                reportTaskActivity('Cutting an ordinary log for three-tick shark fishing');
                await resolveItemSupply(ctx, { itemId: log, name: 'Logs', count: () => held(log), sources: [{
                    id: 'normal-tree', recover: () => true,
                    acquire: async () => {
                        await travel(ctx, 2629, 3347);
                        for (let i = 0; i < 3 && !held(log); i++) {
                            const tree = (await sdk.scanNearbyLocs(12))
                                .filter(loc => loc.reachable !== false && woodcuttingTrees.normal.locs.some(id => id === loc.id))
                                .sort((a, b) => a.distance - b.distance)[0];
                            if (tree) await bot.chopTree(tree);
                            if (!held(log)) await sdk.waitForTicks(3);
                        }
                    },
                }] });
            }
            await returnToBank();
        }
    }
    const ready = tools.every(held);
    await depositLoadoutSurplus(ctx, id => tools.includes(id) ? Number(ready) : id === cut?.id ? 0 : Infinity);
    return ready;
}
