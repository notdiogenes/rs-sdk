import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { itemCount } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { needsCamelotRestock, castCost, eligibleTeleports, stockedTeleport, windStrikeCosts } from '../../sdk/magic-training';
import { teleportById } from '../../sdk/navgrid/teleports';
import { Spells } from '../../sdk/spells';
import { nextGuamStep, slayerTrainer, trainingItems as ids } from '../../sdk/training-supplies';
import type { BotWorldState } from '../../sdk/types';
import { reportTaskActivity } from '../dashboard-task-activity';
import { depositArtisanSurplus, withArtisanBank, withdrawArtisanStock } from './artisan-bank';
import { ensureCoins } from './coin-supply';
import { inspectSlayerAssignment } from './inspect-slayer-assignment';
import { ensureMerlinTool } from './merlin-tools';
import { createArtisanTrainer } from './quests/artisan-training';
import { availableQuestTarget } from './quests/quest-combat';
import { openNearestQuestBank, prepareQuestStep, travel } from './quests/shared';
import { buyShopSupply } from './shop-supply';
import { slayBronzeDragons } from './slay-bronze-dragons';
import { slayOtherworldlyBeings } from './slay-otherworldly-beings';
import { createSupplyResolver } from './supply-requirements';
import { trainCows } from './train-cows';
import type { TaskCheckpoint } from './update-checkpoint';

type Skill = 'Prayer' | 'Slayer' | 'Magic' | 'Firemaking' | 'Herblore';

