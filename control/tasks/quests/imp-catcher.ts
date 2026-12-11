import { auditEvent } from '../../../sdk/audit-trace';
import { ensureCoins } from '../coin-supply';
import { buyShopSupply } from '../shop-supply';
import { resolveItemSupply } from '../supply-sources';
import { questFood } from './quest-combat';
import { toolkitFight } from './toolkit-quest';
import { runScript } from '../../../sdk/runner';
import type { BotWorldState, NearbyNpc } from '../../../sdk/types';
import { prepareQuestStep, questLog, questPhase, readQuest, talkAt, travel, waitForQuestJournal, type QuestContext } from './shared';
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
const huntNoProgressMs = 5 * 60_000;
const targetRetryTicks = 75;
const routeRetryTicks = 75;

async function visitImpTile(ctx: QuestContext, [x, z]: readonly [number, number]) {
    try {
        await travel(ctx, x, z, 3);
        return true;
    } catch (error) {
        if (!(error instanceof Error) || !/same route made no lasting progress|no path|no route|unreachable|walk timed out|route search reached its budget/i.test(error.message)) throw error;
        auditEvent('setback', 'imp-site-unreachable', { x, z, message: error.message });
        return false;
    }
}

async function huntImp(ctx: QuestContext, imp: NearbyNpc) {
    const { sdk } = ctx;
    const start = sdk.getState();
    const startTick = start?.tick ?? 0;
    const startRevision = start?.revision ?? startTick;
    const life = start?.player?.lifeId;
    let engaged = false;
    let defeated = false;
    const observe = (state: BotWorldState) => {
        if (!state.player || state.player.isDead || state.player.lifeId !== life) return;
        const fresh = state.combatEvents.filter(event => event.sourceType === 'player' && event.targetType === 'npc' &&
            event.targetIndex === imp.index && (event.observationId === undefined ? event.tick > startTick :
                event.observationId > startRevision));
        const combat = state.player.combat;
        engaged ||= (combat.inCombat && combat.targetType === 'npc' && combat.targetIndex === imp.index) ||
            fresh.some(event => event.type === 'damage_dealt' && event.damage > 0);
        defeated ||= fresh.some(event => event.type === 'kill') ||
            (engaged && state.nearbyNpcs.some(npc => npc.index === imp.index && npc.id === imp.id && npc.hp === 0));
    };
    const unsubscribe = sdk.onStateUpdate(observe);
    try {
        await toolkitFight(ctx, imp, () => defeated);
        return defeated;
    } catch (error) {
        if (!(error instanceof Error) || !/^(?:Cannot reach Imp(?::|$)|Imp (?:disappeared|no longer visible)|Timed out fighting Imp\.$)/i.test(error.message)) throw error;
        const player = sdk.getState()?.player;
        if (!player || player.isDead || player.lifeId !== life) throw error;
        auditEvent('setback', 'imp-target-unavailable', { index: imp.index, x: imp.x, z: imp.z, message: error.message });
        return false;
    } finally {
        unsubscribe();
    }
}

