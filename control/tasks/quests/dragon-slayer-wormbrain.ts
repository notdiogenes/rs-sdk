import { auditEvent, auditOperation } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { shopRuneSupply } from '../rune-supply';
import { toolkitSupplies } from './toolkit-quest';
import { planQuestFight, questSkill, questSpellLoadouts } from './quest-combat';
import { continueDialog, prepareQuestStep, questPhase, walk, type QuestContext } from './shared';

const piece = { id: 1536, name: 'Wormbrain’s map piece', count: 1 };
const price = 10_000;
const coins = { id: 995, name: 'Coins', count: price };
const air = { id: 556, name: 'Air rune', count: 1 };
const law = { id: 563, name: 'Law rune', count: 1 };
const telegrab = 1168;
const fight = { name: 'Wormbrain', hitpoints: 5, incomingHit: 0, meleeLevel: 1, minimumFood: 0 };
const held = ({ sdk }: QuestContext, id: number) => sdk.getInventory().reduce((total, item) =>
    total + (item.id === id ? item.count : 0), 0);
const has = (ctx: QuestContext, id: number) => held(ctx, id) > 0;

type Supply = { id: number; name: string; count: number };
type Goal = 'map' | 'bank-checked' | 'combat-runes';
type Work = 'bank' | 'pay' | 'grab' | 'kill' | 'shop';
type Source = RequirementSource<Goal, Work>;
type Readiness = {
    map: boolean; bankChecked: boolean; canGrab: boolean; drop: boolean; canPay: boolean;
    combatRunes: boolean; canShop: boolean; bankedPayment: boolean;
};

export function nextWormbrainRequirement(state: Readiness, attempted: ReadonlySet<Work> = new Set()) {
    const sources: Record<Goal, Source[]> = {
        map: [
            ...(state.canGrab && state.drop ? [{ id: 'grab-existing-drop', work: 'grab' as const }] : []),
            ...(state.canPay ? [{ id: 'pay-wormbrain', work: 'pay' as const }] : []),
            ...(state.canGrab && state.combatRunes ? [{ id: 'defeat-wormbrain', work: 'kill' as const }] : []),
            { id: 'check-bank-for-piece-and-supplies', requires: ['bank-checked'], work: 'bank' },
            ...(state.bankedPayment ? [{ id: 'withdraw-payment-and-buy', work: 'pay' as const }] : []),
            ...(state.canShop ? [{ id: 'prepare-magic-for-wormbrain', requires: ['combat-runes'] as const, work: 'kill' as const }] : []),
        ],
        'bank-checked': [{ id: 'withdraw-map-or-route-supplies', work: 'bank' }],
        'combat-runes': [{ id: 'buy-missing-runes', work: 'shop' }],
    };
    const met: Record<Goal, boolean> = { map: state.map, 'bank-checked': state.bankChecked, 'combat-runes': state.combatRunes };
    return nextRequirement<Goal, Source>('map', {
        key: goal => goal, met: goal => met[goal], sources: goal => sources[goal],
        unavailable: (goal, source) => attempted.has(source.work) || goal === 'map' && source.work === 'bank' && state.bankChecked,
    });
}

async function buyWormbrainMap(ctx: QuestContext) {
    const { sdk } = ctx;
    const cost = price;
    reportTaskActivity("Buying Wormbrain's map piece at Port Sarim jail");
    await auditOperation('dragon-slayer-buy-wormbrain-map', 'Buy Wormbrain’s map piece at the fixed quest price',
        { cost }, () => sdk.getState(), async () => {
            for (const z of [3187, 3186, 3188]) {
                await walk(ctx, 3012, z, 0);
                const npc = sdk.findNearbyNpc(/^wormbrain$/i);
                const option = npc?.optionsWithIndex.find(candidate => /^talk-to$/i.test(candidate.text));
                if (!npc || !option) {
                    auditEvent('check', 'dragon-slayer-wormbrain-bars', { outcome: 'unavailable', x: 3012, z, target: npc?.index });
                    continue;
                }
                const opened = await auditOperation('dragon-slayer-wormbrain-bars', 'Talk to Wormbrain through the prison railing',
                    { x: 3012, z, target: npc.index, option: option.opIndex }, () => sdk.getState(), async () => {
                        const sent = await sdk.sendInteractNpc(npc.index, option.opIndex);
                        return sent.success && !!await sdk.waitForCondition(s => s.dialog.isOpen, 4000).catch(() => null);
                    }, open => ({ outcome: open ? 'open' : 'unconfirmed' }));
                if (!opened) continue;
                await continueDialog(ctx, [/piece of map that I need/i, /could pay you for the map piece/i, /10,000 it is/i]);
                await sdk.waitForCondition(() => has(ctx, 1536), 8000);
                return;
            }
            throw new Error('Wormbrain did not open a dialogue from the accessible side of his bars');
        }, () => ({ outcome: 'complete', item: 1536 }));
}

