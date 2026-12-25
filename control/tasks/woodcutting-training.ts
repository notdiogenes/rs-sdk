import { explainGrove, explainSwitch } from '../activity-explanations';
import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { NearbyLoc, NearbyPlayer } from '../../sdk/types';
import { minimumFletchingLevel } from '../fletching-selection';
import { automaticWoodcuttingTrees, gnomeWoodcuttingBank, groveDistance, groveRadius, rankWoodcuttingGroves, woodcuttingBankItem, woodcuttingTrees, yewRespawnDecision, type WoodcuttingSelection,
    type WoodcuttingTree, type WoodcuttingMode } from '../woodcutting-routes';
import { artisanBankGoal, depositArtisanSurplus, withArtisanBank } from './artisan-bank';
import { changeFloor, openNearestQuestBank, questPhase, travel, type QuestContext } from './quests/shared';
import { findTickChopLog, tickChopInterval, woodcuttingTickChop, type TickChopRecipe } from './woodcutting-tick-chop';

export const axes = [
    { id: 1359, name: 'Rune axe' }, { id: 1357, name: 'Adamant axe' },
    { id: 1355, name: 'Mithril axe' }, { id: 1361, name: 'Black axe' },
    { id: 1353, name: 'Steel axe' }, { id: 1349, name: 'Iron axe' },
    { id: 1351, name: 'Bronze axe' },
];

export const axeEquipped = ({ sdk }: QuestContext) => sdk.getEquipment().some(item => axes.some(axe => axe.id === item.id));
export const carriedAxe = ({ sdk }: QuestContext) => axes.find(axe => sdk.getInventory().some(item => item.id === axe.id));

const cuttingAnimations = new Set([867, 869, 871, 873, 875, 877, 879]);
const isChopping = (animation?: number) => animation !== undefined && cuttingAnimations.has(animation);
const tile = (player: { worldX: number; worldZ: number }) => ({ x: player.worldX, z: player.worldZ });
const locKey = (loc: NearbyLoc) => `${loc.x}:${loc.z}`;
export type WoodcuttingGrove = ReturnType<typeof rankWoodcuttingGroves>[number];
type ChopMiss = { message?: string; felled: boolean };
type HarvestOptions = {
    unload?: (site: WoodcuttingGrove) => Promise<boolean>;
    readyToUnload?: () => boolean;
    tickManipulation?: true | TickChopRecipe;
};
export type WoodcuttingBankCheck = (deposit: () => Promise<void>) => Promise<boolean>;
type TrainingOptions = {
    bankTarget?: number;
    prepare?: (tree: WoodcuttingTree, checkBank?: WoodcuttingBankCheck) => Promise<void>;
};

const recheckTicks = 3;
const blockedGroveTicks = 15;
const attemptsPerTree = 3;
const treeSizes = new Map<number, number>(Object.values(woodcuttingTrees).flatMap(({ locs, size }) =>
    locs.map(id => [id, size]),
));

function treeDistance(player: { x: number; z: number }, tree: NearbyLoc, size: number) {
    const x = player.x - tree.x;
    const z = player.z - tree.z;
    return Math.max(0, -x, x - size + 1, -z, z - size + 1);
}

function occupiedTrees(trees: NearbyLoc[], players: NearbyPlayer[]) {
    const occupied = new Set<NearbyLoc>();
    for (const player of players) {
        if (!isChopping(player.animId)) continue;
        let nearest: NearbyLoc | undefined;
        let distance = 1;
        let tied = false;
        for (const tree of trees) {
            const approach = treeDistance(player, tree, treeSizes.get(tree.id) ?? 2);
            if (approach > distance) continue;
            if (nearest && approach === distance) {
                tied = true;
                continue;
            }
            nearest = tree;
            distance = approach;
            tied = false;
        }
        if (nearest && !tied) occupied.add(nearest);
    }
    return occupied;
}

function atGnomeBankFloor(ctx: QuestContext) {
    const player = ctx.sdk.getState()?.player;
    return player?.level === 1 && groveDistance(tile(player), gnomeWoodcuttingBank) <= 13;
}

async function leaveGnomeBank(ctx: QuestContext) {
    if (!atGnomeBankFloor(ctx)) return;
    const { x, z } = gnomeWoodcuttingBank.stairs;
    await changeFloor(ctx, 'down', x, z, 0);
}

