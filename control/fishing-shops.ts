// From the Catherby and Port Sarim shop inventories. Only list items that
// actually have normal restocking rows at the merchant.
export const shops = {
    harry: { id: 'harrys-fishing-shop', name: 'Harry’s Fishing Shop', npc: /^Harry$/i,
        tile: [2835, 3445] as const, stock: {303:100,307:100,311:400,301:400,313:1,305:100} },
    gerrant: { id: 'gerrant-fishing-shop', name: 'Gerrant’s Fishing Supplies', npc: /^Gerrant$/i,
        tile: [3013, 3225] as const, stock: {303:100,307:100,309:100,311:400,301:400,313:1,314:1} },
} as const;
export type Merchant = keyof typeof shops;
export function eligibleFishingMerchants(itemId:number, preferred:Merchant='harry') {
    return ([preferred, preferred==='harry'?'gerrant':'harry'] as const).filter(key=>Object.hasOwn(shops[key].stock,itemId));
}
