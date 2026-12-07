import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { NearbyLoc, NearbyPlayer } from '../../sdk/types';
import { minimumFletchingLevel } from '../fletching-selection';
import { gnomeWoodcuttingBank, groveDistance, groveRadius, rankWoodcuttingGroves, woodcuttingTrees, type WoodcuttingSelection,
    type WoodcuttingTree, type WoodcuttingMode } from '../woodcutting-routes';
import { changeFloor, makeQuestBankSpace, prepareQuestStep, questPhase, travel, type QuestContext } from './quests/shared';
import { findTickChopLog, tickChopInterval, woodcuttingTickChop, type TickChopRecipe } from './woodcutting-tick-chop';

const defaultTrees = ['normal', 'oak', 'willow'] as const;
const cuttingAnimations = new Set([867, 869, 871, 873, 875, 877, 879]);
const isChopping = (animation?: number) => animation !== undefined && cuttingAnimations.has(animation);
const tile = (player: { worldX: number; worldZ: number }) => ({ x: player.worldX, z: player.worldZ });
const locKey = (loc: NearbyLoc) => `${loc.x}:${loc.z}`;
export type WoodcuttingGrove = ReturnType<typeof rankWoodcuttingGroves>[number];
type ChopMiss = { message?: string; felled: boolean };
type HarvestOptions = { onFull?: (site: WoodcuttingGrove) => Promise<void>; tickManipulation?: true | TickChopRecipe };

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

export async function trainWoodcuttingAtGroves(ctx: QuestContext, selection: WoodcuttingSelection,
    targetLevel: number, checkpoint: () => Promise<void>) {
    const { sdk, bot } = ctx;
    const { tree: requested, mode } = selection;
    const logs = new Set<number>((requested === 'auto' ? defaultTrees : [requested]).map(tree => woodcuttingTrees[tree].log));
    const level = () => sdk.getSkill('Woodcutting')?.baseLevel ?? 1;
    const full = () => sdk.getInventory().length >= 28;
    const keepEquipment = selection.tickManipulation ? /^(?:coins|.* axe|knife)$/i : /^(?:coins|.* axe)$/i;
    const reserve = 2;
    const amountToUnload = (id: number) => sdk.getInventory().filter(item => item.id === id).length -
        (selection.tickManipulation && findTickChopLog(sdk)?.logId === id ? reserve : 0);

    async function unload(site: WoodcuttingGrove) {
        if (mode === 'bank') {
            const { bank } = site;
            questPhase('woodcutting-bank', { bank: bank.name, grove: site.grove.name }, `Bank logs at ${bank.name}`);
            await openWoodcuttingBank(ctx, site);
            try {
                const carried = new Set(sdk.getInventory().filter(item => logs.has(item.id)).map(item => item.id));
                for (const id of carried) {
                    const item = sdk.getInventory().find(item => item.id === id);
                    if (!item) continue;
                    const amount = amountToUnload(id);
                    if (amount <= 0) continue;
                    const deposit = await bot.depositItem(item, selection.tickManipulation ? amount : -1);
                    if (!deposit.success) throw new Error(deposit.message);
                }
                if (full()) await makeQuestBankSpace(ctx, 1, keepEquipment,
                    item => selection.tickManipulation === true && findTickChopLog(sdk)?.logId === item.id);
            } finally {
                if (sdk.isBankOpen()) await bot.closeBank();
            }
            return;
        }

        questPhase('woodcutting-drop', { grove: site.grove.name }, 'Drop the cut logs');
        for (const id of logs) {
            const item = sdk.getInventory().find(item => item.id === id);
            if (!item) continue;
            const amount = amountToUnload(id);
            if (amount <= 0) continue;
            const dropped = await bot.dropItem(item, selection.tickManipulation ? amount : 'all');
            if (!dropped.success) throw new Error(dropped.message);
        }
        if (full()) throw new Error('The backpack is full and has no logs from the selected Woodcutting trees to drop.');
    }

    if (requested !== 'auto' && level() < woodcuttingTrees[requested].level) {
        throw new Error(`${woodcuttingTrees[requested].label} trees require Woodcutting ${woodcuttingTrees[requested].level}.`);
    }
    while (level() < targetLevel) {
        const tree: WoodcuttingTree = requested === 'auto'
            ? defaultTrees.findLast(tree => woodcuttingTrees[tree].level <= level()) ?? 'normal'
            : requested;
        const next = requested === 'auto' && defaultTrees.find(tree => woodcuttingTrees[tree].level > level());
        const goal = next ? Math.min(targetLevel, woodcuttingTrees[next].level) : targetLevel;
        const minimum = minimumFletchingLevel({ tree, product: 'auto', mode });
        const needsSetupLogs = () => selection.tickManipulation === true && (sdk.getSkill('Fletching')?.level ?? 1) < minimum && !findTickChopLog(sdk);
        if (needsSetupLogs()) {
            questPhase('woodcutting-tick-setup', 'Gather normal logs for tick manipulation');
            if (sdk.getInventory().length > 28 - reserve) {
                await prepareQuestStep(ctx, { bank: 'nearest', slots: reserve, keep: keepEquipment });
            }
            const supplied = () => level() >= goal || sdk.getInventory().filter(item => item.id === woodcuttingTrees.normal.log).length >= reserve;
            await workAtWoodcuttingGroves(ctx, 'normal', 'drop', supplied, checkpoint);
        }
        await workAtWoodcuttingGroves(ctx, tree, mode, () => level() >= goal || needsSetupLogs(), checkpoint, {
            onFull: unload,
            tickManipulation: selection.tickManipulation ? true : undefined,
        });
    }
}

