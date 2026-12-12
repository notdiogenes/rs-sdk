import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { Spells } from '../../sdk/spells';
import type { BotWorldState } from '../../sdk/types';
import { onKaramja, openQuartermasterShop } from './bread-merchants';
import { readQuest, talk, type QuestContext } from './quests/shared';

export type RemoteSite = { shop?: string; remote?: boolean; npcId?: number; source: string };
const count = (s: BotWorldState, id: number) => countItems(s.inventory, id);
const wearing = (s: BotWorldState, id: number) => s.equipment?.some(i => i.slot === 3 && i.id === id) === true;
const near = (s: BotWorldState, x: number, z: number) => s.player?.level === 0 &&
    Math.max(Math.abs(s.player.worldX - x), Math.abs(s.player.worldZ - z)) <= 20;
const atoll = (s: BotWorldState) => near(s, 2754, 2775);
const remote = (ctx: QuestContext, s: BotWorldState) => onKaramja(ctx) || near(s, 2194, 3140) ||
    near(s, 3489, 3296) || atoll(s);
const runes = (s: BotWorldState) => [count(s,556), count(s,557), count(s,563)];

export function hasCakeReturn(s: BotWorldState) {
    return (s.skills?.find(i => i.name === 'Magic')?.level ?? 0) >= 31 &&
        count(s,557) > 0 && count(s,563) > 0 && (wearing(s,1381) ||
            (atoll(s) && wearing(s,4031) && count(s,1381) === 1 && s.inventory.length <= 26));
}

export function remoteShopBlocker(ctx: QuestContext, site: RemoteSite) {
    if (!site.remote) return;
    const s = ctx.sdk.getState();
    if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.combat?.inCombat ||
        s.player.level !== 0 || !hasCakeReturn(s)) return 'Cannot verify a safe return from this shop';
    const vendor = s.nearbyNpcs?.find(n => (n.id === site.npcId ||
        site.shop === 'razmiregeneralstore' && n.id === 1254) && n.reachable !== false && !n.inCombat && n.hp !== 0);
    if (!vendor) return 'Remote seller is not available locally';
    if (site.shop === 'mm_general_shop' && (!atoll(s) || !wearing(s,4031) ||
        readQuest(ctx,11132) !== 'complete')) return 'Ifaba requires a worn monkey greegree and access';
    if (site.shop === 'razmiregeneralstore' && readQuest(ctx,8969) !== 'complete') return 'Mort’ton access unavailable';
    if (site.shop === 'shilojunglestore' && readQuest(ctx,7376) !== 'complete') return 'Shilo access unavailable';
    if (site.shop?.startsWith('regicide_general_shop') && readQuest(ctx,8576) !==
        (site.shop.endsWith('_2') ? 'complete' : 'in-progress')) return 'Wrong Quartermaster inventory';
}

export function dialogueOpener(site: RemoteSite) {
    if (!site.remote || site.shop !== 'razmiregeneralstore' && !site.shop?.startsWith('regicide_general_shop')) return;
    return async (ctx: QuestContext) => {
        const reason = remoteShopBlocker(ctx, site);
        if (reason) throw new Error(reason);
        const {sdk} = ctx;
        if (site.shop === 'razmiregeneralstore') {
            const affected = sdk.getState()?.nearbyNpcs.some(n => n.id === 1253);
            // A permanent serum user may approach either appearance. Dialogue
            // rechecks the player's actual bit and can change the NPC to 1254.
            await talk(ctx, affected ? /^Afflicted\(Razmire\)$/i : /^Razmire Keelgan$/i,
                [/^Can I see the general store please\?$/i]);
            const s = sdk.getState();
            if (!s?.shop.isOpen || !/^Razmire General Store\.?$/i.test(s.shop.title) ||
                !s.nearbyNpcs.some(n => n.id === 1254)) throw new Error('Razmire did not grant general store access');
        } else {
            await openQuartermasterShop(ctx);
            const upgraded = sdk.getState()!.shop.shopItems.some(i => i.id === 3204);
            if (upgraded !== site.shop?.endsWith('_2')) throw new Error('Unexpected Quartermaster inventory');
        }
        auditEvent('check', 'cake-shop-dialogue', { source:site.source, shop:site.shop, state:auditFrame(sdk.getState()) });
    };
}

// Use one actual Lumbridge landing before the mill, cow or mixing action.
// Do not assume a fare, a second access quest or a walk out of Ape Atoll.
export async function returnForCake(ctx: QuestContext, itemId: number) {
    const {sdk,bot} = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s=sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || s.player.hp<=0 ||
            sdk.getStateAge() >= 2000) throw new Error('Cannot confirm the same living player for a cake return');
        return s;
    }
    const s=current();
    if (!remote(ctx,s)) return;
    if (!hasCakeReturn(s) || s.shop.isOpen || s.dialog.isOpen || !count(s,itemId))
        throw new Error('No verified return for cake ingredients');
    if (atoll(s)) {
        if (!wearing(s,4031) || count(s,1381)!==1 || s.inventory.length>=28) throw new Error('Missing return equipment');
        // equip.rs2 restores the Magic tab when the greegree is removed.
        await bot.unequipItem(s.equipment.find(i => i.slot===3 && i.id===4031)!);
        const staff=current().inventory.find(i=>i.id===1381);
        if (!staff || wearing(current(),4031) || count(current(),4031)!==1) throw new Error('Failed to remove greegree');
        await bot.equipItem(staff);
        if (!wearing(current(),1381) || count(current(),1381)!==0) throw new Error('Failed to equip air staff');
        auditEvent('check','cake-atoll-equipment',{itemId,staff:1381,greegree:4031,state:auditFrame(current())});
    }
    const ready=current();
    if (!wearing(ready,1381) || !hasCakeReturn(ready)) throw new Error('No staff or return resources before casting');
    const before=auditFrame(ready), paid=runes(ready);
    const landed=() => {
        const now=current(), p=now.player!;
        return p.level===0 && Math.max(Math.abs(p.worldX-3221),Math.abs(p.worldZ-3218))<=2 &&
            wearing(now,1381) && count(now,itemId)===count(ready,itemId) &&
            runes(now).every((n,i)=>n===paid[i]!-(i===0?0:1));
    };
    await sdk.sendClickComponent(Spells.LUMBRIDGE_TELEPORT);
    if (!landed()) await sdk.waitForCondition(landed,10000,{expectedTimeout:true}).catch(()=>undefined);
    const arrived=landed();
    auditEvent('check','cake-mainland-return',{itemId,before,after:auditFrame(current()),arrived,
        runes:paid,remaining:runes(current()),airStaff:wearing(current(),1381)});
    if (!arrived) throw new Error('Cake ingredient return not confirmed');
}
