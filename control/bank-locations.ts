import type { BotWorldState } from '../sdk/types';

export type Tile = { x: number; z: number };
export type NamedTile = Tile & { name: string };
export const maxTileCoordinate = 0x3fff;

export const place = (name: string, x: number, z: number): NamedTile => ({ name, x, z });
export const fishingGuildBank = place('Fishing Guild Bank', 2586, 3420);
export const bankLocations = {
    west: place('Varrock West Bank', 3185, 3436),
    east: place('Varrock East Bank', 3253, 3420),
    kharid: place('Al Kharid Bank', 3269, 3167),
    draynor: place('Draynor Bank', 3092, 3243),
    falador: place('Falador East Bank', 3012, 3355),
    seers: place('Seers’ Village Bank', 2725, 3493),
    yanille: place('Yanille Bank', 2612, 3093),
    ardougne: place('Ardougne North Bank', 2615, 3332),
    shilo: place('Shilo Village Bank', 2852, 2954),
};

export const fleetBanks = [place('Catherby Bank', 2809, 3441), fishingGuildBank, ...Object.values(bankLocations)];
export const travelBankPresets = [...fleetBanks, place('Zanaris Bank', 3152, 9578)];

// The Fishing Guild checks the current (including boosted) level at its gate.
// Try a visible bank before applying this filter to overland destinations.
export const canEnterFishingGuild = (fishingLevel: number) => fishingLevel >= 68;

export function eligibleFleetBanks(state: Pick<BotWorldState, 'skills'> | null | undefined) {
    const fishing = state?.skills?.find(skill => skill.name === 'Fishing');
    return fleetBanks.filter(bank => bank !== fishingGuildBank || canEnterFishingGuild(fishing?.level ?? 0));
}

export function nearbyCommandBank(state?: BotWorldState | null) {
    if (!state?.player) return;
    for (const loc of state.nearbyLocs ?? []) {
        if (loc.level !== state.player.level || loc.distance > 4 || loc.reachable === false ||
            !/bank booth|bank chest/i.test(loc.name) || /^closed/i.test(loc.name)) continue;
        const option = loc.optionsWithIndex.find(entry => /^bank$/i.test(entry.text)) ??
            loc.optionsWithIndex.find(entry => /use/i.test(entry.text));
        if (option) return { kind: 'loc' as const, loc, opIndex: option.opIndex };
    }
    for (const npc of state.nearbyNpcs ?? []) {
        if (npc.distance > 4 || npc.reachable === false || !/banker/i.test(npc.name)) continue;
        const option = npc.optionsWithIndex.find(entry => /^bank$/i.test(entry.text));
        if (option) return { kind: 'npc' as const, npc, opIndex: option.opIndex };
    }
}
