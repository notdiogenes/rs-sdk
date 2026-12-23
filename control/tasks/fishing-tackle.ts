import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { createSupplyResolver } from './supply-requirements';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding, type ShopSupply } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';
import { type TaskCheckpoint } from './update-checkpoint';

// From the Catherby and Port Sarim shop inventories. Only list items that
// actually have normal restocking rows at the merchant.
const shops = {
    harry: { id: 'harrys-fishing-shop', name: 'Harry’s Fishing Shop', npc: /^Harry$/i,
        tile: [2835, 3445] as const, stock: {303:100,307:100,311:400,301:400,313:1,305:100} },
    gerrant: { id: 'gerrant-fishing-shop', name: 'Gerrant’s Fishing Supplies', npc: /^Gerrant$/i,
        tile: [3013, 3225] as const, stock: {303:100,307:100,309:100,311:400,301:400,313:1,314:1} },
} as const;
type Merchant = keyof typeof shops;
const recoverable = (error: unknown): error is ShopSupplyError => error instanceof ShopSupplyError &&
    ['zero-stock','missing-row','shop-unavailable','unreachable','no-effect'].includes(error.reason);

/** Shared alternatives, including an actual game-tick restock check when
 * every eligible merchant has been exhausted. Never buy a second tool once
 * the observed carried target is satisfied. */
export function fishingTackleSources(ctx: ScriptContext, tool: { id: number; name: string }, target: number,
    funding: PurchaseFunding, checkpoint?: TaskCheckpoint, preferred: Merchant = 'gerrant',
    openHarry?: ShopSupply['open']): ItemSupplySource[] {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const current = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead ||
            state.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Fishing tackle requires fresh state from the same living player.');
        return state;
    };
    const carried = () => countItems(sdk.getInventory(), tool.id);
    const deficit = () => Math.max(0, target - carried());
    const empty = new Set<Merchant>();
    const eligible = ([preferred, preferred === 'harry' ? 'gerrant' : 'harry'] as const)
        .filter(key => Object.hasOwn(shops[key].stock, tool.id));
    function delay(key: Merchant) {
        return (shops[key].stock as Record<number,number>)[tool.id]!;
    }
    function signal(key: Merchant, status: 'checking'|'sold-out'|'waiting'|'complete'|'unavailable',
        reason?: string, price?: number) {
        const shop = shops[key];
        const title = status === 'waiting' ? 'Wait for stock at ' + shop.name : 'Buy ' + tool.name + ' at ' + shop.name;
        const detail = status === 'sold-out' ? 'The live shop row is empty; try the next eligible source.'
            : status === 'waiting' ? 'Eligible shops were exhausted. Recheck the normal restocking row.'
            : status === 'complete' ? 'The purchase was confirmed in the backpack.'
            : status === 'unavailable' ? 'This merchant could not supply the requested tackle.' : 'Check the live stock and price before buying.';
        auditEvent(status === 'complete' ? 'milestone' : status === 'sold-out' || status === 'unavailable' ? 'setback' : 'decision',
            'fishing-tackle-route', {itemId:tool.id, target, title, source:shop.id, status, reason,
                explanation:{decision:detail,...(price !== undefined && {outcome:`Paid ${price.toLocaleString('en-US')} gp.`})}});
        if (status === 'checking' || status === 'waiting') reportTaskActivity(title, {decision:detail});
    }
    async function purchase(key: Merchant) {
        const shop = shops[key];
        if (current().bank.isOpen) {
            const closed = await bot.closeBank();
            if (sdk.getState()?.bank.isOpen) throw new Error(closed.message);
        }
        if (!deficit()) return;
        signal(key,'checking');
        try {
            const receipt = await buyShopSupply(ctx, {id:shop.id,npc:shop.npc,tile:shop.tile,itemId:tool.id,
                ...(key === 'harry' && openHarry && {open:openHarry,tolerance:0})}, deficit,
                { ...funding, auditFamily:'tool' });
            if (receipt.acquired > 0) signal(key,'complete',undefined,receipt.coinsSpent);
        } catch (error) {
            if (recoverable(error)) {
                if (error.reason === 'zero-stock') empty.add(key);
                signal(key,error.reason === 'zero-stock' ? 'sold-out' : 'unavailable',error.reason);
            }
            throw error;
        }
    }
    return [
        ...eligible.map(key => ({id:shops[key].id, acquire:() => purchase(key), recover:recoverable, repeatPartial:true})),
        { id:'fishing-shop-restock', unavailable:() => empty.size ? undefined : 'No observed empty restocking row',
            recover:recoverable, acquire:async () => {
                // Start at the most recently inspected empty shop. The normal
                // stock interval is in ticks, not a hardcoded wall-clock wait.
                const key = [...empty].at(-1)!;
                for (let ticks = delay(key) + 1; ticks > 0 && deficit();) {
                    signal(key,'waiting');
                    const step = Math.min(50,ticks);
                    await sdk.waitForTicks(step);
                    ticks -= step;
                    current();
                    await checkpoint?.();
                    try { await purchase(key); } catch (error) {
                        if (!recoverable(error) || error.reason !== 'zero-stock') throw error;
                    }
                }
            }},
    ];
}

/** Bank transfers belong to the item resolver. This handles a genuine
 * tackle deficit, including quest fly-fishing. */
export async function ensureFishingTackle(ctx: ScriptContext, id: number, target: number,
    funding: PurchaseFunding, checkpoint?: TaskCheckpoint) {
    const carried = () => countItems(ctx.sdk.getInventory(), id);
    if (ctx.sdk.getState()?.bank.isOpen) await ctx.bot.closeBank();
    if (id === 314) {
        await createSupplyResolver(ctx, { checkpoint }).ensureFeathers(target);
        return;
    }
    const name = ({303:'small fishing net',305:'big fishing net',307:'fishing rod',309:'fly fishing rod',311:'harpoon',301:'lobster pot',313:'fishing bait'} as Record<number,string>)[id];
    if (!name) throw new Error('Unknown fishing tackle ' + id);
    const result = await resolveItemSupply(ctx,{name,itemId:id,target,count:carried,
        sources:fishingTackleSources(ctx,{id,name},target,funding,checkpoint),checkpoint});
    if (result.shortage) throw new Error('Unable to obtain ' + name + ': ' + result.blocker);
}
