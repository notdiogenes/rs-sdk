import { taskEnv, taskDirectory } from '../fleet-task';
import { hasQuestPrerequisite, readQuestCompletions } from '../quest-prerequisite';
import { runScript } from '../../sdk/runner';
import { explainTool, type ActivityExplanation } from '../activity-explanations';
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { exitEssenceMine, insideEssenceMine } from '../../sdk/essence-mine';
import type { ScriptContext } from '../../sdk/runner';
import { TaskUpdateAccepted, withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';
import type { BotWorldState, InventoryItem, NearbyLoc } from '../../sdk/types';
import { reportTaskActivity } from '../dashboard-task-activity';
import { reportBankStockTarget } from './bank-stock';
import { ensureMiningPickaxe } from './supply-requirements';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { miningDetour } from '../../sdk/mining-detour';
import { carriesPickaxe, miningComparison, miningUpgrade, eligibleMiningPickaxes, selectMiningPickaxe } from '../../sdk/mining-tools';
import { fishingGuildBank, guildLadder, inMiningGuild, miningBanks, miningDistance,
    miningResources, miningSelection, miningSiteBanks, localMiningSite, miningSiteByName,
    rankMiningSites, type MiningSite, type Tile } from '../mining-routes';

const runePickaxe = 1275;
const capacity = 28;
const siteRetryTicks = 100;
const rockRetryTicks = 4;
const localRockScanRadius = 25;
export type MiningSiteMemory = { read(): string | undefined; write(site: string): void; clear(): void };

/** The managed controller launches each bot in its own writable runtime
 * directory, independently of the pinned task revision. */
export function miningSiteMemory(path: string): MiningSiteMemory {
    return {
        read: () => {
            try { return readFileSync(path, 'utf8').trim(); } catch { return undefined; }
        },
        write: site => {
            writeFileSync(`${path}.tmp`, site, { mode: 0o600 });
            renameSync(`${path}.tmp`, path);
        },
        clear: () => rmSync(path, { force: true }),
    };
}

// Some essence teleports land beyond the client snapshot's 15-tile scan.
const essenceRockScanRadius = 24;
const canEat = (item: InventoryItem) => item.optionsWithIndex.some(option => /^eat$/i.test(option.text));
const tile = (state: BotWorldState) => ({ x: state.player!.worldX, z: state.player!.worldZ });
const skill = (state: BotWorldState) => state.skills.find(entry => entry.name === 'Mining');
const miningLevelUp = (state: BotWorldState) => state.dialog?.isOpen &&
    /advanced a mining level|your mining level is now/i.test(state.dialog.text ?? '');
const fishingLevel = (state: BotWorldState) => state.skills.find(entry => entry.name === 'Fishing')?.level ?? 0;
class MiningSuppliesError extends Error {}

export async function mineResources({ bot, sdk }: ScriptContext, task = taskEnv().RS_ACTIVITY ?? 'mine-iron-bank',
    goal: number | { level: number; returnTo: Tile } | undefined = taskEnv().RS_ACTIVITY_BANK_TARGET ? Number(taskEnv().RS_ACTIVITY_BANK_TARGET) : undefined,
    checkpoint?: TaskCheckpoint, preference = taskEnv().RS_ACTIVITY_MINING_SITE || undefined,
    memory?: MiningSiteMemory, reserveCoins = 0,
    horizon: { explanation?: ActivityExplanation; future?: (state: BotWorldState) => number; detour?: typeof miningDetour } = {}) {
    const training = typeof goal === 'object' ? goal : undefined;
    const bankTarget = typeof goal === 'number' ? goal : undefined;
    if (training) preference = undefined;
    const selection = miningSelection(task);
    if (training && (selection.mode !== 'bank' || !Number.isInteger(training.level) || training.level < 1 || training.level > 99)) {
        throw new Error('Mining training needs a valid level and banking mode.');
    }
    if (bankTarget !== undefined && (selection.mode !== 'bank' || !Number.isSafeInteger(bankTarget) || bankTarget < 1 || bankTarget > 100_000)) {
        throw new Error('A bank stock target must be between 1 and 100,000 and requires banking mode.');
    }
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || sdk.getStateAge() > 10_000) {
            throw new Error('Mining requires a fresh game state and a living player.');
        }
        if (state.player.worldZ >= 3520 && state.player.worldZ < 4000) {
            throw new Error('Mining requires a supported location outside the Wilderness.');
        }
        return state;
    }

    const { resource } = selection;
    const settings = miningResources[resource];
    const level = skill(current())?.baseLevel;
    const trained = () => training && (skill(current())?.baseLevel ?? 0) >= training.level;
    if (trained()) return;
    const material = settings.label.toLowerCase();
    reportTaskActivity(`Preparing to mine ${material}`);
    const rockLabel = resource === 'gems' ? 'gem rock' : `${material} rock`;
    const products: readonly number[] = settings.items;
    const rockIds: readonly number[] = settings.rocks;
    const isProduct = (item: InventoryItem) => products.includes(item.id);
    const quantity = (state: BotWorldState) => state.inventory.filter(isProduct).reduce((sum, item) => sum + item.count, 0);
    if (level === undefined || level < settings.level) throw new Error(`${settings.label} requires Mining level ${settings.level}.`);
    const savedCompletions = readQuestCompletions(taskEnv().RS_FLEET_COMPLETED_QUESTS);
    const prerequisiteJournal = current().questJournal;
    const requiredQuest = resource === 'essence' ? 7335 : resource === 'gems' ? 7376 : undefined;
    if (requiredQuest !== undefined && prerequisiteJournal?.[requiredQuest] === undefined && savedCompletions.has(requiredQuest)) {
        auditEvent('decision', 'mining-quest-prerequisite', { journalId: requiredQuest, source: 'saved-completion' });
    }
    if (resource === 'essence' && !hasQuestPrerequisite(prerequisiteJournal, 7335, savedCompletions) && !insideEssenceMine(tile(current()))) {
        throw new Error('Rune Mysteries must be complete to access the rune essence mine.');
    }
    if (resource === 'gems' && !hasQuestPrerequisite(prerequisiteJournal, 7376, savedCompletions) &&
        miningDistance(tile(current()), miningBanks.shilo) > 45) {
        throw new Error('Shilo Village must be complete to travel to its gem mine.');
    }

    const explicit = preference && preference !== 'Automatic'
        ? miningSiteByName(resource, preference, level) : undefined;
    if (preference && preference !== 'Automatic' && !explicit) throw new Error(`Mining site ${preference} is unavailable for this resource or level.`);
    const initial = current();
    const local = localMiningSite(resource, tile(initial), level, initial.nearbyLocs ?? []);
    const remembered = miningSiteByName(resource, memory?.read(), level);
    let selectedSite = explicit ?? local ?? remembered ??
        rankMiningSites(resource, selection.mode, tile(initial), level, fishingLevel(initial), training?.returnTo)[0];
    const remember = (site: MiningSite, reason: string) => {
        selectedSite = site;
        try { memory?.write(site.mine.name); }
        catch (error) { auditEvent('setback', 'mining-site-save-failed', { site: site.mine.name, message: String(error) }); }
        auditEvent('milestone', 'mining-site-selected', { site: site.mine.name, reason, position: tile(current()) });
    };
    const completeTask = () => {
        try { memory?.clear(); }
        catch (error) { auditEvent('setback', 'mining-site-clear-failed', { message: String(error) }); }
    };
    if (selectedSite) remember(selectedSite, explicit ? 'explicit' : local ? 'local' : remembered ? 'remembered' : 'ranked');

    const availablePickaxes = (state: BotWorldState): number[] => eligibleMiningPickaxes(state).map(pick => pick.id);
    const hasPick = (state: BotWorldState) => availablePickaxes(state).some(id => carriesPickaxe(state, id));
    const pickaxeName = 'a usable pickaxe';

    const phase = (name: string, data: object = {}) => auditEvent('phase', name, {
        resource, mode: selection.mode, ...data, state: auditFrame(current()),
    });
    const observe = (predicate: (state: BotWorldState) => boolean, timeout: number) =>
        sdk.waitForCondition(state => state.inGame && !!state.player && !state.player.isDead && predicate(state), timeout);
    async function act<T extends { success: boolean; message: string }>(
        name: string, message: string, data: object, operation: () => Promise<T>,
    ) {
        const result = await auditOperation(name, message, data, () => sdk.getState(), operation,
            value => ({ outcome: value.success ? 'complete' : 'failed', message: value.message }));
        if (!result.success) throw new Error(`${message}: ${result.message}`);
        return result;
    }

    async function walk(target: Tile & { name: string }, radius: number, label = `Walking to ${target.name}`, destination = false) {
        const state = current();
        const distance = miningDistance(tile(state), target);
        if (distance <= radius && (!destination || state.player?.level === 0)) return;
        reportTaskActivity(label);
        await act('mining-walk', `Reach ${target.name}`, { ...target, distance },
            () => destination ? bot.travelTo({ x: target.x, z: target.z, level: 0 }, { tolerance: radius })
                : bot.walkTo(target.x, target.z, radius));
        if (miningDistance(tile(current()), target) > radius) throw new Error(`Arrival at ${target.name} was not confirmed.`);
    }

    async function leaveEssenceMine() {
        if (!insideEssenceMine(tile(current()))) return;
        phase('mining-essence-exit');
        reportTaskActivity('Leaving the rune essence mine through the portal');
        await act('mining-essence-portal', 'Leave the rune essence mine', {}, () => exitEssenceMine(sdk));
        auditEvent('milestone', 'mining-essence-exited');
    }

    async function guildTransition(enter: boolean) {
        const target = enter ? guildLadder : { ...guildLadder, z: guildLadder.z + 6400 };
        await walk(target, 4);
        const ladder = current().nearbyLocs.filter(loc => loc.id === (enter ? 2113 : 1755) && loc.reachable !== false)
            .sort((a, b) => a.distance - b.distance)[0];
        if (!ladder) throw new Error('No reachable Mining Guild ladder was found.');
        const direction = enter ? /^climb-down$/i : /^climb-up$/i;
        reportTaskActivity(enter ? 'Climbing down into the Mining Guild' : 'Climbing out of the Mining Guild');
        await act('mining-guild-ladder', enter ? 'Enter the Mining Guild' : 'Leave the Mining Guild', { id: ladder.id },
            () => bot.interactLoc(ladder, direction));
        await observe(state => inMiningGuild(tile(state)) === enter, 10_000);
    }

    async function openBank(bank: typeof miningBanks.west) {
        if (current().bank.isOpen) return;
        await leaveEssenceMine();
        if (inMiningGuild(tile(current()))) await guildTransition(false);
        await walk(bank, bank === fishingGuildBank ? 1 : 4, undefined, true);
        reportTaskActivity(`Opening ${bank.name}`);
        await act('mining-open-bank', `Open ${bank.name}`, bank, () => bot.openBank());
        if (!current().bank.isOpen) throw new Error('The game did not confirm bank access.');
    }

    async function openFirstBank(banks: readonly (typeof miningBanks.west)[], quantity?: number) {
        let lastError: unknown;
        for (const bank of banks) {
            try {
                if (quantity !== undefined) phase('mining-bank-trip', { bank: bank.name, quantity });
                await openBank(bank);
                return;
            } catch (error) {
                current();
                lastError = error;
                auditEvent('setback', quantity === undefined ? 'mining-setup-bank-failed' : 'mining-haul-bank-failed', {
                    bank: bank.name, message: error instanceof Error ? error.message : String(error),
                });
            }
        }
        throw lastError;
    }

    async function openSetupBank() {
        if (current().bank.isOpen) return;
        await leaveEssenceMine();
        if (inMiningGuild(tile(current()))) await guildTransition(false);
        const state = current();
        const start = tile(state);
        // Use the mine's haul bank if we are already at that mine; do not
        // reselect after a stock check moves the player to a bank.
        const preferred = selectedSite && (local === selectedSite || remembered === selectedSite ||
            miningDistance(start, selectedSite.mine) <= 25)
            ? miningSiteBanks(selectedSite, fishingLevel(state)) : [];
        const nearby = Object.values(miningBanks).filter(bank => bank !== miningBanks.shilo || miningDistance(start, bank) < 75)
            .sort((a, b) => miningDistance(start, a) - miningDistance(start, b));
        await openFirstBank([...new Set([...preferred, ...nearby])]);
    }

    async function closeBank() {
        if (current().bank.isOpen) await act('mining-close-bank', 'Close the bank', {}, () => bot.closeBank());
    }

    async function bankItems(keep: (item: InventoryItem) => boolean, label: string) {
        const items = current().inventory.filter(item => !keep(item));
        if (items.length) reportTaskActivity(label);
        for (const id of new Set(items.map(item => item.id))) {
            const item = current().inventory.find(entry => entry.id === id);
            if (!item) continue;
            await act('mining-deposit', `Deposit ${item.name}`, { id }, () => bot.depositItem(item, -1));
            if (current().inventory.some(entry => entry.id === id)) throw new Error(`Deposit of ${item.name} was not confirmed.`);
        }
    }

    const bestPickaxe = (state: BotWorldState) => selectMiningPickaxe(state, 'upgrade').pickaxe?.id;

    async function readyPickaxe(id: number | undefined) {
        if (id === undefined) throw new MiningSuppliesError(`Could not find ${pickaxeName} in the backpack, equipment, or bank.`);
        if (!carriesPickaxe(current(), id)) {
            const stored = current().bank.items.find(item => item.id === id);
            if (!stored) throw new MiningSuppliesError(`Could not find ${pickaxeName} in the bank.`);
            reportTaskActivity(`Withdrawing ${stored.name} for mining`);
            await act(id === runePickaxe ? 'mining-withdraw-rune-pickaxe' : 'mining-withdraw-pickaxe',
                `Withdraw ${stored.name}`, { id }, () => bot.withdrawItem(stored, 1, { asNote: false }));
        }
        if (!carriesPickaxe(current(), id)) throw new MiningSuppliesError(`The game did not confirm possession of ${pickaxeName}.`);
        return id;
    }

    let remaining = Infinity;
    function checkStock() {
        if (bankTarget === undefined) return false;
        const { bank } = current();
        if (!bank.isOpen) throw new Error('Open the bank before checking the mining stock target.');
        const banked = bank.items.filter(item => products.includes(item.id)).reduce((sum, item) => sum + item.count, 0);
        remaining = Math.max(0, bankTarget - banked);
        if (remaining) auditEvent('milestone', 'mining-bank-target-progress', { resource, banked, target: bankTarget, remaining, explanation:horizon.explanation });
        else reportBankStockTarget(banked, bankTarget, { resource, items: products, remaining, explanation:horizon.explanation });
        return remaining === 0;
    }

    phase('mining-setup');
    const bag = current();
    const bestEligible = availablePickaxes(bag)[0]!;
    const keep = (item: InventoryItem) => item.id === bestEligible || canEat(item);
    let pickaxe = bestEligible;
    let attemptedUpgrade = false;
    async function considerUpgrade() {
        if (attemptedUpgrade || !bankTarget) return;
        const state = current();
        const future = horizon.future?.(state) ?? 0;
        if (state.inventory.length > 26 || state.player!.level !== 0 ||
            !miningUpgrade(state, remaining, reserveCoins, {future, travel:0})) return;
        attemptedUpgrade = true;
        const life = state.player!.lifeId;
        const origin = {...tile(state), name:'the original bank'};
        const { nurmof } = await import('./mining-pickaxes');
        const trip = await (horizon.detour ?? miningDetour)(state, nurmof.tile);
        if (!trip) {
            auditEvent('decision', 'mining-upgrade-skipped', {remaining, future, reason:'No verified round trip',
                explanation:explainTool({remaining, future, reason:'No verified round trip'})});
            return;
        }
        await checkpoint?.();
        const fresh = current();
        if (fresh.player!.lifeId !== life || !fresh.bank.isOpen || miningDistance(origin,tile(fresh)) > 0) return;
        const offer = miningComparison(fresh, remaining, reserveCoins, {future, travel:trip.travel});
        if (!offer) return;
        auditEvent('decision', offer.saving ? 'mining-upgrade' : 'mining-upgrade-skipped', {...trip, ...offer, explanation:explainTool(offer)});
        if (!offer.saving) return;
        const { id, price } = offer;
        const coins = fresh.bank.items.find(i => i.id === 995)!;
        await bot.withdrawItem(coins, price, { asNote: false });
        if (current().inventory.find(i => i.id === 995)?.count !== price)
            throw new Error('Unconfirmed pickaxe funding.');
        await closeBank();
        try {
            const receipt = await buyShopSupply({ bot, sdk }, { ...nurmof, itemId: id },
                () => Number(!carriesPickaxe(current(), id)), { maxUnitPrice: price, explanation:explainTool(offer) });
            if (receipt.acquired !== 1 || receipt.coinsSpent !== receipt.price || !carriesPickaxe(current(), id))
                throw new Error('Unconfirmed pickaxe upgrade.');
        } catch (error) {
            if (!(error instanceof ShopSupplyError) || error.reason === 'no-effect') throw error;
            auditEvent('setback', 'mining-upgrade-skipped', { id, reason: error.reason });
        }
        if (current().player!.lifeId !== life) throw new Error('Lost player during pickaxe upgrade.');
        // Return along the priced leg. Underground coordinates cannot identify
        // the closest surface bank by straight-line distance.
        await openBank(origin);
        const best = bestPickaxe(current());
        await bankItems(item => item.id === best || canEat(item), 'Banking spare tools and change');
        pickaxe = await readyPickaxe(best);
    }

    async function restockPickaxe() {
        await openSetupBank();
        const preferred = bestPickaxe(current());
        await bankItems(item => item.id === preferred || canEat(item), 'Banking carried items before mining');
        if (checkStock() || trained()) {
            await closeBank();
            completeTask();
            return true;
        }
        if (preferred !== undefined) {
            pickaxe = await readyPickaxe(preferred);
            await considerUpgrade();
        }
        await closeBank();
        if (preferred === undefined) {
            pickaxe = await ensureMiningPickaxe({ bot, sdk }, { withdraw: false, continuous: true, checkpoint });
        }
        if (!hasPick(current())) throw new MiningSuppliesError(`The game did not confirm possession of ${pickaxeName}.`);
        return false;
    }

    if (bankTarget !== undefined || bag.bank.isOpen || !carriesPickaxe(bag, bestEligible) || bag.inventory.some(item => !keep(item))) {
        if (await restockPickaxe()) return;
    }
    auditEvent('milestone', 'mining-pickaxe-ready', { id: pickaxe, level });
    await checkpoint?.();

    const isRock = (loc: NearbyLoc) => loc.reachable !== false && rockIds.includes(loc.id) &&
        loc.optionsWithIndex.some(option => /^mine$/i.test(option.text));
    async function mineRock(rock: NearbyLoc, siteName: string) {
        if (resource !== 'essence') {
            const position = tile(current());
            const sides = [{ x: rock.x + 1, z: rock.z }, { x: rock.x, z: rock.z - 1 },
                { x: rock.x - 1, z: rock.z }, { x: rock.x, z: rock.z + 1 }]
                .sort((a, b) => miningDistance(a, position) - miningDistance(b, position));
            let side: Tile | undefined;
            for (const point of sides) {
                if (miningDistance(point, position) === 0 || await sdk.canRouteToTile(0, position.x, position.z, point.x, point.z, 50)) {
                    side = point;
                    break;
                }
            }
            if (!side) return { outcome: 'unconfirmed', message: 'No reachable tile beside this rock.' };
            await walk({ ...side, name: 'the tile beside the rock' }, 0, `Moving to a new ${rockLabel}`);
        }
        const atTile = (await sdk.scanNearbyLocs(resource === 'essence' ? essenceRockScanRadius : 5))
            .filter(loc => loc.x === rock.x && loc.z === rock.z);
        const live = atTile.find(isRock);
        const option = live?.optionsWithIndex.find(entry => /^mine$/i.test(entry.text));
        if (!live || !option) {
            const reason = atTile.some(loc => rockIds.includes(loc.id)) ? 'The rock is no longer reachable with a Mine option.'
                : 'The rock tile has no active ore on rescan.';
            return { outcome: 'unconfirmed', message: reason };
        }
        if (resource === 'essence' && miningLevelUp(current())) await bot.dismissBlockingUI();
        const before = current();
        const xp = skill(before)?.experience ?? 0;
        const count = quantity(before);
        const dispatch = await sdk.sendInteractLoc(live.x, live.z, live.id, option.opIndex);
        if (!dispatch.success) return { outcome: 'unconfirmed', message: dispatch.message };
        reportTaskActivity(`Mining ${material} at ${siteName}`);
        const timeout = resource === 'adamantite' || resource === 'mithril' ? 45_000 : 24_000;
        const feedback = (state: BotWorldState, pattern: RegExp) => state.gameMessages?.find(message =>
            message.tick > before.tick && message.type === 0 && pattern.test(message.text))?.text;
        const refusal = (state: BotWorldState) =>
            feedback(state, /no (ore|minerals)|need a (pickaxe|mining level)|inventory is too full|can't reach|cannot reach/i);
        const gained = (state: BotWorldState, priorCount: number, priorXp: number) =>
            quantity(state) > priorCount && (skill(state)?.experience ?? 0) > priorXp;
        const earned = (state: BotWorldState) => gained(state, count, xp);
        const finished = (state: BotWorldState) => earned(state) || !!refusal(state);
        const swung = (state: BotWorldState) => !!feedback(state, /you swing your pick at the rock/i);
        const startTimeout = 6_000;
        const started = await observe(state => finished(state) || swung(state), startTimeout).catch(() => current());
        if (!finished(started) && !swung(started)) {
            return { outcome: 'unconfirmed', message: 'No mining swing was observed after dispatch.' };
        }
        let after = finished(started) ? started : await observe(finished, timeout - startTimeout).catch(() => current());
        if (!earned(after)) {
            return { outcome: 'unconfirmed', message: refusal(after) || 'The swing started but did not yield ore and XP.' };
        }
        if (resource !== 'essence' && miningLevelUp(after)) await bot.dismissBlockingUI();
        // The essence rock queues more swings server-side after the first yield.
        while (resource === 'essence') {
            if (miningLevelUp(after)) {
                reportTaskActivity('Clearing the Mining level-up dialogue');
                await bot.dismissBlockingUI();
                auditEvent('milestone', 'mining-essence-level-up', { level: skill(after)?.baseLevel });
                break;
            }
            if (after.inventory.length >= capacity || quantity(after) >= remaining) break;
            if (selection.mode === 'bank') await checkpoint?.();
            const priorCount = quantity(after);
            const priorXp = skill(after)!.experience;
            const next = await observe(state => gained(state, priorCount, priorXp) || miningLevelUp(state) || !!refusal(state), startTimeout)
                .catch(() => current());
            if (gained(next, priorCount, priorXp) || miningLevelUp(next)) {
                after = next;
                continue;
            }
            auditEvent('result', 'mining-essence-interrupted', {
                rock: live.id, quantity: priorCount - count, message: refusal(next) || 'No further essence and Mining XP observed.',
            });
            break;
        }
        auditEvent('milestone', 'mining-product-confirmed', {
            resource, rock: live.id, x: live.x, z: live.z, quantity: quantity(after) - count,
            xp: skill(after)!.experience - xp,
        });
        return { outcome: 'complete' };
    }

    async function unload(site: MiningSite) {
        const state = current();
        const count = quantity(state);
        const keepMiningKit = (item: InventoryItem) => item.id === pickaxe || canEat(item);
        if (!count && (selection.mode !== 'bank' || !state.inventory.some(item => !keepMiningKit(item)))) {
            throw new MiningSuppliesError('The backpack is full with supplies and has no space for ore.');
        }
        const began = Date.now();
        let complete = false;
        if (selection.mode === 'bank') {
            await openFirstBank(miningSiteBanks(site, fishingLevel(current())), count);
            await bankItems(keepMiningKit, `Banking ${material} and other items`);
            complete = checkStock();
            if (!complete) {
                const preferred = bestPickaxe(current());
                if (preferred !== undefined && preferred !== pickaxe) {
                    pickaxe = await readyPickaxe(preferred);
                    await bankItems(item => item.id === pickaxe || !availablePickaxes(current()).includes(item.id),
                        'Banking the previous pickaxe');
                }
                await considerUpgrade();
            }
            await closeBank();
        } else {
            phase('mining-drop-haul', { quantity: count });
            reportTaskActivity(`Dropping ${material}`);
            for (const id of products) {
                const item = current().inventory.find(entry => entry.id === id);
                if (item) await act('mining-drop-product', `Drop ${item.name}`, { id }, () => bot.dropItem(item, 'all'));
            }
        }
        if (quantity(current()) !== 0) throw new Error('The game did not confirm unloading the full haul.');
        auditEvent('milestone', 'mining-haul-confirmed', { resource, mode: selection.mode, quantity: count, elapsedMs: Date.now() - began });
        return complete;
    }

    async function travel(site: MiningSite, preferLocal = false) {
        if (site.teleport && insideEssenceMine(tile(current()))) return;
        await leaveEssenceMine();
        phase('mining-travel', { site: site.mine.name });
        const underground = inMiningGuild(tile(current()));
        if (site.guild && !underground) {
            await walk(guildLadder, 4, undefined, true);
            await guildTransition(true);
        } else if (!site.guild && underground) await guildTransition(false);
        if (!(preferLocal && !site.teleport && miningDistance(tile(current()), site.mine) <= 25 &&
            current().nearbyLocs.some(loc => isRock(loc) && miningDistance(loc, site.mine) <= 25))) {
            await walk(site.mine, site.teleport ? 4 : 8, undefined, !site.guild);
        }
        if (site.teleport) {
            reportTaskActivity(`Teleporting to the rune essence mine with ${site.teleport}`);
            const npc = sdk.findNearbyNpc(site.teleport);
            const option = npc?.optionsWithIndex.find(option => /^teleport$/i.test(option.text));
            if (!npc || !option) throw new Error(`Could not find the Teleport option for ${site.teleport}.`);
            await act('mining-essence-teleport', `Teleport with ${site.teleport}`, { npc: site.teleport }, async () => {
                const dispatched = await sdk.sendInteractNpc(npc.index, option.opIndex);
                if (!dispatched.success) return dispatched;
                await observe(state => insideEssenceMine(tile(state)), 12_000);
                return { success: true, message: 'Arrival in the rune essence mine confirmed.' };
            });
        }
        auditEvent('milestone', 'mining-site-reached', { site: site.mine.name });
    }

    const retryAfter = new Map<string, number>();
    const productiveRocks = new Set<string>();
    const rockKey = (loc: NearbyLoc) => `${loc.x}:${loc.z}`;
    for (;;) {
        const visited = new Set<MiningSite>();
        const sweepStart = selectedSite;
        let produced = false;
        for (;;) {
            const state = current();
            const candidates = explicit ? [explicit] : [
                ...(selectedSite ? [selectedSite] : []),
                ...rankMiningSites(resource, selection.mode, tile(state), level, fishingLevel(state), training?.returnTo),
            ];
            const site = candidates.find(candidate => !visited.has(candidate));
            if (!site) break;
            visited.add(site);
            const siteName = site.teleport ? 'the rune essence mine' : site.guild ? 'the Mining Guild' : site.mine.name;
            let reachedSite = false;
            try {
                remember(site, site === selectedSite ? 'retained' : 'route-fallback');
                await travel(site, true);
                reachedSite = true;
                phase('mining-extract', { site: site.mine.name });
                const failedRocks = new Set<string>();
                let attemptsWithoutOre = 0;
                let waiting = false;
                while (true) {
                    const state = current();
                    if (!hasPick(state)) {
                        auditEvent('setback', 'mining-pickaxe-lost', { id: pickaxe, site: site.mine.name });
                        if (await restockPickaxe()) return;
                        auditEvent('milestone', 'mining-pickaxe-replaced', { id: pickaxe, site: site.mine.name });
                        await checkpoint?.();
                        await travel(site);
                        continue;
                    }
                    if (state.player!.hp <= Math.max(8, Math.floor(state.player!.maxHp / 3))) {
                        const food = state.inventory.find(canEat);
                        if (!food) throw new MiningSuppliesError('Low HP and no food in the backpack.');
                        reportTaskActivity('Eating to recover before mining');
                        await act('mining-eat', 'Recover HP', {}, () => bot.eatFood(food));
                    }
                    if (trained()) {
                        if (quantity(state)) await unload(site);
                        completeTask();
                        return;
                    }
                    if (state.inventory.length >= capacity || quantity(state) >= remaining) {
                        if (await unload(site)) { completeTask(); return; }
                        await checkpoint?.();
                        await travel(site);
                        phase('mining-extract', { site: site.mine.name });
                    }
                    const here = current();
                    const now = here.tick;
                    const eligible = (loc: NearbyLoc) => isRock(loc) &&
                        (retryAfter.get(rockKey(loc)) ?? 0) <= now &&
                        (site.teleport || miningDistance(loc, site.mine) <= 25);
                    let candidates = here.nearbyLocs.filter(eligible);
                    if (candidates.length === 0) {
                        candidates = (await sdk.scanNearbyLocs(resource === 'essence' ? essenceRockScanRadius : localRockScanRadius)).filter(eligible);
                    }
                    candidates.sort((a, b) => a.distance - b.distance);
                    const proven = candidates.find(loc => productiveRocks.has(rockKey(loc)) && !failedRocks.has(rockKey(loc)));
                    const rock = proven ?? candidates[0];
                    if (!rock) {
                        if (!waiting) {
                            waiting = true;
                            reportTaskActivity(`Waiting for a ${rockLabel} at ${siteName}`);
                            auditEvent('milestone', 'mining-patch-wait', { site: site.mine.name, position: tile(here),
                                nearbyPlayers: here.nearbyPlayers.filter(player => miningDistance(player, site.mine) <= 16).length,
                                attemptsWithoutOre });
                        }
                        // Depletion, competition, and stale rock snapshots
                        // are not travel failures. Keep checking the patch.
                        await checkpoint?.();
                        await sdk.waitForTicks(3);
                        continue;
                    }
                    waiting = false;
                    const result = await auditOperation('mining-swing', `Mine ${settings.label}`, { rock: rock.id, x: rock.x, z: rock.z },
                        () => sdk.getState(), async () => {
                            try { return await mineRock(rock, siteName); }
                            catch (error) {
                                // A bad approach tile is a rock-level setback,
                                // not a reason to abandon a whole mining area.
                                if (error instanceof TaskUpdateAccepted || error instanceof MiningSuppliesError) throw error;
                                current(); // propagates cancellation/death
                                return { outcome: 'unconfirmed', message: error instanceof Error ? error.message : String(error) };
                            }
                        }, value => value);
                    if (result.outcome === 'complete') {
                        produced = true;
                        attemptsWithoutOre = 0;
                        failedRocks.clear();
                        productiveRocks.add(rockKey(rock));
                        if (resource !== 'essence') retryAfter.set(rockKey(rock), current().tick + rockRetryTicks);
                        // A banking run can recover this confirmed ore from its backpack on launch.
                        if (selection.mode === 'bank') await checkpoint?.();
                    } else {
                        attemptsWithoutOre++;
                        failedRocks.add(rockKey(rock));
                        retryAfter.set(rockKey(rock), current().tick + rockRetryTicks);
                        auditEvent('setback', 'mining-swing-unconfirmed', { site: site.mine.name, x: rock.x, z: rock.z,
                            failedRocks: failedRocks.size, attemptsWithoutOre, message: result.message });
                        await sdk.waitForTicks(2);
                    }
                }
            } catch (error) {
                if (error instanceof TaskUpdateAccepted || error instanceof MiningSuppliesError) throw error;
                if (!hasPick(current()) || current().player!.hp <= 8) throw error;
                auditEvent('setback', 'mining-route-failed', { site: site.mine.name, message: error instanceof Error ? error.message : String(error) });
                await closeBank();
                if (reachedSite) {
                    // Bank travel or a local recovery failure is not evidence
                    // that the productive patch should be discarded.
                    visited.delete(site);
                    await checkpoint?.();
                    await sdk.waitForTicks(10);
                    continue;
                }
            }
            if (!explicit) auditEvent('milestone', 'mining-switch-route', { from: site.mine.name, resource, mode: selection.mode });
        }
        if (!produced) {
            selectedSite = sweepStart;
            if (selectedSite) remember(selectedSite, 'retry-preferred-route');
            phase('mining-retry-sites', { sitesChecked: visited.size, retryTicks: siteRetryTicks });
            reportTaskActivity(`Waiting to recheck ${material} sites`);
            if (selection.mode === 'bank' || quantity(current()) === 0) await checkpoint?.();
        }
        await sdk.waitForTicks(produced ? 10 : siteRetryTicks);
    }
}

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to start mining');
    const task = taskEnv().RS_ACTIVITY ?? 'mine-iron-bank';
    miningSelection(task); // validate before building a path
    const memory = taskEnv().RS_PLANNED === '1' ? miningSiteMemory(join(taskDirectory(), `.${task}-site`)) : undefined;
    return runScript(withTaskUpdateCheckpoints((context, checkpoint) => mineResources(context, task, undefined, checkpoint, undefined, memory)), { connection, printState: !connection });
}

if (import.meta.main) await runFleetTask();
