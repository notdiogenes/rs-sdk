// Level 30 starts 29 eight-tile bands north of the Wilderness boundary.
// Both spawn lanes are in map column 48. Include the square south of the edge.
export const EDGE_Z = 3520;
export const DEEP = { x: 3107, z: EDGE_Z + 29 * 8 + 1 };
export const EDGE_START = { x: 3090, z: EDGE_Z + 5 };

export function arenaMap(mobile: boolean, deep: boolean) {
    return { x: 3100, z: 3540, south: mobile, northZ: deep ? DEEP.z : undefined };
}

export function mapSquares(deep: boolean) {
    const squares: number[] = [];
    for (let z = (EDGE_Z >> 6) - 1; z <= (deep ? DEEP.z : EDGE_Z) >> 6; z++) squares.push(((DEEP.x >> 6) << 8) | z);
    return squares;
}

// Each leg runs south on the given x until its turn. Approach that
// column first. Bound the destination to the Lite client's local map.
export const SOUTH_ROUTE = [
    [3108, 3739],
    [3089, 3706],
    [3099, 3582],
    [3100, 3561],
    [3092, EDGE_Z - 1]
] as const;

export function southStep(x: number, z: number): [number, number] {
    // Auto-retaliation can push a stacked fighter north into the cover
    // pocket. Return to the clear spawn row before crossing the obstacle.
    if (z > DEEP.z) return [x, DEEP.z];
    for (const [lane, turn] of SOUTH_ROUTE) {
        if (z > turn) return x === lane ? [x, Math.max(turn, z - 24)] : [lane, z];
    }
    throw Error('Already outside the Wilderness');
}