export async function collectBeads(ctx: QuestContext) {
    const { bot, sdk } = ctx;
    const missing = () => beads.filter(({ id }) => !sdk.getInventory().some(item => item.id === id));
    if (!missing().length) return;
    const weapon = /(?:sword|axe|scimitar|mace|dagger)$/i;
    const keep = /^(?:.* bead|.* sword|.* axe|.* dagger|coins|bread|cooked meat)$/i;
    if (!sdk.findEquipmentItem(weapon)) {
        const attack = sdk.getSkill('Attack')?.baseLevel ?? 1;
        const eligible = attack >= 30 ? /^(?:adamant longsword|bronze sword|bronze axe)$/i : /^(?:bronze sword|bronze axe)$/i;
        if (attack < 20) {
            await resolveItemSupply(ctx, { name: 'Bronze sword or axe', count: () => Number(!!sdk.findInventoryItem(eligible)), sources: [
                { id: 'bank', acquire: () => prepareQuestStep(ctx, { keep, slots: missing().length + 1, withdrawAny: true,
                    withdraw: [{ name: 'Bronze sword', count: 1 }, { name: 'Bronze axe', count: 1 }] }) },
                { id: 'bob', acquire: async () => {
                    await buyShopSupply(ctx, { id: 'bob', npc: /^bob$/i, tile: [3231, 3203], itemId: 1351, tolerance: 2 },
                        () => Number(!sdk.findInventoryItem(eligible)), { maxUnitPrice: 25, fund: target => ensureCoins(ctx, target, { keep }) });
                } },
            ] });
        }
        const carried = sdk.findInventoryItem(eligible);
        if (carried) await bot.equipItem(carried);
    }
    const life = sdk.getState()!.player!.lifeId;
    const activePlayer = () => {
        const player = sdk.getState()?.player;
        if (!player || player.isDead || player.lifeId !== life) throw new Error('Lost the active player while gathering beads.');
        return player;
    };
    const collectDrop = async () => {
        const ids = missing().map(item => item.id);
        const drop = (await sdk.scanGroundItems(11)).find(item => ids.includes(item.id) && item.reachable !== false);
        if (!drop) return;
        await bot.pickupItem(drop);
        if (sdk.getInventory().some(item => item.id === drop.id)) auditEvent('milestone', 'imp-bead-acquired', { id: drop.id, name: drop.name });
    };
    const retryAfter = new Map<number, number>();
    while (missing().length) {
        let visitedArea = false;
        for (const site of impSites) {
            activePlayer();
            const remainingBeads = missing().map(item => item.name);
            questPhase('imp-relocate', { destination: site[0], missing: remainingBeads }, 'Relocating to another imp hunting area');
            let spot = 0;
            while (spot < site.length && !await visitImpTile(ctx, site[spot]!)) spot++;
            if (spot === site.length) continue;
            visitedArea = true;
            let lastProgress = Date.now();
            let previousMissing = remainingBeads.length;
            let idle = 0;
            let lastMissing = '';
            for (let attempt = 0; attempt < 110 && missing().length && idle < 18; attempt++) {
                const player = activePlayer();
                await collectDrop();
                const remaining = missing().map(item => item.name);
                if (!remaining.length) return;
                if (remaining.length < previousMissing) lastProgress = Date.now();
                previousMissing = remaining.length;
                if (Date.now() - lastProgress >= huntNoProgressMs) {
                    auditEvent('setback', 'imp-area-no-progress', { area: site[0], missing: remaining });
                    break;
                }
                if (player.hp <= 4) {
                    const food = sdk.findInventoryItem(questFood);
                    if (food) await bot.eatFood(food);
                    else {
                        questPhase('imp-rest', 'Recovering health before hunting imps again');
                        await sdk.waitForCondition(next => (next.player?.hp ?? 0) >= Math.min(player.maxHp, 7), 180_000);
                        lastMissing = '';
                    }
                }
                const needs = remaining.join(', ');
                if (needs !== lastMissing) {
                    questPhase('imp-hunt', { missing: remaining }, `Hunting imps for ${needs.toLowerCase()}`);
                    lastMissing = needs;
                }
                const tick = sdk.getState()?.tick ?? 0;
                const imp = sdk.getNearbyNpcs().filter(npc => npc.id === 708 && npc.hp !== 0 && !npc.inCombat && npc.reachable !== false &&
                    (retryAfter.get(npc.index) ?? 0) <= tick)
                    .sort((a, b) => a.distance - b.distance)[0];
                if (imp && await huntImp(ctx, imp)) {
                    lastProgress = Date.now();
                    retryAfter.delete(imp.index);
                    await sdk.waitForTicks(3);
                    await collectDrop();
                    idle = 0;
                } else {
                    if (imp) retryAfter.set(imp.index, (sdk.getState()?.tick ?? tick) + targetRetryTicks);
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
        if (!visitedArea) questPhase('imp-route-retry', 'Waiting briefly before retrying routes to the imp hunting areas');
        await sdk.waitForTicks(visitedArea ? 7 : routeRetryTicks);
    }
}

async function impCatcher(ctx: QuestContext) {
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
}

if (import.meta.main) {
    const result = await runScript(impCatcher, { printState: false });
    if (!result.success) {
        questLog('quest-failed', { quest, error: result.error?.message });
        process.exitCode = 1;
    }
}