export async function openWoodcuttingBank(ctx: QuestContext, { bank }: WoodcuttingGrove) {
    if (bank.stairs) {
        if (!atGnomeBankFloor(ctx)) {
            const { x, z } = bank.stairs;
            await travel(ctx, x, z, 2);
            await changeFloor(ctx, 'up', x, z, 0);
        }
    } else {
        await leaveGnomeBank(ctx);
    }
    await travel(ctx, bank.x, bank.z, 1, bank.stairs ? 1 : 0);
    const opened = await ctx.bot.openBank();
    if (!opened.success) throw new Error(opened.message);
}

export const tickLogReserve = 2;

export function woodcuttingLoadout(ctx: QuestContext, tickManipulation?: boolean) {
    const axe = axeEquipped(ctx) ? undefined : carriedAxe(ctx)?.id;
    const tickLog = tickManipulation ? findTickChopLog(ctx.sdk)?.logId : undefined;
    return (id: number) => id === tickLog ? tickLogReserve : Number(id === axe || tickManipulation === true && id === 946);
}

export async function trainWoodcuttingAtGroves(ctx: QuestContext, selection: WoodcuttingSelection,
    targetLevel: number, checkpoint: () => Promise<void>, { bankTarget, prepare }: TrainingOptions = {}) {
    const { sdk, bot } = ctx;
    const { tree: requested, mode } = selection;
    const logs = new Set<number>((requested === 'auto' ? automaticWoodcuttingTrees : [requested]).map(tree => woodcuttingTrees[tree].log));
    const level = () => sdk.getSkill('Woodcutting')?.baseLevel ?? 1;
    const full = () => sdk.getInventory().length >= 28;

    const bankItem = woodcuttingBankItem(selection);
    const stock = artisanBankGoal(ctx, bankItem, bankTarget);
    const stockMet = () => stock?.met() === true;
    const bankable = () => !!bankItem && stock?.readyToBank(woodcuttingLoadout(ctx, selection.tickManipulation)(bankItem.id)) === true;

    async function depositAndCheckStock(deposit: () => Promise<void>) {
        if (stock) return stock.check(deposit);
        await deposit();
        return false;
    }

    async function unload(site: WoodcuttingGrove) {
        const keep = woodcuttingLoadout(ctx, selection.tickManipulation);
        if (mode === 'drop') {
            questPhase('woodcutting-drop', { grove: site.grove.name }, 'Drop the cut logs');
            for (const id of logs) {
                const carried = sdk.getInventory().filter(item => item.id === id);
                const amount = carried.length - keep(id);
                if (amount <= 0) continue;
                const dropped = await bot.dropItem(carried[0]!, keep(id) ? amount : 'all');
                if (!dropped.success) throw new Error(dropped.message);
            }
            if (!full()) return false;
        }

        const { bank } = site;
        questPhase('woodcutting-bank', { bank: bank.name, grove: site.grove.name }, `Bank Woodcutting supplies at ${bank.name}`);
        await withArtisanBank(ctx, 'Woodcutting unload', () => openWoodcuttingBank(ctx, site), async () => {
            await depositAndCheckStock(() => depositArtisanSurplus(ctx, keep));
        });
        return true;
    }

    if (requested !== 'auto' && level() < woodcuttingTrees[requested].level) {
        throw new Error(`${woodcuttingTrees[requested].label} trees require Woodcutting ${woodcuttingTrees[requested].level}.`);
    }
    const selectedTree = () => requested === 'auto'
        ? automaticWoodcuttingTrees.findLast(tree => woodcuttingTrees[tree].level <= level()) ?? 'normal'
        : requested;
    if (prepare) await prepare(selectedTree(), stock ? depositAndCheckStock : undefined);
    else if (stock) {
        const player = sdk.getState()?.player;
        if (!player) throw new Error('Woodcutting preparation: could not locate the player to check the bank total.');
        await unload(rankWoodcuttingGroves(selectedTree(), mode, tile(player))[0]!);
    }
    while (!stockMet() && level() < targetLevel) {
        const tree = selectedTree();
        const next = requested === 'auto' && automaticWoodcuttingTrees.find(tree => woodcuttingTrees[tree].level > level());
        const goal = next ? Math.min(targetLevel, woodcuttingTrees[next].level) : targetLevel;
        const minimum = minimumFletchingLevel({ tree, product: 'auto', mode });
        const needsSetupLogs = () => selection.tickManipulation === true && (sdk.getSkill('Fletching')?.level ?? 1) < minimum && !findTickChopLog(sdk);
        if (needsSetupLogs()) {
            questPhase('woodcutting-tick-setup', 'Gather normal logs for tick manipulation');
            if (sdk.getInventory().length > 28 - tickLogReserve) {
                await withArtisanBank(ctx, 'Woodcutting tick setup', () => openNearestQuestBank(ctx),
                    () => depositArtisanSurplus(ctx, woodcuttingLoadout(ctx, true)));
            }
            const supplied = () => level() >= goal ||
                sdk.getInventory().filter(item => item.id === woodcuttingTrees.normal.log).length >= tickLogReserve;
            await workAtWoodcuttingGroves(ctx, 'normal', 'drop', supplied, checkpoint);
        }
        const finishedGrove = () => stockMet() || level() >= goal || (needsSetupLogs() && !bankable());
        await workAtWoodcuttingGroves(ctx, tree, mode, finishedGrove, checkpoint, {
            unload,
            readyToUnload: stock ? bankable : undefined,
            tickManipulation: selection.tickManipulation ? true : undefined,
        });
    }
    stock?.report();
}