export async function workAtWoodcuttingGroves(ctx: QuestContext, tree: WoodcuttingTree, mode: WoodcuttingMode,
    until: () => boolean, checkpoint: () => Promise<void>, { onFull, tickManipulation }: HarvestOptions = {}) {
    const { sdk, bot } = ctx;
    const settings = woodcuttingTrees[tree];
    const treeIds: readonly number[] = settings.locs;
    const stumpIds: readonly number[] = settings.stumps;
    const xp = () => sdk.getSkill('Woodcutting')?.experience ?? 0;
    const full = () => sdk.getInventory().length >= 28;
    const life = sdk.getState()?.player?.lifeId;
    const done = () => until() || (!onFull && full());
    const tickChop = tickManipulation ? woodcuttingTickChop(sdk, tickManipulation === true ? undefined : tickManipulation) : undefined;

    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player || state.player.isDead || state.player.lifeId !== life) {
            throw new Error('Lost the active player while training Woodcutting.');
        }
        return { ...state, player: state.player };
    }

    const stumpAt = (state: ReturnType<typeof current>, tree: NearbyLoc) =>
        state.nearbyLocs.some(loc => stumpIds.includes(loc.id) && loc.x === tree.x && loc.z === tree.z);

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
        while (!done() && !full()) {
            const state = current();
            if (stumpAt(state, tree)) return true;
            if (treeDistance(tile(state.player), tree, settings.size) > 1) return false;
            const experience = xp();
            if (experience > previousXp) {
                previousXp = experience;
                lastActive = state.tick;
                await checkpoint();
            }
            if (isChopping(state.player.animId)) lastActive = state.tick;
            if (state.tick - lastActive >= 24) return false;
            if (state.tick >= nextSwing) {
                const swing = await tickChop.swing(tree, prepared).catch(unavailable);
                if (!swing) return stumpAt(current(), tree);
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
        let nearest = treeDistance(tile(start.player), tree, settings.size);
        let tryTickChop = !!tickChop;
        if (tryTickChop && nearest <= 1) {
            tryTickChop = false;
            if (await chopWithTickManipulation(tree)) return;
        }
        const action = await sendChop();
        if (!action.success) return { message: action.message, felled: false };
        let lastActive = current().tick;
        while (xp() <= before) {
            await sdk.waitForTicks(1);
            const state = current();
            if (xp() > before) break;
            const distance = treeDistance(tile(state.player), tree, settings.size);
            if (distance <= 1 && stumpAt(state, tree)) {
                return { message: 'The tree was felled before a log was gained.', felled: true };
            }
            if (tryTickChop && distance <= 1 && isChopping(state.player.animId)) {
                tryTickChop = false;
                if (await chopWithTickManipulation(tree)) return;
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
        let reachable = false;
        let lastRouteError: unknown;
        for (const site of sites) {
            if (done()) return;
            const { grove } = site;
            const seen = new Set<string>();
            const failures = new Map<string, number>();
            let blocked: { reason: 'occupied' | 'no-reachable-tree'; since: number } | undefined;
            let waitingForRespawn = false;
            let needsTravel = true;
            while (!done()) {
                current();
                if (full() && mode === 'drop') await onFull?.(site);
                try {
                    if (full()) {
                        await onFull?.(site);
                        needsTravel = true;
                    }
                    if (needsTravel) {
                        questPhase('woodcutting-grove', { tree, mode, grove: grove.name }, `Chop ${settings.label.toLowerCase()} trees at ${grove.name}`);
                        await leaveGnomeBank(ctx);
                        await travel(ctx, grove.x, grove.z, 2);
                        needsTravel = false;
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
                for (const loc of standing) seen.add(locKey(loc));
                const stumps = nearby.filter(loc => stumpIds.includes(loc.id) && seen.has(locKey(loc)));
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

                if (target) {
                    blocked = undefined;
                    if (waitingForRespawn) {
                        questPhase('woodcutting-grove', { tree, mode, grove: grove.name }, `Chop ${settings.label.toLowerCase()} trees at ${grove.name}`);
                        waitingForRespawn = false;
                    }
                    const miss = await chop(target);
                    if (!miss) {
                        failures.clear();
                        await checkpoint();
                        continue;
                    }
                    if (!miss.felled) failures.set(locKey(target), attempts(target) + 1);
                    auditEvent('setback', 'woodcutting-tree-unavailable', {
                        grove: grove.name, tree: { x: target.x, z: target.z, id: target.id },
                        attempts: attempts(target), felled: miss.felled, message: miss.message,
                    });
                } else if (stumps.length && !occupiedCount) {
                    blocked = undefined;
                    if (!waitingForRespawn) {
                        questPhase('woodcutting-respawn', { grove: grove.name, stumps: stumps.length },
                            `Wait for ${settings.label.toLowerCase()} trees to respawn at ${grove.name}`);
                    }
                    waitingForRespawn = true;
                } else {
                    const reason = standing.length && !unoccupied.length ? 'occupied' : 'no-reachable-tree';
                    if (blocked?.reason !== reason) blocked = { reason, since: state.tick };
                    if (unoccupied.length || state.tick - blocked.since >= blockedGroveTicks) {
                        auditEvent('decision', 'woodcutting-switch-grove', {
                            grove: grove.name, reason: unoccupied.length ? 'repeated-action-failures' : reason,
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
