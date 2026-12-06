import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { NearbyLoc, NearbyPlayer } from '../../sdk/types';
import { gnomeWoodcuttingBank, groveDistance, groveRadius, rankWoodcuttingGroves, woodcuttingTrees, type WoodcuttingSelection,
    type WoodcuttingTree, type WoodcuttingMode } from '../woodcutting-routes';
import { changeFloor, makeQuestBankSpace, questPhase, travel, type QuestContext } from './quests/shared';

const defaultTrees = ['normal', 'oak', 'willow'] as const;
const cuttingAnimations = new Set([867, 869, 871, 873, 875, 877, 879]);
const isChopping = (animation?: number) => animation !== undefined && cuttingAnimations.has(animation);
const tile = (player: { worldX: number; worldZ: number }) => ({ x: player.worldX, z: player.worldZ });
const locKey = (loc: NearbyLoc) => `${loc.x}:${loc.z}`;
export type WoodcuttingGrove = ReturnType<typeof rankWoodcuttingGroves>[number];

function occupiedTrees(trees: NearbyLoc[], players: NearbyPlayer[]) {
    const occupied = new Set<NearbyLoc>();
    for (const player of players) {
        if (!isChopping(player.animId)) continue;
        const nearest = trees.reduce<NearbyLoc | undefined>((best, tree) =>
            groveDistance(player, tree) <= 2 && (!best || groveDistance(player, tree) < groveDistance(player, best)) ? tree : best,
        undefined);
        if (nearest) occupied.add(nearest);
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
                    const deposit = await bot.depositItem(item);
                    if (!deposit.success) throw new Error(deposit.message);
                }
                if (full()) await makeQuestBankSpace(ctx, 1, /^(?:coins|.* axe)$/i);
            } finally {
                if (sdk.isBankOpen()) await bot.closeBank();
            }
            return;
        }

        questPhase('woodcutting-drop', { grove: site.grove.name }, 'Drop the cut logs');
        for (const id of logs) {
            const item = sdk.getInventory().find(item => item.id === id);
            if (!item) continue;
            const dropped = await bot.dropItem(item);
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
        await workAtWoodcuttingGroves(ctx, tree, mode, () => level() >= goal, checkpoint, unload);
    }
}

export async function workAtWoodcuttingGroves(ctx: QuestContext, tree: WoodcuttingTree, mode: WoodcuttingMode,
    until: () => boolean, checkpoint: () => Promise<void>, onFull?: (site: WoodcuttingGrove) => Promise<void>) {
    const { sdk, bot } = ctx;
    const settings = woodcuttingTrees[tree];
    const xp = () => sdk.getSkill('Woodcutting')?.experience ?? 0;
    const full = () => sdk.getInventory().length >= 28;
    const life = sdk.getState()?.player?.lifeId;
    const done = () => until() || (!onFull && full());

    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player || state.player.isDead || state.player.lifeId !== life) {
            throw new Error('Lost the active player while training Woodcutting.');
        }
        return { ...state, player: state.player };
    }

    async function chop(tree: NearbyLoc) {
        await bot.dismissBlockingUI();
        const start = current();
        const before = xp();
        const action = await sdk.sendInteractLoc(tree.x, tree.z, tree.id, 1);
        if (!action.success) return action.message;
        let lastActive = start.tick;
        let nearest = groveDistance(tile(start.player), tree);
        while (xp() <= before) {
            await sdk.waitForTicks(1);
            const state = current();
            if (xp() > before) break;
            const distance = groveDistance(tile(state.player), tree);
            if (distance <= 2 && !state.nearbyLocs.some(loc => loc.id === tree.id && loc.x === tree.x && loc.z === tree.z)) {
                return 'The tree was felled before a log was gained.';
            }
            // Magic trees can take many swings. Keep the action running while
            // the player is approaching the target or visibly chopping.
            if (distance < nearest || distance <= 2 && isChopping(state.player.animId)) lastActive = state.tick;
            nearest = Math.min(nearest, distance);
            if (state.tick - lastActive >= 24) return 'No Woodcutting swing or XP was observed.';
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
            const failed = new Set<string>();
            let misses = 0;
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
                const ids: readonly number[] = settings.locs;
                const standing = (await sdk.scanNearbyLocs(2 * groveRadius + 2)).filter(loc =>
                    ids.includes(loc.id) && loc.reachable !== false && groveDistance(loc, grove) <= groveRadius);
                const occupied = occupiedTrees(standing, sdk.getNearbyPlayers());
                const target = standing.filter(loc => !occupied.has(loc) && !failed.has(locKey(loc)))
                    .sort((a, b) => a.distance - b.distance)[0];
                const miss = target ? await chop(target) : standing.length > 0 && occupied.size === standing.length
                    ? 'All reachable trees are occupied.' : 'No untried standing tree is reachable.';
                if (miss === undefined) {
                    failed.clear();
                    misses = 0;
                    await checkpoint();
                    continue;
                }
                if (target) failed.add(locKey(target));
                auditEvent('setback', 'woodcutting-tree-unavailable', {
                    grove: grove.name, standing: standing.length, occupied: occupied.size, message: miss,
                });
                if (++misses >= 3) break;
                await checkpoint();
                await sdk.waitForTicks(3);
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
