import type { MobileView } from './tactics.js';

// Mode-specific weights selected by mirrored full-fight returns.
export type Blue = {
    contact: number;
    still: number;
    under: number;
    guard: number;
    behind: number;
    ahead: number;
    reversal: number;
};

export function blueTactics(rule: Blue) {
    let dealt = 0, recent = 0, south = -100, north = -100, previousZ = 0;
    return (t: number, v: MobileView) => {
        recent *= 0.9;
        for (const hit of v.hits) {
            if (hit.type === 'damage_dealt') {
                dealt += hit.damage;
                recent += hit.damage;
            } else recent -= hit.damage;
        }
        if (previousZ && previousZ > v.foeZ!) south = t;
        if (previousZ && previousZ < v.foeZ!) north = t;
        previousZ = v.foeZ!;
        // The other fighter starts with 99 HP and two sharks. An unseen
        // meal transfers reserve into HP without changing the total.
        const lead = v.hp + 20 * v.food.length - Math.max(0, 139 - dealt);
        const risk = lead + 0.5 * recent;
        const change = risk < -10 ? rule.behind : risk > 10 ? rule.ahead : 0;
        const reversed = north > south && t - north <= 12;
        return {
            lead,
            contact: Math.max(1, rule.contact + change - (reversed ? rule.reversal : 0)),
            still: Math.max(1, rule.still + change),
            under: Math.max(3, rule.under + change),
            guard: Math.max(1, rule.guard + change)
        };
    };
}
