// The cupboard sends Grip to (2777,3198). Both clients must see that
// approach before treating the encounter as the partner's lure.
export const atGripWindow = (x: number, z: number) => z === 3198 && x >= 2776 && x <= 2779;

// A projectile may land as Grip moves back towards the cupboard. These
// walkable tiles have line of sight through 2637 from (2780,3198) on m43_49.
export const inGripRange = (x: number, z: number) =>
    (z === 3197 && x >= 2774 && x <= 2777) ||
    (z === 3198 && x >= 2774 && x <= 2779) ||
    (z === 3199 && x >= 2777 && x <= 2778);
