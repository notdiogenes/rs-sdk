import { ensureCombatRunes } from '../combat-runes';
import { collectSpawn } from '../quest-gear';
import { desertClothes, desertPass, ensureDesertSupply, ensureWaterskins, openDesertChest, waterskinWithdrawals } from '../desert-supply';
import { TaskUpdateAccepted } from '../update-checkpoint';
export { desertClothes } from '../desert-supply';
import { carriedMiningPickaxe, createSupplyResolver } from '../supply-requirements';
import { resolveItemSupply, type ItemSupplySource } from '../supply-sources';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { bestQuestMeleeWeapon, canMeleeQuest, questFood, questSkill, questSpellLoadouts } from './quest-combat';
import { prepareQuestStep, questLog, questPhase, type QuestBankVisit, type QuestContext } from './shared';

type Item = { id: number; name: string };
const item = (id: number, name: string): Item => ({ id, name });
const hammer = item(2347, 'Hammer');
const bronze = item(2349, 'Bronze bar');
const feather = item(314, 'Feather');
const skin = item(1823, 'Waterskin(4)');
const pickaxe = item(1265, 'Bronze pickaxe');
export const slaveClothes = [item(1844, 'Slave shirt'), item(1845, 'Slave robe'), item(1846, 'Slave boots')];
export const captainFight = { name: 'Mercenary Captain', hitpoints: 80, incomingHit: 8, meleeLevel: 30, minimumFood: 5 };
const weapons = /^(?:bronze|iron|steel|black|mithril|adamant|rune|dragon) (?:dagger|sword|longsword|scimitar|mace|battleaxe)(?:\(p\+*\))?$/i;
const bankItems = /^(?:coins|shantay pass|shantay disclaimer|(?:desert|slave) (?:boots|shirt|robe)|waterskin\(\d\)|(?:bronze|iron|steel|mithril|adamant|rune) pickaxe|metal key|.*cell.*key|.*iron key|.*bedabin.*key|technical plans|prototype.*|.*pineapple|.*barrel.*|hammer|feather|bronze bar|copper ore|tin ore|.* rune|raw chicken)$/i;
export function touristSupplies(ctx: QuestContext, leaveDesert: () => Promise<void>) {
    const { sdk } = ctx;
    const inventory = (id: number) => sdk.getInventory().find(entry => entry.id === id);
    const count = (id: number) => sdk.getInventory().reduce((total, entry) => total + (entry.id === id ? entry.count : 0), 0);
    const worn = (id: number) => sdk.getEquipment().some(entry => entry.id === id);
    const holding = (id: number) => count(id) > 0 || worn(id);
    const phase = (key: string, label: string) => questPhase('tourist-trap-' + key, label);
    const space = () => 28 - sdk.getInventory().length;
    function supplySource(id: string, acquire: ItemSupplySource['acquire'], unavailable?: ItemSupplySource['unavailable']): ItemSupplySource {
        return {
            id, acquire, unavailable,
            recover(error) {
                if (!(error instanceof Error)) return false;
                questLog('tourist-supply-setback', { source: id, error: error.message });
                return true;
            },
        };
    }

    async function attempt(name: string, ready: () => boolean, action: () => Promise<unknown>) {
        if (ready()) return true;
        const life = sdk.getState()?.player?.lifeId;
        try {
            await action();
        } catch (error) {
            throwIfExecutionAborted();
            const player = sdk.getState()?.player;
            if (error instanceof TaskUpdateAccepted || player?.isDead || player?.lifeId !== life) throw error;
            questLog('tourist-supply-setback', { source: name, error: String(error) });
        }
        const obtained = ready();
        questLog('tourist-supply-result', { source: name, obtained });
        return obtained;
    }

    async function bank(supplies: readonly (Item & { count: number })[], slots = 0, any = false, visit?: QuestBankVisit) {
        await prepareQuestStep(ctx, {
            ...visit, bank: 'nearest', withdraw: supplies, slots, withdrawAny: any, keep: /.*/,
            bankIfNeeded: entry => !(entry.id >= 1823 && entry.id <= 1855)
                && !bankItems.test(entry.name) && !questFood.test(entry.name) && !weapons.test(entry.name),
            async beforeBank() {
                await leaveDesert();
                phase('bank', 'Checking the bank for quest supplies');
                await openDesertChest(ctx);
            },
            observeBank(items) {
                resolver.observeBank(items);
                visit?.observeBank?.(items);
            },
        });
    }

    async function fund(target: number) {
        await leaveDesert();
        await resolver.ensureCoins(target, { keep: /.*/ }, [[3223, 3218], [3229, 3239]],
            { protectFood: true, reserveBread: true });
    }

    const resolver = createSupplyResolver(ctx, {
        withdraw: (items, slots, any, visit) => bank(items, slots, any, visit),
        beforeTravel: leaveDesert, funding: { fund },
    });

    async function getPickaxe(jail = false) {
        if (!jail) {
            await resolver.ensureMiningPickaxe();
            return;
        }
        const usable = () => {
            const state = sdk.getState();
            return state && carriedMiningPickaxe(state);
        };
        if (usable()) return;
        await collectSpawn(ctx, pickaxe, [[3288, 9442], [3288, 9431]]);
        if (!usable()) throw new Error('No usable pickaxe after checking the jail spawns.');
    }

    async function feathers(target: number, checked = false) {
        if (count(feather.id) >= target) return;
        if (!checked) await bank([{ ...feather, count: target }]);
        await ensureDesertSupply(ctx, feather, target, { fund }, [
            { id: 'chicken-feathers', acquire: () => resolver.ensureFeathers(target) },
        ]);
    }

    async function combat() {
        const melee = canMeleeQuest(ctx, captainFight);
        const player = sdk.getState()?.player;
        if (!player || player.maxHp <= captainFight.incomingHit * 2 + 2) throw new Error('Tourist Trap needs more than 18 maximum Hitpoints.');
        if (!melee && !questSpellLoadouts(ctx, captainFight.hitpoints).length) {
            throw new Error('Tourist Trap needs Attack and Strength 30 or Magic 13 for the Mercenary Captain.');
        }
        const defence = questSkill(ctx, 'Defence');
        const meals = captainFight.minimumFood + (defence < 35 ? 4 : defence < 60 ? 2 : 0);
        await leaveDesert();
        await resolver.ensureFood(meals, { keep: /.*/, beforeBank: leaveDesert });
        const armed = () => !!bestQuestMeleeWeapon(ctx, sdk.getEquipment().filter(entry => entry.slot === 3));
        if (melee && await attempt('obtain and equip melee weapon', armed,
            () => resolver.ensureMeleeKit({ weaponOnly: true, keep: /.*/, funding: { fund } }))) return false;
        await ensureCombatRunes(ctx, captainFight.hitpoints, leaveDesert);
        return true;
    }

    async function kit(outfit: boolean, materials: boolean) {
        // Withdraw spare bars on a resupply trip when stock and space allow.
        const requested = [
            ...(outfit ? desertClothes.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 })) : []),
            ...(materials ? [{ ...hammer, count: 1 }, { ...bronze, count: 3 }, { ...feather, count: 10 }] : []),
            { ...skin, count: 2 }, { ...pickaxe, count: 1 },
        ];
        const ready = () => space() >= 4 && (!outfit || desertClothes.every(entry => holding(entry.id)))
            && (!materials || count(hammer.id) > 0 && count(bronze.id) > 0 && count(feather.id) >= 10)
            && count(skin.id) >= 2;
        if (!ready()) await bank(requested, outfit ? 12 : 8, false, {
            selectWithdrawals: stock => [
                ...requested.filter(entry => entry.id !== skin.id),
                ...waterskinWithdrawals(sdk.getInventory(), stock, 2),
            ],
        });
        if (outfit) {
            for (const supply of desertClothes) {
                if (!worn(supply.id)) await ensureDesertSupply(ctx, supply, 1, { fund });
            }
        }
        if (materials) {
            await ensureDesertSupply(ctx, hammer, 1, { fund });
            await resolver.ensureBronzeBar();
            await feathers(10, true);
        }
        await ensureWaterskins(ctx, 2, { fund, reserveCoins: 5 });
        questLog('tourist-desert-kit-ready', { supplies: requested.map(entry =>
            ({ id: entry.id, count: count(entry.id), worn: worn(entry.id) })) });
    }

    async function restore(...items: Item[]) {
        await resolveItemSupply(ctx, {
            name: 'Tourist Trap banked quest items', target: items.length,
            count: () => items.filter(entry => holding(entry.id)).length,
            sources: [supplySource('bank', () => bank(items.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 }))))],
        });
    }

    async function pass() {
        if (holding(desertPass.id)) return;
        await bank([{ ...desertPass, count: 1 }]);
        await ensureDesertSupply(ctx, desertPass, 1, { fund });
    }

    return { attempt, combat, count, feathers, getPickaxe, holding, inventory, kit, pass, restore, worn };
}
