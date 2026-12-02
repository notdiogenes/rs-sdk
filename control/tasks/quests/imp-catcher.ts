import { auditEvent } from '../../../sdk/audit-trace';
import { questFood } from './quest-combat';
import { ensureQuestCoins } from './quest-world-supplies';
import { toolkitFight } from './toolkit-quest';
import { runScript } from '../../../sdk/runner';
import { buyQuestSupply, itemNamed, prepareQuestStep, questLog, questPhase, readQuest, talkAt, travel, waitForQuestJournal, type QuestContext } from './shared';
import { climbWizardsTower, leaveWizardsTower } from './wizards-tower';

// Route and hand-in adapted from TestingPurposes/rs-stun-toolkit's q-imp.ts.
const quest = 'Imp Catcher';
const journal = 7340;
const mizgog = /^wizard mizgog$/i;
const beads = [{ name: 'Red bead', id: 1470 }, { name: 'Yellow bead', id: 1472 },
    { name: 'Black bead', id: 1474 }, { name: 'White bead', id: 1476 }].map(bead => ({ ...bead, count: 1 }));

const impSites = [
    [[3011, 3310], [3010, 3326], [3011, 3299]],
    [[2949, 3350], [2949, 3330], [2953, 3363]],
    [[3222, 3292], [3240, 3307], [3214, 3281]],
] as const;

async function visitImpTile(ctx: QuestContext, [x, z]: readonly [number, number]) {
    try {
        await travel(ctx, x, z, 3);
        return true;
    } catch (error) {
        if (!(error instanceof Error) || !/same route made no lasting progress|no path|unreachable/i.test(error.message)) throw error;
        auditEvent('setback', 'imp-site-unreachable', { x, z, message: error.message });
        return false;
    }
}

async function collectBeads(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const missing = () => beads.filter(({ name }) => !sdk.findInventoryItem(itemNamed(name)));
    if (!missing().length) return;
    const weapon = /(?:sword|axe|scimitar|mace|dagger)$/i;
    const keep = /^(?:.* bead|.* sword|.* axe|.* dagger|coins|bread|cooked meat)$/i;
    if (!sdk.findEquipmentItem(weapon)) {
        const attack = sdk.getSkill('Attack')?.baseLevel ?? 1;
        let carried = sdk.findInventoryItem(attack >= 30 ? /^(?:adamant longsword|bronze sword|bronze axe)$/i : /^(?:bronze sword|bronze axe)$/i);
        if (!carried && attack < 20) {
            await prepareQuestStep(ctx, { keep, slots: missing().length + 1,
                withdraw: [{ name: 'Bronze sword', count: 1 }, { name: 'Bronze axe', count: 1 }] });
            carried = sdk.findInventoryItem(/^(?:bronze sword|bronze axe)$/i);
            if (!carried) {
                await ensureQuestCoins(ctx, 25, { keep });
                await travel(ctx, 3231, 3203, 2);
                await buyQuestSupply(ctx, /^bob$/i, 'Bronze axe', 25);
                carried = sdk.findInventoryItem(/^bronze axe$/i);
            }
        }
        if (carried) await bot.equipItem(carried);
    }
    const life = sdk.getState()!.player!.lifeId;
    const collectDrop = async () => {
        const ids = missing().map(item => item.id);
        const drop = (await sdk.scanGroundItems(11)).find(item => ids.includes(item.id) && item.reachable !== false);
        if (!drop) return;
        await bot.pickupItem(drop);
        if (sdk.findInventoryItem(itemNamed(drop.name))) auditEvent('milestone', 'imp-bead-acquired', { id: drop.id, name: drop.name });
    };
    for (let pass = 0; pass < 6 && missing().length; pass++) {
        for (const site of impSites) {
            if (!await visitImpTile(ctx, site[0])) continue;
            let idle = 0;
            let spot = 0;
            let lastMissing = '';
            for (let attempt = 0; attempt < 110 && missing().length && idle < 18; attempt++) {
                await collectDrop();
                if (!missing().length) return;
                const state = sdk.getState();
                const player = state?.player;
                if (!player || player.isDead || player.lifeId !== life) throw new Error('Lost the active player while gathering beads.');
                if (player.hp <= 4) {
                    const food = sdk.findInventoryItem(questFood);
                    if (food) await bot.eatFood(food);
                    else {
                        questPhase('imp-rest', 'Recovering health before hunting imps again');
                        await sdk.waitForCondition(next => (next.player?.hp ?? 0) >= Math.min(player.maxHp, 7), 180_000);
                        lastMissing = '';
                    }
                }
                const remaining = missing().map(item => item.name);
                const needs = remaining.join(', ');
                if (needs !== lastMissing) {
                    questPhase('imp-hunt', { missing: remaining }, `Hunting imps for ${needs.toLowerCase()}`);
                    lastMissing = needs;
                }
                const imp = sdk.getNearbyNpcs().filter(npc => npc.id === 708 && npc.hp !== 0 && !npc.inCombat && npc.reachable !== false)
                    .sort((a, b) => a.distance - b.distance)[0];
                if (imp) {
                    try {
                        await toolkitFight(ctx, imp);
                    } catch (error) {
                        if (!(error instanceof Error) || !/^Imp (?:disappeared|no longer visible)/i.test(error.message)) throw error;
                        auditEvent('setback', 'imp-target-disappeared', { index: imp.index, x: imp.x, z: imp.z, message: error.message });
                    }
                    await sdk.waitForTicks(3);
                    await collectDrop();
                    idle = 0;
                } else {
                    idle++;
                    if (idle % 4 === 0) {
                        spot = (spot + 1) % site.length;
                        await visitImpTile(ctx, site[spot]!);
                    }
                    await sdk.waitForTicks(7);
                }
            }
            if (!missing().length) return;
        }
    }
    throw new Error(`Still missing ${missing().map(item => item.name).join(', ')} after hunting at the mapped imp sites.`);
}

const result = await runScript(async ctx => {
    const { bot, sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 12_000);
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }

    await bot.closeInterface();
    questPhase('imp-prepare-beads', 'Checking for all four colored beads');
    await prepareQuestStep(ctx, { withdraw: beads, beforeBank: () => leaveWizardsTower(ctx) });
    await collectBeads(ctx);

    // The cellar is on plane zero too, but on a separate map.
    if ((sdk.getState()?.player?.worldZ ?? 0) > 9000) await leaveWizardsTower(ctx);
    questPhase('imp-climb-tower', 'Climbing the Wizards’ Tower to Wizard Mizgog');
    await climbWizardsTower(ctx);
    if (readQuest(ctx, journal) === 'not-started') {
        questPhase('imp-start', 'Asking Wizard Mizgog about his lost beads');
        await talkAt(ctx, 3104, 3162, mizgog, [/^give me a quest!$/i, /^give me a quest please\.$/i], 10_000);
        await sdk.waitForCondition(state => state.questJournal?.[journal] === 'in-progress', 8_000);
    }

    questPhase('imp-deliver-beads', 'Giving the four beads to Wizard Mizgog');
    await talkAt(ctx, 3104, 3162, mizgog, [], 10_000);
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal' });
    questPhase('imp-leave-tower', 'Returning to the ground floor of the Wizards’ Tower');
    await bot.closeInterface();
    await leaveWizardsTower(ctx);
}, { printState: false, timeout: 2_700_000 });

if (!result.success) {
    questLog('quest-failed', { quest, error: result.error?.message });
    process.exitCode = 1;
}
