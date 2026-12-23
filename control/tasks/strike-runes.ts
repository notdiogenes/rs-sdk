import { explainStaff, explainRune, explainMining } from '../activity-explanations';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { itemCount } from '../../sdk/item-requirements';
import { nextStrikeStep, runeEssence, runeMysteriesJournal, strikeRunes } from '../../sdk/strike-runes';
import { airStaff, futureMagicEssence, camelotCasts, camelotDemand, eligibleTeleports, castCost, lawTalisman,
    nextMagicStep, windStrikeCasts, windStrikeCosts, windStrikeDemand, type MagicStep } from '../../sdk/magic-training';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { CoinSourcesExhausted } from './coin-supply';
import { fundPurchase } from './item-providers';
import type { Requirement } from '../dashboard-task-catalog';
import { bankLocations } from '../bank-locations';
import { craftLawRunes, leaveLawRoute } from './craft-law-runes';
import type { ScriptContext } from '../../sdk/runner';
import { depositArtisanSurplus, withArtisanBank } from './artisan-bank';
import { craftRuneBatch, leaveStrikeTemple } from './craft-body-runes';
import { mineResources } from './mine-resources';
import { advanceBankedRequirement, resumeQuestRequirement, resumeStartedQuestRequirement } from './resolve-activity';
import { lootFromNpc, openNearestQuestBank, talkAt, travel } from './quests/shared';
import type { TaskCheckpoint } from './update-checkpoint';

const { air, mind } = strikeRunes;
const talismanSources = {
    'air-talisman': { id: air.talisman, item: /^air talisman$/i, npc: /^goblin$/i, x: 3246, z: 3245 },
    'mind-talisman': { id: mind.talisman, item: /^mind talisman$/i, npc: /^wizard$/i, x: 3111, z: 3166 },
};

