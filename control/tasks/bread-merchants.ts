import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { continueDialog, readQuest, talk, type QuestContext } from './quests/shared';

type BreadMerchant = {
    id: string;
    eligible: (ctx: QuestContext) => boolean;
    npc: RegExp;
    tile: readonly [number, number];
    open?: (ctx: QuestContext) => Promise<void>;
};

function safePlayer({ sdk }: QuestContext) {
    const state = sdk.getState();
    const player = state?.player;
    return state?.inGame && player && player.level === 0 && player.hp > 0 &&
        !player.isDead && !player.combat.inCombat ? player : undefined;
}

function local(ctx: QuestContext, id: number) {
    return !!safePlayer(ctx) && !!ctx.sdk.getState()?.nearbyNpcs.some(n => n.id === id && n.reachable !== false);
}

// Keep island sources conditional on already being there. No fare or return trip is assumed.
export function onKaramja(ctx: QuestContext): boolean {
    const p = safePlayer(ctx);
    if (!p) return false;
    const { worldX: x, worldZ: z } = p;
    return (x >= 2752 && x <= 2960 && z >= 2880 && z <= 3200) ||
        (x >= 2700 && x < 2752 && z >= 3136 && z <= 3200) ||
        (x >= 2752 && x <= 2800 && z > 3200 && z <= 3240);
}

function mainland(ctx: QuestContext) {
    const p = safePlayer(ctx);
    return !!p && p.worldZ < 4000 && !onKaramja(ctx) && !local(ctx, 1208);
}

const camp = {
    tile: [2194, 3140], npc: /^Quartermaster$/i, open: openQuartermasterShop,
} as const;

export const breadMerchants: readonly BreadMerchant[] = [
    { id: 'chadwell', npc: /^Chadwell$/i, tile: [2464, 3287],
        eligible: ctx => local(ctx, 971) || (mainland(ctx) && readQuest(ctx, 7352) === 'complete') },
    { id: 'jiminua', npc: /^Jiminua$/i, tile: [2767, 3122], eligible: onKaramja },
    { id: 'obli', npc: /^Obli$/i, tile: [2824, 2959],
        eligible: ctx => onKaramja(ctx) && readQuest(ctx, 7376) === 'complete' },
    { id: 'sigmund', npc: /^Sigmund the Merchant$/i, tile: [2641, 3680],
        eligible: ctx => mainland(ctx) && readQuest(ctx, 10115) === 'complete' },
    // The same NPC opens one of two inventories according to Regicide progress.
    { id: 'quartermaster', ...camp, eligible: ctx => local(ctx, 1208) && readQuest(ctx, 8576) !== 'complete' },
    { id: 'quartermaster-upgraded', ...camp, eligible: ctx => local(ctx, 1208) && readQuest(ctx, 8576) === 'complete' },
    // Wydin starts with zero bread. Check for player-sold stock only when already nearby.
    { id: 'wydin', npc: /^Wydin$/i, tile: [3014, 3204], eligible: ctx => local(ctx, 557) },
];

export async function openQuartermasterShop(ctx: QuestContext): Promise<void> {
    throwIfExecutionAborted();
    const player = safePlayer(ctx);
    if (!player || !local(ctx, 1208)) throw new Error('Quartermaster is unavailable in camp');
    await talk(ctx, camp.npc, [/^Yes please\. What are you selling\?$/i]);
    const shop = ctx.sdk.getState()?.shop;
    if (safePlayer(ctx)?.lifeId !== player.lifeId || !shop?.isOpen || !/^Quar?termaster's Stores$/i.test(shop.title)) {
        throw new Error('Quartermaster did not open the camp shop');
    }
}

const mealCost = 75;
const minBrewHp = 9; // Same buffer as Underground Pass. The brew costs 3–5 HP and 3 Agility.
const accept = /^Okay then\.$/i;
const decline = /^No thanks\.$/i;

export function canUseKamen(ctx: QuestContext): boolean {
    const state = ctx.sdk.getState();
    return !!state?.player && local(ctx, 996) && state.inventory.length <= 25 &&
        (state.player.hp >= minBrewHp || countItems(state.inventory, 995) >= mealCost);
}

export async function getKamenBread(ctx: QuestContext): Promise<void> {
    throwIfExecutionAborted();
    const { sdk } = ctx;
    const before = sdk.getState();
    if (!before?.player || !canUseKamen(ctx)) throw new Error('Kamen needs local access, three free slots and 9 HP or 75 coins');
    const life = before.player.lifeId;
    const coins = countItems(before.inventory, 995);
    const bread = countItems(before.inventory, 2309);
    const paid = coins >= mealCost;

    async function choose(option: RegExp) {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player || state.player.lifeId !== life || !canUseKamen(ctx) ||
            (paid ? countItems(state.inventory, 995) < mealCost : state.player.hp < minBrewHp)) {
            throw new Error('Kamen meal became unsafe before selection');
        }
        const result = await sdk.clickDialogByText(option);
        if (!result.success) throw new Error(result.message);
        await sdk.waitForTicks(2);
        // Acknowledgement can precede the next page. Never click an identical menu twice.
        for (let tick = 0; sdk.getDialog()?.options.some(o => accept.test(o.text)); tick++) {
            throwIfExecutionAborted();
            if (tick >= 8 || sdk.getState()?.player?.lifeId !== life) {
                throw new Error('Kamen did not advance after the meal choice');
            }
            await sdk.waitForTicks(1);
        }
    }

    // Both menus have exactly the same choices. Decline the brew before accepting the paid meal.
    await talk(ctx, /^Kamen$/i, [], 24, accept);
    if (paid) {
        await choose(decline);
        await continueDialog(ctx, [], 24, accept);
    }
    await choose(accept);
    await continueDialog(ctx);
    // Kamen closes the brew dialogue, gives the food, then applies damage and
    // opens a final page. The hit sets inCombat even without a combat target.
    if (!paid) {
        await sdk.waitForTicks(1);
        for (;;) {
            throwIfExecutionAborted();
            const state = sdk.getState();
            const p = state?.player;
            if (!state?.inGame || !p || p.lifeId !== life || p.isDead || p.hp <= 0 ||
                p.combat.targetType !== 'none' || countItems(state.inventory, 2309) <= bread) break;
            if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
            else if (p.combat.inCombat) await sdk.waitForTicks(1);
            else break;
        }
    }
    throwIfExecutionAborted();
    const after = sdk.getState();
    const spent = coins - countItems(after?.inventory ?? [], 995);
    const received = countItems(after?.inventory ?? [], 2309) - bread;
    const success = safePlayer(ctx)?.lifeId === life && !sdk.getDialog()?.isOpen &&
        received === 1 && spent === (paid ? mealCost : 0);
    auditEvent(success ? 'check' : 'setback', 'bread-kamen-meal', {
        paid, spent, received, before: auditFrame(before), after: auditFrame(after),
    });
    if (!success) throw new Error('Kamen meal did not confirm a safe return from dialogue, one bread and the expected coin change');
}