export async function trainAdditionalSkill(ctx: ScriptContext, skill: Skill, level: number,
    checkpoint: TaskCheckpoint, current: () => BotWorldState) {
    const { sdk, bot } = ctx;
    const stat = (state = current()) => {
        const data = state.skills.find(s => s.name === skill);
        if (!data) throw new Error('Waiting for ' + skill + ' data.');
        return data;
    };
    const held = (id: number) => itemCount(current().inventory, id);
    const find = (id: number) => current().inventory.find(i => i.id === id);
    const bank = (transfer: () => Promise<void>) =>
        withArtisanBank(ctx, skill + ' supplies', () => openNearestQuestBank(ctx), transfer);
    const fund = async (price: number) => { await ensureCoins(ctx, price, { bank: 'nearest', keep: /./ }); };

    async function progress(before: number, output?: number, count = 0) {
        const life = current().player!.lifeId;
        const confirmed = (s: BotWorldState) => output === undefined
            ? stat(s).experience > before : itemCount(s.inventory, output) > count;
        if (!confirmed(current())) {
            await sdk.waitForCondition(s => !s.inGame || !s.player || s.player.lifeId !== life || s.player.isDead ||
                confirmed(s), 10_000);
        }
        const state = current();
        if (!confirmed(state)) throw new Error('Missing ' + skill + ' training effect.');
        auditEvent('check', 'training-effect', { skill, output, before, after: stat(state).experience });
    }

    async function herb() {
        if (stat().level < 3) throw new Error('Herblore needs level 3 from Druidic Ritual.');
        const step = nextGuamStep(current());
        if (step.kind === 'inspect') {
            let purchase = false;
            await bank(async () => {
                const plan = nextGuamStep(current());
                if (plan.kind === 'blocked') throw new Error('Herblore needs ' + plan.reason + ' in inventory or bank.');
                if (plan.kind !== 'withdraw' && plan.kind !== 'buy') return;
                purchase = plan.kind === 'buy';
                await depositArtisanSurplus(ctx, id => Number(plan.items.some(item => item === id)));
                for (const id of plan.items) {
                    if (!held(id)) await withdrawArtisanStock(ctx, id, 1);
                    if (!held(id)) throw new Error('Herblore could not load ingredient ' + id);
                }
            });
            if (purchase) await buyShopSupply(ctx, { id: 'jatix-newt', npc: /^jatix$/i, tile: [2899, 3427],
                itemId: ids.newt }, () => Number(!held(ids.newt)), { fund });
            return;
        }
        if (step.kind !== 'mix' && step.kind !== 'identify') throw new Error('Recheck Herblore supplies with the bank closed.');
        const before = stat().experience, count = held(step.output);
        const action = step.kind === 'identify' ? await sdk.sendUseItem(find(step.first)!.slot, 1)
            : await sdk.sendUseItemOnItem(find(step.first)!.slot, find(step.second)!.slot);
        if (!action.success) throw new Error(action.message);
        await progress(before, step.output, count);
        if (step.output !== ids.unfinished) await progress(before);
    }

    async function fire() {
        if (!held(ids.tinderbox)) await ensureMerlinTool(ctx, ids.tinderbox, { bank: 'nearest', checkpoint });
        if (!held(ids.logs)) {
            await bank(async () => {
                await depositArtisanSurplus(ctx, id => Number(id === ids.tinderbox));
                await withdrawArtisanStock(ctx, ids.logs, 26);
            });
            if (!held(ids.logs)) {
                await createArtisanTrainer(ctx, { checkpoint, keep: /^tinderbox$/i }).ensureAxe();
                await travel(ctx, 3225, 3237, 1);
                const tree = (await sdk.scanNearbyLocs(8)).find(loc => /^tree$/i.test(loc.name) && loc.reachable);
                if (!tree) throw new Error('Firemaking needs logs or a reachable Lumbridge tree.');
                const chopped = await bot.chopTree(tree);
                if (!held(ids.logs)) throw new Error('Could not gather ordinary logs. ' + chopped.message);
            }
        }
        for (const x of [3225, 3226, 3227]) {
            await travel(ctx, x, 3237, 0);
            if ((await sdk.scanNearbyLocs(6)).some(loc => loc.x === x && loc.z === 3237 && /^fire$/i.test(loc.name))) continue;
            const before = stat().experience;
            const result = await bot.burnLogs(/^logs$/i);
            if (result.success || stat().experience > before) return progress(before);
            if (!held(ids.logs)) throw new Error(result.message);
        }
        await sdk.waitForTicks(3);
    }

    let atPen = false;
    let lastTier: string | undefined;

    async function teleport(spell: string) {
        const { label, spellCom, landing, scatter } = teleportById(spell)!;
        const before = stat().experience;
        const costs = castCost(current(), spell).map(r => ({ ...r, before: held(r.obj) }));
        const life = current().player!.lifeId;
        reportTaskActivity('Training Magic with ' + label);
        const sent = await sdk.sendClickComponent(spellCom!);
        if (!sent.success) throw new Error(label + ': ' + sent.message);
        // The player can already be inside the landing area. Require a new cast.
        const landed = (s: BotWorldState) => s.player?.level === landing.level &&
            Math.max(Math.abs(s.player.worldX - landing.x), Math.abs(s.player.worldZ - landing.z)) <= scatter &&
            stat(s).experience > before && costs.every(r => itemCount(s.inventory, r.obj) <= r.before - r.count);
        await sdk.waitForCondition(s => !s.inGame || !s.player || s.player.isDead ||
            s.player.lifeId !== life || landed(s), 12_000);
        if (!landed(current())) throw new Error(label + ' did not confirm the landing, rune use and Magic XP.');
        await progress(before);
        auditEvent('milestone', 'magic-training-teleport', { spell, xp: stat().experience - before });
        // Spell XP is granted before the animation and movement finish.
        await sdk.waitForTicks(4);
    }
    const rejected = new Map<number, number>();
    const strikeReady = () => windStrikeCosts(current()).every(r => held(r.obj) >= r.count);
    async function magic() {
        const tier = eligibleTeleports(current())[0]?.id;
        if (!atPen || !strikeReady() || tier !== lastTier) {
            atPen = false;
            const carried = stockedTeleport(current());
            // On resume a handful of carried Laws can conceal a large order.
            const forecast = tier === 'camelot' && lastTier !== tier && needsCamelotRestock(current(), level);
            const spell = !forecast && carried && (lastTier === tier || carried.id === tier) ? carried.id :
                await createSupplyResolver(ctx, { checkpoint }).ensureStrikeRunes(level);
            lastTier = tier;
            if (stat().baseLevel >= level) return;
            if (spell) return teleport(spell);
        }
        if (!strikeReady()) throw new Error('Wind Strike needs its remaining runes.');
        if (!atPen) {
            await travel(ctx, 3233, 3297, 0);
            atPen = true;
        }
        const state = current();
        const chicken = [41, 1017].map(id => availableQuestTarget(state, id))
            .filter(n => n !== undefined && (rejected.get(n.index) ?? 0) <= state.tick)
            .sort((a, b) => a!.distance - b!.distance)[0];
        if (!chicken) {
            await sdk.waitForTicks(3);
            return;
        }
        const before = stat().experience;
        const cast = await bot.castSpell(chicken, Spells.WIND_STRIKE);
        if (stat().experience > before) return progress(before);
        if (cast.reason === 'no_runes') throw new Error(cast.message);
        rejected.set(chicken.index, current().tick + 8);
        auditEvent('setback', 'training-wind-strike', { index: chicken.index, reason: cast.message });
        await sdk.waitForTicks(2);
    }

    async function prayer() {
        if (!held(ids.bigBones) && !held(ids.bones)) {
            await bank(async () => {
                if (![ids.bigBones, ids.bones].some(id => itemCount(current().bank.items, id))) return;
                await depositArtisanSurplus(ctx, () => 0);
                for (const id of [ids.bigBones, ids.bones]) await withdrawArtisanStock(ctx, id, 28);
            });
        }
        const bones = find(ids.bigBones) ?? find(ids.bones);
        if (!bones) return trainCows(ctx, checkpoint, undefined, level);
        const before = stat().experience;
        const sent = await sdk.sendUseItem(bones.slot, bones.optionsWithIndex.find(o => /^bury$/i.test(o.text))?.opIndex ?? 1);
        if (!sent.success) throw new Error(sent.message);
        await progress(before);
    }

    async function slayer() {
        if (!held(ids.gem)) await prepareQuestStep(ctx, { bank: 'nearest',
            withdraw: [{ id: ids.gem, name: 'Enchanted gem', count: 1 }] });
        const assignment = await inspectSlayerAssignment(ctx);
        const trainer = slayerTrainer(assignment);
        auditEvent('decision', 'slayer-trainer', { trainer, ...assignment });
        if (trainer === 'slay-otherworldly-beings') await slayOtherworldlyBeings(ctx, level);
        else {
            const previous = process.env.NAV_TELEPORTS;
            try { await slayBronzeDragons(ctx, level); }
            finally {
                if (previous === undefined) delete process.env.NAV_TELEPORTS;
                else process.env.NAV_TELEPORTS = previous;
            }
        }
        if (stat().baseLevel < level) throw new Error(`Slayer ${level} needs another supported assignment after ${assignment.target}.`);
    }

    reportTaskActivity(`Training ${skill} to level ${level}`);
    const act = { Prayer: prayer, Herblore: herb, Magic: magic, Firemaking: fire, Slayer: slayer }[skill];
    while (stat().baseLevel < level) {
        throwIfExecutionAborted();
        await checkpoint();
        if (stat().baseLevel >= level) return;
        await bot.dismissBlockingUI();
        await act();
    }
}
