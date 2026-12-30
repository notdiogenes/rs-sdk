import type { Family } from './combat-loadout.js';
import { items } from './combat-items.js';

// Overrides are used only for paired tests. Choose once from the opening kit.
export type Efficiency = {
    rapid?: boolean;
    step?: boolean;
    kite?: boolean;
    restore?: boolean;
    finish?: boolean;
    guard?: boolean;
    press?: boolean;
};
export type EfficiencyTable = Partial<Record<Family, Efficiency>>;

// The attack-style tab belongs to the currently observed weapon. Never send
// a component for a pending weapon switch or an unknown combat interface.
export function rapidButton(weapon: number) {
    switch (items[weapon]?.[1]) {
        case 'bow':
            return 1771;
        case 'crossbow':
            return 1756;
        case 'thrown':
            return 4453;
    }
}
