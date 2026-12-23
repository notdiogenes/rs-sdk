import type { SkillState } from './types';
import { shortestNameMatch } from './action-quantity';

// The stream replaces full fields on change. Weak keys let old results expire
// with their source array, including across reconnects and account handoffs.
type Index = { byKey?: Map<number | string, unknown>; names?: Map<string, unknown>; counts?: Map<string, number> };
const arrays = new WeakMap<readonly unknown[], Index>();
function indexFor(rows: readonly unknown[]) {
    let cached = arrays.get(rows);
    if (!cached) arrays.set(rows, cached = {});
    return cached;
}

export function byField<T extends object, K extends keyof T>(rows: readonly T[], field: K, key: number | string): T | null {
    if (typeof key === 'number' && Number.isNaN(key)) return null;
    const index = indexFor(rows);
    const table = index.byKey ??= new Map();
    if (!table.has(field as string)) {
        const map = new Map<unknown, T>();
        for (const row of rows) {
            const value = row[field];
            const id = field === 'name' && typeof value === 'string' ? value.toLowerCase() : value;
            if (!map.has(id)) map.set(id, row);
        }
        table.set(field as string, map);
    }
    return (table.get(field as string) as Map<unknown, T>).get(key) ?? null;
}
function signature(pattern: string | RegExp) {
    if (typeof pattern === 'string') return 's:' + pattern;
    // Preserve lastIndex and custom matcher semantics.
    if (!(pattern instanceof RegExp) || pattern.global || pattern.sticky || pattern.test !== RegExp.prototype.test
        || pattern.exec !== RegExp.prototype.exec || pattern.lastIndex !== 0) return;
    return 'r:' + pattern.flags + ':' + pattern.source;
}
export function named<T extends { name: string; reachable?: boolean }>(rows: readonly T[], pattern: string | RegExp): T | null {
    const id = signature(pattern);
    if (!id) return shortestNameMatch(rows, pattern);
    const matches = indexFor(rows).names ??= new Map();
    if (matches.has(id)) return matches.get(id) as T | null;
    const value = shortestNameMatch(rows, pattern);
    if (matches.size < 64) matches.set(id, value);
    return value;
}
export function quantity(rows: readonly { name: string; count: number }[], pattern: string | RegExp) {
    const key = typeof pattern === 'string' ? 's:' + pattern : 'r:' + pattern.flags.replace(/[gy]/g, '') + ':' + pattern.source;
    const counts = indexFor(rows).counts ??= new Map();
    const previous = counts.get(key);
    if (previous !== undefined) return previous;
    const regex = typeof pattern === 'string' ? new RegExp(pattern, 'i') : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
    let total = 0;
    for (const item of rows) if (regex.test(item.name)) total += item.count;
    if (counts.size < 64) counts.set(key, total);
    return total;
}

// Register the name index already built by BotSDK. Plain arrays in fixtures
// and other clients may be mutable, so do not cache them.
const skillsByName = new WeakMap<readonly SkillState[], Record<string, SkillState>>();
export function registerSkills(rows: readonly SkillState[], names: Record<string, SkillState>) {
    skillsByName.set(rows, names);
}
export function observedSkill(rows: readonly SkillState[] | undefined, name: string) {
    if (!rows) return;
    const index = skillsByName.get(rows);
    if (index && Object.hasOwn(index, name)) return index[name];
    return rows.find(skill => skill.name === name);
}
