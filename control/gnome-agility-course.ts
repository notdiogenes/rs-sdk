import type { BotWorldState } from '../sdk/types';

type Tile = readonly [x: number, z: number];
export type CourseStep = {
    name: string;
    activity: string;
    approach: Tile;
    locations: readonly { id: number; at: Tile }[];
};

// Placement and operation IDs come from m38_53.jm2 and gnome_course.rs2.
export const gnomeCourse = {
    log: { name: 'log', activity: 'Balance across the Gnome Stronghold log', approach: [2474, 3436],
        locations: [{ id: 2295, at: [2474, 3435] }] },
    firstNet: { name: 'first-net', activity: 'Climb the first obstacle net', approach: [2474, 3426],
        locations: [{ id: 2285, at: [2473, 3425] }] },
    up: { name: 'tree-up', activity: 'Climb to the upper tree platform', approach: [2474, 3422],
        locations: [{ id: 2313, at: [2473, 3422] }] },
    rope: { name: 'rope', activity: 'Cross the tightrope between the tree platforms', approach: [2477, 3420],
        locations: [{ id: 2312, at: [2478, 3420] }] },
    down: { name: 'tree-down', activity: 'Climb down from the tree platform', approach: [2485, 3420],
        locations: [{ id: 2315, at: [2487, 3420] }, { id: 2314, at: [2486, 3419] }] },
    secondNet: { name: 'second-net', activity: 'Climb the second obstacle net', approach: [2485, 3425],
        locations: [{ id: 2286, at: [2485, 3426] }] },
    pipe: { name: 'pipe', activity: 'Squeeze through the obstacle pipe to finish the lap', approach: [2484, 3430],
        locations: [{ id: 154, at: [2484, 3431] }] },
} satisfies Record<string, CourseStep>;

type CoursePosition = Pick<NonNullable<BotWorldState['player']>, 'worldX' | 'worldZ' | 'level'>;

export function gnomeAgilityObstacle({ worldX: x, worldZ: z, level }: CoursePosition): CourseStep | undefined {
    if (x < 2469 || x > 2490 || z < 3416 || z > 3439) {
        return level === 0 ? gnomeCourse.log : undefined;
    }
    if (level === 2) return x >= 2483 ? gnomeCourse.down : gnomeCourse.rope;
    if (level === 1 && z <= 3426) return gnomeCourse.up;
    if (x >= 2481 && z <= 3425) return gnomeCourse.secondNet;
    if (x >= 2482 && z >= 3426 && z <= 3432) return gnomeCourse.pipe;
    if (x <= 2477 && z >= 3425 && z <= 3430) return gnomeCourse.firstNet;
    return gnomeCourse.log;
}

// A parent skill can restart during its Agility prerequisite. No new lap
// should start when the player is outside the course or already at its exit.
export function interruptedGnomeLap(player?: CoursePosition | null) {
    if (!player || player.level < 0 || player.level > 2) return;
    const step = gnomeAgilityObstacle(player);
    if (step && step !== gnomeCourse.log) return step;
}