export async function ensureWormbrainMap(ctx: QuestContext, bank: readonly [number, number]) {
    const { sdk, bot } = ctx;
    if (has(ctx, piece.id)) return;
    questPhase('dragon-slayer-wormbrain-map', "Preparing to get Wormbrain's map piece");
    const castLevel = questSkill(ctx, 'Magic') >= 33;
    const enough = (supplies: readonly Supply[]) => supplies.every(supply => held(ctx, supply.id) >= supply.count);
    const kits = castLevel ? questSpellLoadouts(ctx, fight.hitpoints).map(loadout => [
        ...loadout.map(({ name, count }) => shopRuneSupply({ name, count: count + Number(name === air.name) })), law,
    ]) : [];
    const strike = kits.at(-1);
    const nearJail = () => {
        const p = sdk.getState()?.player;
        return p?.level === 0 && Math.max(Math.abs(p.worldX - 3012), Math.abs(p.worldZ - 3187)) <= 9;
    };
    const findDrop = async () => nearJail() && (await sdk.scanGroundItems(10)).find(item =>
        item.id === piece.id && Math.abs(item.x - 3014) <= 3 && Math.abs(item.z - 3187) <= 3) || undefined;
    let bankChecked = false;
    let bankedPayment = false;
    const attempted = new Set<Work>();

    async function recoverSupplies(forDrop: boolean) {
        let selected: readonly Supply[] = [];
        await prepareQuestStep(ctx, {
            bank, withdraw: [piece],
            selectWithdrawals: stock => {
                if (stock.some(item => item.id === piece.id && item.count > 0)) return [piece];
                const banked = (id: number) => stock.find(item => item.id === id)?.count ?? 0;
                const canTake = (item: Supply) => held(ctx, item.id) + banked(item.id) >= item.count;
                const kit = attempted.has('kill') ? undefined : kits.find(loadout => loadout.every(canTake));
                bankedPayment = canTake(coins);
                if (forDrop && !attempted.has('grab') && [air, law].every(canTake)) selected = [air, law];
                else if (kit) selected = kit;
                else if (!attempted.has('pay') && canTake(coins)) selected = [coins];
                else if (!attempted.has('kill') && !attempted.has('shop') && strike && canTake(law)) {
                    selected = [law];
                }
                return [];
            },
        });
        if (selected.length) await prepareQuestStep(ctx, { bank, slots: 1, withdraw: selected });
        bankChecked = true;
        if (forDrop && selected[0] === air && selected[1] === law) {
            await walk(ctx, 3014, 3188, 2);
            if (!await findDrop()) {
                bankChecked = false;
                attempted.delete('bank');
            }
        }
    }

    async function pay() {
        if (!enough([coins])) await prepareQuestStep(ctx, { bank, slots: 1, withdraw: [coins] });
        if (!enough([coins])) throw new Error('Wormbrain needs 10,000 carried coins.');
        await buyWormbrainMap(ctx);
    }

    async function grab(drop: NonNullable<Awaited<ReturnType<typeof findDrop>>>) {
        reportTaskActivity("Retrieving Wormbrain's map piece with Telekinetic Grab");
        await auditOperation('dragon-slayer-telegrab', 'Retrieve Wormbrain’s map piece through the prison bars',
            { x: drop.x, z: drop.z, item: drop.id }, () => sdk.getState(), async () => {
                const sent = await sdk.sendSpellOnGroundItem(drop.x, drop.z, drop.id, telegrab);
                if (!sent.success) throw new Error(sent.message);
                await sdk.waitForCondition(() => has(ctx, piece.id), 7500);
            }, () => ({ outcome: 'complete', item: piece.id }));
    }

    async function defeat() {
        const plan = planQuestFight(ctx, fight, { magicOnly: true, reservedRunes: { [air.name]: 1 } });
        if (plan.style !== 'magic') throw new Error('A combat spell is required to target Wormbrain through the bars');
        reportTaskActivity("Fighting Wormbrain for his map piece");
        await walk(ctx, 3014, 3188, 2);
        const castCost = Object.entries(plan.spell.runes).map(([name, count]) =>
            shopRuneSupply({ name, count: count + Number(name === air.name) }));
        for (let cast = 0; cast < 15; cast++) {
            if (await findDrop()) return;
            const npc = sdk.findNearbyNpc(/^wormbrain$/i);
            if (npc && npc.hp !== 0) {
                if (!enough(castCost)) throw new Error('Wormbrain combat rune budget is exhausted.');
                const hit = await bot.castSpell(npc, plan.spell.component);
                if (!hit.success) throw new Error(hit.message);
            }
            await sdk.waitForTicks(2);
        }
        if (!await findDrop()) throw new Error('No Wormbrain map piece was observed after 15 attempts.');
    }

    if (sdk.getInventory().length === 28) {
        await prepareQuestStep(ctx, {
            bank, slots: 1, keep: /^(?:coins|.* rune|.*map piece|maze key|anti-dragon shield)$/i,
        });
    }
    let lastError: unknown;
    while (!has(ctx, piece.id)) {
        throwIfExecutionAborted();
        const drop = castLevel ? await findDrop() : undefined;
        const state = {
            map: false, bankChecked, drop: !!drop, canGrab: castLevel && enough([air, law]),
            canPay: enough([coins]), combatRunes: kits.some(enough), bankedPayment,
            canShop: !!strike && has(ctx, law.id),
        };
        const step = nextWormbrainRequirement(state, attempted);
        if (!step) throw lastError ?? new Error('Wormbrain requires Magic 33 with Telekinetic Grab supplies or 10,000 coins.');
        const work = step.source.work;
        attempted.add(work);
        auditEvent('decision', 'dragon-slayer-wormbrain-source', { path: step.path, state });
        try {
            if (work === 'bank') await recoverSupplies(!!drop);
            if (work === 'pay') await pay();
            if (work === 'grab' && drop) await grab(drop);
            if (work === 'kill') await defeat();
            if (work === 'shop' && strike) {
                // The Telekinetic Grab law rune is checked separately. Shops
                // supply combat runes and the additional Air rune for the grab.
                await toolkitSupplies(ctx, strike, { bank: 'nearest', keep: /.*/ });
            }
        } catch (error) {
            throwIfExecutionAborted();
            lastError = error;
            auditEvent('setback', 'dragon-slayer-wormbrain-source', { work, message: String(error) });
        }
    }
}
