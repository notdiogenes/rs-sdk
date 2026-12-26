import { miningResources, type MiningResource } from '../sdk/mining-resources';
import { canEnterFishingGuild, bankLocations as miningBanks, fishingGuildBank, place, type NamedTile, type Tile } from './bank-locations';

export { fishingGuildBank, miningBanks, type Tile };

export { miningResources, type MiningResource };
export type MiningMode = 'power' | 'bank';
export type MiningTask = `mine-${MiningResource}-${MiningMode}`;
// Only use ordinary bank routes for inserted training. Access-gated rocks,
// explicit sites and power mining remain choices for the requested activity.
export const miningTrainers: readonly MiningTask[] = ['mine-copper-bank', 'mine-iron-bank'];

export type MiningSite = {
    mine: NamedTile;
    bank: NamedTile;
    rocks: Partial<Record<MiningResource, number>>;
    teleport?: string;
    guild?: true;
};

export const coalTrucks: MiningSite = {
    mine: place('Coal Trucks', 2581, 3474), bank: miningBanks.seers, rocks: { coal: 18 },
};

export function miningSiteBanks(site: MiningSite, fishingLevel: number): [NamedTile, ...NamedTile[]] {
    return site === coalTrucks && canEnterFishingGuild(fishingLevel) ? [fishingGuildBank, site.bank] : [site.bank];
}

// Rock counts and anchors come from the checked-in 289 map regions. Each
// route stays south of the Wilderness and uses a surface bank.
const sites: MiningSite[] = [
    { mine: place('Varrock southeast mine', 3286, 3366), bank: miningBanks.east, rocks: { copper: 9, tin: 6, iron: 4 } },
    { mine: place('Varrock southwest mine', 3178, 3371), bank: miningBanks.west, rocks: { clay: 3, tin: 8, iron: 3, silver: 3 } },
    { mine: place('Al Kharid mine', 3300, 3301), bank: miningBanks.kharid,
        rocks: { copper: 3, tin: 1, iron: 9, silver: 5, coal: 3, gold: 2, mithril: 2, adamantite: 2 } },
    { mine: place('Rimmington mine', 2978, 3239), bank: miningBanks.draynor, rocks: { clay: 2, copper: 5, tin: 2, iron: 6, gold: 2 } },
    { mine: place('Barbarian Village mine', 3088, 3429), bank: miningBanks.west, rocks: { coal: 4, tin: 5 } },
    { mine: place('Lumbridge southwest swamp mine', 3239, 3163), bank: miningBanks.draynor, rocks: { coal: 7, mithril: 5, adamantite: 2 } },
    coalTrucks,
    { mine: place('Monastery mine', 2600, 3229), bank: miningBanks.ardougne, rocks: { coal: 4, iron: 13 } },
    { mine: place('Fight Arena mine', 2634, 3146), bank: miningBanks.yanille,
        rocks: { copper: 4, tin: 9, clay: 4, iron: 9, mithril: 4 } },
    { mine: place('Falador west surface mine', 2907, 3359), bank: miningBanks.falador, rocks: { iron: 3, tin: 6, copper: 2, coal: 2 } },
    { mine: place('Mining Guild', 3041, 9736), bank: miningBanks.falador, rocks: { coal: 45, mithril: 7 }, guild: true },
    { mine: place('Brimhaven southeast mine', 2745, 3150), bank: miningBanks.shilo, rocks: { gold: 6 } },
    { mine: place('Brimhaven north mine', 2733, 3223), bank: miningBanks.shilo, rocks: { gold: 10 } },
    { mine: place('Varrock limestone quarry', 3373, 3499), bank: miningBanks.east, rocks: { limestone: 8 } },
    { mine: place('Shilo Village gem mine', 2823, 2999), bank: miningBanks.shilo, rocks: { gems: 7 } },
    { mine: place('Aubury’s rune shop', 3253, 3401), bank: miningBanks.east, rocks: { essence: 1 }, teleport: 'Aubury' },
    { mine: place('Wizard Cromperty’s house', 2684, 3322), bank: miningBanks.ardougne, rocks: { essence: 1 }, teleport: 'Wizard Cromperty' },
];

export const miningLocations = sites.map(({ mine }) => mine);

export const miningDistance = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

export const guildLadder = place('Mining Guild ladders', 3019, 3339);
export function inMiningGuild(p: Tile) {
    return p.x >= 3010 && p.x <= 3060 && p.z >= 9722 && p.z <= 9755;
}

export function miningSiteChoices(resource: MiningResource): string[] {
    return sites.filter(site => site.rocks[resource]).map(site => site.mine.name);
}

export function miningSiteByName(resource: MiningResource, name: string | undefined, level: number) {
    return sites.find(site => site.mine.name === name && site.rocks[resource] && (!site.guild || level >= 60));
}

/** Use observed matching rocks before the travel-cost heuristic; being at a
 * known mine also counts when its rocks are temporarily depleted. */
export function localMiningSite(resource: MiningResource, from: Tile, level: number,
    rocks: readonly (Tile & { id: number; reachable?: boolean; optionsWithIndex?: readonly { text: string }[] })[]) {
    const ids: readonly number[] = miningResources[resource].rocks;
    const local = sites.filter(site => !site.teleport && site.rocks[resource] && (!site.guild || level >= 60) &&
        miningDistance(from, site.mine) <= 25);
    const observed = local.filter(site => rocks.some(rock => rock.reachable !== false && ids.includes(rock.id) &&
        rock.optionsWithIndex?.some(option => /^mine$/i.test(option.text)) && miningDistance(rock, site.mine) <= 25));
    return (observed.length ? observed : local).sort((a, b) => miningDistance(from, a.mine) - miningDistance(from, b.mine))[0];
}

export function rankMiningSites(resource: MiningResource, mode: MiningMode, from: Tile, level: number, fishingLevel = 0, returnTo?: Tile) {
    const respawn = miningResources[resource].respawn;
    const score = (site: MiningSite) => {
        const stock = site.rocks[resource]!;
        const start = site.guild ? guildLadder : site.mine;
        const origin = inMiningGuild(from) ? guildLadder : from;
        const ladder = site.guild ? 25 : 0;
        const bank = miningSiteBanks(site, fishingLevel)[0];
        // A short prerequisite ends back at its caller. Rank the full trip
        // instead of amortizing the approach over repeated 27-ore loads.
        if (returnTo) return miningDistance(origin, start) + miningDistance(start, bank) +
            miningDistance(bank, returnTo) + 2 * ladder;
        const banking = mode === 'bank' ? 2 * (miningDistance(start, bank) + ladder) / 27 : 0;
        return Math.max(0, respawn / stock - 2) + banking + (miningDistance(origin, start) + ladder) / 55;
    };
    return sites.filter(site => site.rocks[resource] && (!site.guild || level >= 60)).sort((a, b) => {
        // For banking coal, the dense Coal Trucks patch with Fishing Guild
        // access is the default destination unless we already have local ore.
        if (resource === 'coal' && mode === 'bank' && canEnterFishingGuild(fishingLevel)) {
            if (a === coalTrucks) return -1;
            if (b === coalTrucks) return 1;
        }
        return score(a) - score(b);
    });
}

export function miningSelection(task: string): { resource: MiningResource; mode: MiningMode } {
    const match = /^mine-([a-z]+)-(power|bank)$/.exec(task);
    if (!match || !Object.hasOwn(miningResources, match[1]!)) {
        throw new Error('Choose a supported Mining resource and mode.');
    }
    return { resource: match[1] as MiningResource, mode: match[2] as MiningMode };
}
