import { bankLocations, place, type NamedTile, type Tile } from './bank-locations';

export const woodcuttingTrees = {
    normal: { label: 'Normal', level: 1, log: 1511, locs: [1276, 1277, 1278, 1279, 1280], stumps: [1342, 1343, 1345], size: 2 },
    oak: { label: 'Oak', level: 15, log: 1521, locs: [1281], stumps: [1355], size: 3 },
    willow: { label: 'Willow', level: 30, log: 1519, locs: [1308], stumps: [1344], size: 2 },
    maple: { label: 'Maple', level: 45, log: 1517, locs: [1307], stumps: [1344], size: 2 },
    yew: { label: 'Yew', level: 60, log: 1515, locs: [1309], stumps: [1357], size: 3 },
    magic: { label: 'Magic', level: 75, log: 1513, locs: [1306], stumps: [1342], size: 2 },
} as const;

export const automaticWoodcuttingTrees = ['normal', 'oak', 'willow'] as const;
export type WoodcuttingTree = keyof typeof woodcuttingTrees;
export type WoodcuttingMode = 'bank' | 'drop';
export type WoodcuttingSelection = { tree: WoodcuttingTree | 'auto'; mode: WoodcuttingMode; tickManipulation?: boolean };
export type WoodcuttingTask = `chop-${WoodcuttingTree}-${WoodcuttingMode}` | 'train-woodcutting-drop';
export function woodcuttingBankItem({ tree, mode }: WoodcuttingSelection) {
    if (tree === 'auto' || mode !== 'bank') return;
    const { log, label } = woodcuttingTrees[tree];
    return { id: log, name: tree === 'normal' ? 'logs' : label.toLowerCase() + ' logs' };
}

type Grove = { trees: number; grove: NamedTile; bank: NamedTile & { stairs?: Tile } };

const { ardougne, draynor, east, seers, west, yanille } = bankLocations;
const catherby = place('Catherby Bank', 2809, 3441);
const faladorWest = place('Falador West Bank', 2946, 3368);
export const gnomeWoodcuttingBank = {
    ...place('Tree Gnome Stronghold bank', 2445, 3424),
    stairs: { x: 2445, z: 3434 },
};

export const groveRadius = 8;

// Yews have a 200-tick base timer scaled down to 100 by world population.
// The client only sees nearby players. Use the midpoint as an estimate.
const estimatedYewRespawnTicks = 150;

// Local lockstep took 38–49 ticks to the next roll, plus up to eight
// extra ticks to bank at Catherby on the shorter outbound route.
const switchTicks = 50;

export function yewRespawnDecision(oldestTicks: number) {
    const estimatedWaitTicks = Math.max(0, estimatedYewRespawnTicks - oldestTicks);
    return { oldestTicks, estimatedWaitTicks, switchTicks, shouldSwitch: estimatedWaitTicks > switchTicks };
}

// Counts are surface tree locations within groveRadius of each map anchor.
const groves: Record<WoodcuttingTree, readonly Grove[]> = {
    normal: [
        { grove: place('Draynor east', 3114, 3248), trees: 13, bank: draynor },
        { grove: place('Ardougne north', 2631, 3340), trees: 11, bank: ardougne },
        { grove: place('Varrock southwest', 3161, 3408), trees: 13, bank: west },
        { grove: place('Varrock northeast', 3280, 3446), trees: 13, bank: east },
        { grove: place('Catherby north', 2794, 3460), trees: 16, bank: catherby },
    ],
    oak: [
        { grove: place('Draynor east', 3107, 3246), trees: 5, bank: draynor },
        { grove: place('Varrock southwest', 3168, 3419), trees: 3, bank: west },
        { grove: place('Catherby west', 2790, 3441), trees: 6, bank: catherby },
        { grove: place('Seers’ Village', 2729, 3488), trees: 2, bank: seers },
        { grove: place('Varrock south', 3208, 3367), trees: 9, bank: east },
    ],
    willow: [
        { grove: place('Seers’ Village pond', 2711, 3507), trees: 6, bank: seers },
        { grove: place('Ardougne north river', 2602, 3318), trees: 3, bank: ardougne },
        { grove: place('Taverley lake', 2920, 3406), trees: 11, bank: faladorWest },
        { grove: place('Yanille south', 2609, 3062), trees: 5, bank: yanille },
        { grove: place('Catherby shore', 2788, 3427), trees: 3, bank: catherby },
    ],
    maple: [
        { grove: place('Seers’ Village bank maples', 2727, 3498), trees: 4, bank: seers },
        { grove: place('Sinclair woods west', 2678, 3543), trees: 12, bank: seers },
        { grove: place('Sinclair woods east', 2719, 3558), trees: 12, bank: seers },
        { grove: place('Seers’ Village south', 2723, 3473), trees: 3, bank: seers },
    ],
    yew: [
        { grove: place('Seers’ Village cemetery', 2708, 3467), trees: 3, bank: seers },
        { grove: place('Catherby west', 2762, 3430), trees: 7, bank: catherby },
    ],
    magic: [
        { grove: place('Sorcerer’s Tower', 2693, 3426), trees: 3, bank: seers },
        { grove: place('Magic grove south of Sorcerer’s Tower', 2701, 3397), trees: 4, bank: seers },
        { grove: place('Tree Gnome Stronghold south', 2435, 3413), trees: 1, bank: gnomeWoodcuttingBank },
        { grove: place('Tree Gnome Stronghold entrance', 2487, 3411), trees: 1, bank: gnomeWoodcuttingBank },
    ],
};

export const groveDistance = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

export function rankWoodcuttingGroves(tree: WoodcuttingTree, mode: WoodcuttingMode, from: Tile) {
    const score = ({ trees, grove, bank }: Grove) => {
        const capacity = 24 / trees;
        const approach = groveDistance(from, grove) / (mode === 'bank' ? 60 : 35);
        const banking = mode === 'bank' ? 2 * (groveDistance(grove, bank) + (bank.stairs ? 12 : 0)) / 8 : 0;
        return capacity + approach + banking;
    };
    return [...groves[tree]].sort((a, b) => score(a) - score(b));
}

export function woodcuttingSelection(task: string): WoodcuttingSelection {
    if (task === 'train-woodcutting') return { tree: 'auto', mode: 'bank' };
    if (task === 'train-woodcutting-drop') return { tree: 'auto', mode: 'drop' };
    const match = /^chop-([a-z]+)-(bank|drop)$/.exec(task);
    if (!match || !Object.hasOwn(woodcuttingTrees, match[1]!)) throw new Error('Choose a supported tree and Woodcutting method.');
    return { tree: match[1] as WoodcuttingTree, mode: match[2] as WoodcuttingMode };
}