export async function workAtWoodcuttingGroves(ctx: QuestContext, tree: WoodcuttingTree, mode: WoodcuttingMode,
    until: () => boolean, checkpoint: () => Promise<void>, { unload, readyToUnload, tickManipulation }: HarvestOptions = {}) {
    const { sdk, bot } = ctx;
    const settings = woodcuttingTrees[tree];
    const treeIds: readonly number[] = settings.locs;
    const stumpIds: readonly number[] = settings.stumps;
    const xp = () => sdk.getSkill('Woodcutting')?.experience ?? 0;
    const full = () => sdk.getInventory().length >= 28;
    const life = sdk.getState()?.player?.lifeId;
    const done = () => until() || (!unload && full());
    const shouldUnload = () => full() || readyToUnload?.() === true;
    const tickChop = tickManipulation ? woodcuttingTickChop(sdk, tickManipulation === true ? undefined : tickManipulation) : undefined;
    const lastStanding = new Map<string, number>();

    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player || state.player.isDead || state.player.lifeId !== life) {
            throw new Error('Lost the active player while training Woodcutting.');
        }
        return { ...state, player: state.player };
    }

    const stumpAt = (locs: NearbyLoc[], target: NearbyLoc) =>
        locs.some(loc => stumpIds.includes(loc.id) && loc.x === target.x && loc.z === target.z);

    function observeChop(state: ReturnType<typeof current>, target: NearbyLoc) {
        // Keep the ages of neighboring yews current during long chops without
        // requesting extra scans or counting trees outside this grove.
        if (tree === 'yew') {
            for (const loc of state.nearbyLocs) {
                if (!treeIds.includes(loc.id)) continue;
                const key = locKey(loc);
                if (lastStanding.has(key)) lastStanding.set(key, state.tick);
            }
        }
        return stumpAt(state.nearbyLocs, target);
    }

    async function chopWithTickManipulation(tree: NearbyLoc): Promise<boolean> {
        if (!tickChop) return false;
        const unavailable = (error: unknown) => {
            current();
            auditEvent('setback', 'woodcutting-tick-manipulation-unavailable', { tree: { x: tree.x, z: tree.z }, message: String(error) });
        };
        const prepared = await tickChop.prepare().catch(unavailable);
        if (!prepared) return false;
        let previousXp = xp();
        let nextSwing = current().tick;
        let lastActive = nextSwing;
        auditEvent('decision', 'woodcutting-tick-manipulation', { tree: { x: tree.x, z: tree.z }, log: prepared.logId });
        while (!done() && !shouldUnload()) {
            const state = current();
            if (observeChop(state, tree)) return true;
            if (treeDistance(tile(state.player), tree, settings.size) > 1) return false;
            const experience = xp();
            if (experience > previousXp) {
                previousXp = experience;
                lastActive = state.tick;
                await checkpoint();
            }
            if (isChopping(state.player.animId)) lastActive = state.tick;
            // Fletching can mask the axe animation on a long run without XP.
            // Only a fresh server message counts, never the dispatch itself.
            for (const message of state.gameMessages ?? []) {
                if (message.tick > lastActive && message.type === 0 && !message.sender &&
                    message.text === 'You swing your axe at the tree.') lastActive = message.tick;
            }
            if (state.tick - lastActive >= 24) return false;
            if (state.tick >= nextSwing) {
                const swing = await tickChop.swing(tree, prepared).catch(unavailable);
                if (swing === 'tree_unavailable') {
                    // The client can see the stump before the next SDK snapshot.
                    return stumpAt(await sdk.scanNearbyLocs(settings.size + 1), tree);
                }
                if (!swing) return stumpAt(current().nearbyLocs, tree);
                nextSwing = Math.max(state.tick, swing.dispatchTick) + tickChopInterval;
            }
            await sdk.waitForCondition(next => next.tick > state.tick, 5000);
        }
        return true;
    }

    async function chop(tree: NearbyLoc): Promise<ChopMiss | undefined> {
        await bot.dismissBlockingUI();
        const start = current();
        const before = xp();
        const sendChop = () => sdk.sendInteractLoc(tree.x, tree.z, tree.id, 1);
        // A gain completes this chop even if the client reports the tree gone
        // before its stump appears. Rescan instead of clicking that tile again.
        const tickChopFinished = async () => await chopWithTickManipulation(tree) || xp() > before;
        let nearest = treeDistance(tile(start.player), tree, settings.size);
        let tryTickChop = tickChop?.ready();
        if (tryTickChop && nearest <= 1) {
            if (await tickChopFinished()) return;
            // We may have passed the tree en route to the grove during recipe discovery.
            tryTickChop = treeDistance(tile(current().player), tree, settings.size) > 1;
        }
        const action = await sendChop();
        if (!action.success) return { message: action.message, felled: false };
        let lastActive = current().tick;
        let retargeted = false;
        while (xp() <= before) {
            await sdk.waitForTicks(1);
            const state = current();
            if (xp() > before) break;
            const distance = treeDistance(tile(state.player), tree, settings.size);
            if (observeChop(state, tree)) {
                return { message: 'The tree was felled before a log was gained.', felled: true };
            }
            // A queued travel step can carry us past the tree after the first click.
            // Retry once after losing adjacency, without interrupting a dry streak.
            if (!retargeted && nearest <= 1 && distance > 1 && state.tick - lastActive >= recheckTicks) {
                retargeted = true;
                const retry = await sendChop();
                if (!retry.success) return { message: retry.message, felled: false };
                lastActive = current().tick;
                nearest = distance;
                continue;
            }
            if (tryTickChop && distance <= 1) {
                tryTickChop = false;
                if (await tickChopFinished()) return;
                const restarted = await sendChop();
                if (!restarted.success) return { message: restarted.message, felled: false };
                lastActive = current().tick;
            }
            // Magic trees can take many swings. Keep the action running while
            // the player is approaching the target or visibly chopping.
            if (distance < nearest || distance <= 1 && isChopping(state.player.animId)) lastActive = state.tick;
            nearest = Math.min(nearest, distance);
            if (state.tick - lastActive >= 24) {
                return { message: 'No Woodcutting swing or XP was observed.', felled: false };
            }
        }
    }

    while (!done()) {
        const sites = rankWoodcuttingGroves(tree, mode, tile(current().player));
        auditEvent('decision', 'woodcutting-ranked-groves', {
            tree, mode, groves: sites.map(({ grove, bank, trees }) => ({ grove, bank, trees })),
        });
        let switched: { grove: string; reason: string; estimatedWaitTicks?: number; switchTicks?: number } | undefined;
        let reachable = false;
        let lastRouteError: unknown;
        for (const site of sites) {
            if (done()) return;
            const { grove } = site;
            const explanation = explainGrove(grove.name, {tree,mode,groves:sites}, switched);
            switched = undefined;
            lastStanding.clear();
            const failures = new Map<string, number>();
            let blocked: { reason: 'occupied' | 'no-reachable-tree'; since: number } | undefined;
            let waitingForRespawn = false;
            let needsTravel: 'approach' | 'route' | undefined = 'approach';
            while (!done()) {
                current();
                if (shouldUnload() && await unload?.(site)) needsTravel = 'approach';
                if (done()) return site;
                let direct = false;
                try {
                    if (needsTravel) {
                        questPhase('woodcutting-grove', { tree, mode, grove: grove.name, explanation }, `Chop ${settings.label.toLowerCase()} trees at ${grove.name}`);
                        await leaveGnomeBank(ctx);
                        const player = current().player;
                        direct = needsTravel === 'approach' && player.level === 0 && groveDistance(tile(player), grove) <= groveRadius;
                        if (!direct) await travel(ctx, grove.x, grove.z, 2);
                        needsTravel = undefined;
                    }
                } catch (error) {
                    current();
                    lastRouteError = error;
                    auditEvent('setback', 'woodcutting-route-failed', { grove: grove.name, message: String(error) });
                    break;
                }

                reachable = true;
                const scanned = await sdk.scanNearbyLocs(2 * groveRadius + settings.size);
                const state = current();
                const nearby = scanned.length ? scanned : state.nearbyLocs;
                const standing = nearby.filter(loc => treeIds.includes(loc.id) && loc.reachable !== false &&
                    groveDistance(loc, grove) <= groveRadius);
                for (const loc of standing) lastStanding.set(locKey(loc), state.tick);
                const stumps = nearby.filter(loc => stumpIds.includes(loc.id) && lastStanding.has(locKey(loc)));
                for (const loc of stumps) failures.delete(locKey(loc));
                // Include other species so a player chopping a neighboring tree
                // does not claim a tree of the selected species.
                const visibleTrees = nearby.filter(loc => treeSizes.has(loc.id) ||
                    loc.optionsWithIndex?.some(option => /^chop down$/i.test(option.text)));
                const occupied = occupiedTrees(visibleTrees, sdk.getNearbyPlayers());
                const unoccupied = standing.filter(loc => !occupied.has(loc));
                const occupiedCount = standing.length - unoccupied.length;
                const attempts = (loc: NearbyLoc) => failures.get(locKey(loc)) ?? 0;
                const target = unoccupied.filter(loc => attempts(loc) < attemptsPerTree)
                    .sort((a, b) => attempts(a) - attempts(b) || a.distance - b.distance)[0];

                // When already inside the grove, try a reachable tree before walking to the anchor.
                // If the scan or interaction fails, use the normal route once.
                if (direct && !target?.reachable) {
                    needsTravel = 'route';
                    continue;
                }
                if (target) {
                    blocked = undefined;
                    if (waitingForRespawn) {
                        questPhase('woodcutting-grove', { tree, mode, grove: grove.name, explanation }, `Chop ${settings.label.toLowerCase()} trees at ${grove.name}`);
                        waitingForRespawn = false;
                    }
                    const miss = await chop(target);
                    if (!miss) {
                        failures.clear();
                        await checkpoint();
                        continue;
                    }
                    if (!miss.felled) failures.set(locKey(target), attempts(target) + 1);
                    if (direct) needsTravel = 'route';
                    auditEvent('setback', 'woodcutting-tree-unavailable', {
                        grove: grove.name, tree: { x: target.x, z: target.z, id: target.id },
                        attempts: attempts(target), felled: miss.felled, message: miss.message,
                    });
                } else if (stumps.length && !occupiedCount) {
                    blocked = undefined;
                    // Only leave a fully observed, depleted yew grove. The fallback
                    // grove has no untried destination, so do not bounce back.
                    const respawn = tree === 'yew' && !standing.length && stumps.length === site.trees &&
                        lastStanding.size === site.trees && site === sites[0] && sites.length > 1
                        ? yewRespawnDecision(state.tick - Math.min(...lastStanding.values())) : undefined;
                    if (respawn?.shouldSwitch) {
                        switched = { grove: grove.name, reason: 'yew-respawn', ...respawn };
                        auditEvent('decision', 'woodcutting-switch-grove', {
                            ...switched, tick: state.tick, stumps: stumps.length,
                            destination: sites[1]!.grove.name, explanation: explainSwitch(switched),
                        });
                        await checkpoint();
                        break;
                    }
                    if (!waitingForRespawn) {
                        questPhase('woodcutting-respawn', { grove: grove.name, stumps: stumps.length, ...respawn,
                            explanation:{quantity:`${stumps.length} stumps at ${grove.name} · next check in ${recheckTicks} ticks`} },
                            `Wait for ${settings.label.toLowerCase()} trees to respawn at ${grove.name}`);
                    }
                    waitingForRespawn = true;
                } else {
                    const reason = standing.length && !unoccupied.length ? 'occupied' : 'no-reachable-tree';
                    if (blocked?.reason !== reason) blocked = { reason, since: state.tick };
                    if (unoccupied.length || state.tick - blocked.since >= blockedGroveTicks) {
                        switched = {grove:grove.name, reason:unoccupied.length ? 'repeated-action-failures' : reason};
                        auditEvent('decision', 'woodcutting-switch-grove', {
                            ...switched, explanation:explainSwitch(switched),
                            standing: standing.length, occupied: occupiedCount, blockedTicks: state.tick - blocked.since,
                        });
                        break;
                    }
                }
                await checkpoint();
                await sdk.waitForTicks(recheckTicks);
            }
            if (done()) return site;
        }
        if (done()) return;
        if (!reachable || full()) throw new Error(`Could not use a ${settings.label.toLowerCase()} grove: ${lastRouteError}`);
        questPhase('woodcutting-retry-groves', { tree }, `Wait to recheck ${settings.label.toLowerCase()} groves`);
        await checkpoint();
        await sdk.waitForTicks(10);
    }
}
