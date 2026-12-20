export const miningResources = {
    clay: { label: 'Clay', level: 1, items: [434], rocks: [2108, 2109, 2137, 2138, 4994, 4995, 4996], respawn: 4 },
    copper: { label: 'Copper', level: 1, items: [436], rocks: [2090, 2091, 2119, 2120, 4976, 4977, 4978], respawn: 6 },
    tin: { label: 'Tin', level: 1, items: [438], rocks: [2094, 2095, 2123, 2124, 4979, 4980, 4981], respawn: 6 },
    iron: { label: 'Iron', level: 15, items: [440], rocks: [2092, 2093, 2121, 2122, 4982, 4983, 4984], respawn: 12 },
    silver: { label: 'Silver', level: 20, items: [442], rocks: [2100, 2101, 2129, 2130], respawn: 120 },
    coal: { label: 'Coal', level: 30, items: [453], rocks: [2096, 2097, 2125, 2126, 4676, 4985, 4986, 4987], respawn: 60 },
    gold: { label: 'Gold', level: 40, items: [444], rocks: [2098, 2099, 2127, 2128], respawn: 120 },
    mithril: { label: 'Mithril', level: 55, items: [447], rocks: [2102, 2103, 2131, 2132, 4988, 4989, 4990], respawn: 240 },
    adamantite: { label: 'Adamantite', level: 70, items: [449], rocks: [2104, 2105, 2133, 2134, 4991, 4992, 4993], respawn: 480 },
    limestone: { label: 'Limestone', level: 10, items: [3211], rocks: [4027, 4028, 4029], respawn: 24 },
    gems: { label: 'Gems', level: 40, items: [1617, 1619, 1621, 1623, 1625, 1627, 1629], rocks: [2111, 2140], respawn: 120 },
    essence: { label: 'Rune essence', level: 1, items: [1436], rocks: [2491], respawn: 1 },
} as const;

export type MiningResource = keyof typeof miningResources;