/** Use only from a checkpoint where the backpack may be banked. */
export async function ensureStrikeRunes(ctx: ScriptContext, checkpoint?: TaskCheckpoint, magicGoal?: number) {
    const { sdk, bot } = ctx;
    const rejected = new Set<number>();
    const life = sdk.getState()?.player?.lifeId;
    const current = () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Rune supply requires fresh state in the same life.');
        return s;
    };
    const held = (id: number) => itemCount(current().inventory, id);
    const ready = () => magicGoal === undefined ? held(air.rune) > 0 && held(mind.rune) > 0
        : windStrikeCosts(current()).every(r => held(r.obj) >= r.count);

    async function load(id: number, quantity: number) {
        const missing = quantity - held(id);
        if (missing <= 0) return;
        const row = current().bank.items.find(item => item.id === id);
        if (!row || row.count < missing) throw new Error('Missing Runecraft stock for item ' + id);
        const transfer = await bot.withdrawItem(row, missing, { asNote: false });
        if (held(id) < quantity) throw new Error('Runecraft withdrawal unconfirmed. ' + transfer.message);
    }

    let wizardRuneDeficit = Infinity;
    let order:Record<string,unknown> | undefined;
    async function prepare(): Promise<MagicStep> {
        order = undefined;
        let step: MagicStep | undefined;
        await withArtisanBank(ctx, 'Magic supplies', () => openNearestQuestBank(ctx), async () => {
            const s = current();
            const camelot = magicGoal !== undefined && eligibleTeleports(s)[0]?.id === 'camelot';
            let objective: Requirement | 'finish' | undefined = camelot ? 'finish' : undefined;
            const plan = magicGoal === undefined ? nextStrikeStep(s) :
                nextMagicStep(s, magicGoal, rejected, target => { objective = target; });
            if (magicGoal!==undefined && (camelot || plan.kind!=='teleport')) {
                const name=camelot?'camelot-demand':'wind-strike-demand';
                const demand=camelot ? camelotDemand(s,magicGoal,rejected) : windStrikeDemand(s,magicGoal,rejected);
                order={name,...demand};
                const orders = {air:explainRune('Air',order), mind:explainRune('Mind',order), law:explainRune('Law',order)};
                auditEvent('decision',name,{...demand,orders,explanation:explainStaff(demand)});
            }
            step = plan;
            auditEvent('decision', 'strike-rune-source', { source: plan.kind, plan, objective });
            if (plan.kind === 'buy-staff') {
                await depositArtisanSurplus(ctx, id => id === 995 ? Infinity : 0);
                await load(995, Math.min(plan.price, held(995) + itemCount(current().bank.items, 995)));
            } else if (plan.kind === 'equip-staff') {
                if (s.inventory.length >= 27) await depositArtisanSurplus(ctx, id => id === plan.id ? 1 : 0);
                await load(plan.id, 1);
            } else if (plan.kind === 'law-quest') {
                await advanceBankedRequirement(ctx, [{ type: 'quest', task: 'troll-stronghold' }], bankLocations.draynor, checkpoint);
            } else if (plan.kind === 'ready' || plan.kind === 'teleport') {
                const costs = plan.kind === 'teleport' ? castCost(s, plan.spell)
                    : magicGoal !== undefined ? windStrikeCosts(s)
                        : [{ obj: air.rune, count: 1 }, { obj: mind.rune, count: 1 }];
                const casts = plan.kind === 'teleport' && plan.spell === 'camelot' && magicGoal !== undefined
                    ? camelotCasts(s, magicGoal) : plan.kind === 'ready' && magicGoal !== undefined
                        ? Math.max(50, windStrikeCasts(s, magicGoal)) : 50;
                const want = costs.map(({ obj: id, count }) => ({
                    id, count: Math.min(casts * count, held(id) + itemCount(s.bank.items, id)),
                }));
                if (28 - s.inventory.length < want.filter(item => !held(item.id)).length)
                    await depositArtisanSurplus(ctx, id => want.some(item => item.id === id) ? Infinity : 0);
                for (const item of want) await load(item.id, item.count);
            } else if (plan.kind === 'craft') {
                const { talisman } = strikeRunes[plan.rune];
                await depositArtisanSurplus(ctx, id => id === talisman ? 1 : id === runeEssence ? plan.essence : 0);
                await load(talisman, 1);
                await load(runeEssence, plan.essence);
                if (held(runeEssence) !== plan.essence) throw new Error('Unexpected essence load before crafting.');
            } else if (plan.kind === 'drops' || plan.kind === 'reclaim-law') {
                if (plan.kind === 'drops' && plan.target === 'mind-talisman' && magicGoal !== undefined)
                    wizardRuneDeficit = Math.max(0, windStrikeCasts(s, magicGoal) - held(mind.rune) - itemCount(s.bank.items, mind.rune));
                await depositArtisanSurplus(ctx, () => 0);
            }
        });
        if (!step || step.kind === 'inspect') throw new Error('No live bank observation for rune supplies.');
        return step;
    }

    current();
    // The parent can restart inside an unfinished quest, not just at a bank.
    // Let the journal controller recover the legal checkpoint and its kit
    // before inspecting Magic stock or depositing any quest items.
    if (magicGoal !== undefined && eligibleTeleports(current())[0]?.id === 'camelot') {
        while (await resumeStartedQuestRequirement(ctx, 'troll-stronghold')) {
            current();
            await checkpoint?.();
            if (current().skills.some(s => s.name === 'Magic' && s.baseLevel >= magicGoal)) return;
        }
    }
    if (magicGoal !== undefined) await leaveLawRoute(ctx);
    await leaveStrikeTemple(ctx);
    if (ready() && (magicGoal === undefined || (
        (current().skills.find(s => s.name === 'Magic')?.baseLevel ?? 1) < 25 &&
        windStrikeCosts(current()).every(r => held(r.obj) >= windStrikeCasts(current(), magicGoal) * r.count)))) return;
    for (;;) {
        await checkpoint?.();
        if (magicGoal !== undefined && current().skills.some(s => s.name === 'Magic' && s.baseLevel >= magicGoal)) return;
        const plan = await prepare();
        current();
        switch (plan.kind) {
            case 'ready':
                if (!ready()) throw new Error('Could not load both strike runes.');
                return;
            case 'teleport':
                if (!castCost(current(), plan.spell).every(r => held(r.obj) >= r.count))
                    throw new Error('Missing runes for ' + plan.spell);
                return plan.spell;
            case 'buy-staff': {
                try {
                    const receipt = await buyShopSupply(ctx, {
                        id: 'zaff', npc: /^zaff$/i, tile: [3203, 3433], itemId: airStaff,
                    }, () => Number(!held(airStaff)), {
                        maxUnitPrice: plan.price, explanation:order && explainStaff(order),
                        fund: async target => {
                            await checkpoint?.();
                            await fundPurchase(ctx, target);
                        },
                    });
                    if (!held(airStaff) || receipt.acquired !== 1 || receipt.coinsSpent !== receipt.price)
                        throw new Error('Unconfirmed Air staff purchase.');
                    auditEvent('milestone', 'air-staff-purchased', { coinsSpent:receipt.coinsSpent, explanation:order && explainStaff(order) });
                } catch (error) {
                    current();
                    if (!(error instanceof CoinSourcesExhausted ||
                        (error instanceof ShopSupplyError && error.reason !== 'no-effect'))) throw error;
                    rejected.add(airStaff);
                    auditEvent('setback', 'air-staff-unavailable', { reason: error.message });
                }
                break;
            }
            case 'equip-staff': {
                const result = await bot.equipItem(current().inventory.find(i => i.id === plan.id)!);
                if (!current().equipment.some(i => i.id === plan.id)) {
                    rejected.add(plan.id);
                    auditEvent('setback', 'air-staff-equip-failed', { id: plan.id, reason: result.message });
                }
                break;
            }
            case 'law-quest':
                break; // One verified journal or skill effect. Recheck the reward before reclaiming.
            case 'reclaim-law':
                await travel(ctx, 2919, 3576);
                await talkAt(ctx, 2919, 3576, /^dunstan$/i, [/another law talisman/i, /^nothing, thanks/i]);
                if (!held(lawTalisman)) throw new Error('Dunstan did not replace the Law talisman.');
                break;
            case 'law-batch':
                await craftLawRunes(ctx, checkpoint, plan.essence, order && explainRune('Law',order));
                if (!held(563)) throw new Error('No Law runes after the Entrana batch.');
                break;
            case 'quest':
                await resumeQuestRequirement(ctx, 'rune-mysteries');
                if (current().questJournal?.[runeMysteriesJournal] !== 'complete')
                    throw new Error('Rune Mysteries completion was not confirmed.');
                break;
            case 'mine':
                await mineResources(ctx, 'mine-essence-bank', plan.target, checkpoint, 'Automatic', undefined, 0,
                    { explanation:explainMining({resource:'essence',target:plan.target},order),
                        future: state => magicGoal === undefined ? 0 : futureMagicEssence(state, magicGoal, plan.target) });
                break;
            case 'craft':
                await craftRuneBatch(ctx, plan.rune, checkpoint, order);
                if (!held(strikeRunes[plan.rune].rune)) throw new Error('Missing crafted ' + plan.rune + ' runes.');
                break;
            case 'drops': {
                const { id, item, npc, x, z } = talismanSources[plan.target];
                const wizard = plan.target === 'mind-talisman';
                // The hunt starts with an empty pack; the planned deficit credits banked Mind runes.
                const enough = () => wizard && magicGoal !== undefined && held(mind.rune) >= wizardRuneDeficit;
                await travel(ctx, x, z, 2);
                await lootFromNpc(ctx, item, npc, x, z, 1, {
                    itemId: id, renewOnAttack: true, extraItemId: wizard ? mind.rune : undefined,
                    stop: () => held(id) > 0 || enough(), beforeAttack: checkpoint,
                });
                if (!held(id) && !enough()) throw new Error('No verified drop for ' + plan.target + '.');
                auditEvent('milestone', 'magic-talisman-hunt', { target: plan.target, talismans: held(id),
                    mindRunes: held(mind.rune) });
                break;
            }
        }
    }
}
