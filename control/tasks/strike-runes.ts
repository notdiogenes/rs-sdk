import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { itemCount } from '../../sdk/item-requirements';
import { nextStrikeStep, runeEssence, runeMysteriesJournal, strikeRunes, type StrikeStep } from '../../sdk/strike-runes';
import type { ScriptContext } from '../../sdk/runner';
import { depositArtisanSurplus, withArtisanBank } from './artisan-bank';
import { craftRuneBatch, leaveStrikeTemple } from './craft-body-runes';
import { mineResources } from './mine-resources';
import { resumeQuestRequirement } from './resolve-activity';
import { lootFromNpc, openNearestQuestBank, travel } from './quests/shared';
import type { TaskCheckpoint } from './update-checkpoint';

const { air, mind } = strikeRunes;

/** Use only from a checkpoint where the backpack may be banked. */
export async function ensureStrikeRunes(ctx: ScriptContext, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const current = () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Rune supply requires fresh state in the same life.');
        return s;
    };
    const held = (id: number) => itemCount(current().inventory, id);
    const ready = () => held(air.rune) > 0 && held(mind.rune) > 0;

    async function load(id: number, quantity: number) {
        const missing = quantity - held(id);
        if (missing <= 0) return;
        const row = current().bank.items.find(item => item.id === id);
        if (!row || row.count < missing) throw new Error('Missing Runecraft stock for item ' + id);
        const transfer = await bot.withdrawItem(row, missing, { asNote: false });
        if (held(id) < quantity) throw new Error('Runecraft withdrawal unconfirmed. ' + transfer.message);
    }

    async function prepare(): Promise<StrikeStep> {
        let step: StrikeStep | undefined;
        await withArtisanBank(ctx, 'Wind Strike supplies', () => openNearestQuestBank(ctx), async () => {
            const s = current();
            const plan = nextStrikeStep(s);
            step = plan;
            auditEvent('decision', 'strike-rune-source', { source: plan.kind, plan });
            if (plan.kind === 'ready') {
                const want = [air.rune, mind.rune].map(id => ({
                    id, count: Math.min(50, held(id) + itemCount(s.bank.items, id)),
                }));
                if (28 - s.inventory.length < want.filter(item => !held(item.id)).length)
                    await depositArtisanSurplus(ctx, id => id === air.rune || id === mind.rune ? Infinity : 0);
                for (const item of want) await load(item.id, item.count);
            } else if (plan.kind === 'craft') {
                const { talisman } = strikeRunes[plan.rune];
                await depositArtisanSurplus(ctx, id => id === talisman ? 1 : id === runeEssence ? plan.essence : 0);
                await load(talisman, 1);
                await load(runeEssence, plan.essence);
                if (held(runeEssence) !== plan.essence) throw new Error('Unexpected essence load before crafting.');
            } else if (plan.kind === 'drops') {
                // Keep the other rune so a usable drop can go straight to the caller.
                await depositArtisanSurplus(ctx, id => id === air.rune || id === mind.rune ? Infinity : 0);
                const other = plan.rune === 'air' ? mind.rune : air.rune;
                if (!held(other) && itemCount(current().bank.items, other)) await load(other, Math.min(50, itemCount(current().bank.items, other)));
            }
        });
        if (!step || step.kind === 'inspect') throw new Error('No live bank observation for rune supplies.');
        return step;
    }

    current();
    await leaveStrikeTemple(ctx);
    while (!ready()) {
        await checkpoint?.();
        if (ready()) break;
        const plan = await prepare();
        current();
        switch (plan.kind) {
            case 'ready':
                if (!ready()) throw new Error('Could not load both strike runes.');
                break;
            case 'quest':
                await resumeQuestRequirement(ctx, 'rune-mysteries');
                if (current().questJournal?.[runeMysteriesJournal] !== 'complete')
                    throw new Error('Rune Mysteries completion was not confirmed.');
                break;
            case 'mine':
                await mineResources(ctx, 'mine-essence-bank', plan.target, checkpoint, 'Automatic');
                break;
            case 'craft':
                await craftRuneBatch(ctx, plan.rune, checkpoint);
                if (!held(strikeRunes[plan.rune].rune)) throw new Error('Missing crafted ' + plan.rune + ' runes.');
                break;
            case 'drops': {
                const id = strikeRunes[plan.rune].rune;
                const satisfied = () => held(id) > 0 || (plan.acceptTalisman && held(mind.talisman) > 0);
                await travel(ctx, 3111, 3166, 2);
                await lootFromNpc(ctx, plan.rune === 'air' ? /^air rune$/i : /^mind rune$/i, /^wizard$/i, 3111, 3166, 1, {
                    itemId: id, priorityItemId: plan.acceptTalisman ? mind.talisman : undefined,
                    stop: satisfied, beforeAttack: checkpoint,
                });
                if (!satisfied()) throw new Error('No verified Wizard drop for ' + plan.rune + ' runes.');
                break;
            }
        }
    }
}
