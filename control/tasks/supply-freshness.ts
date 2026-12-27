// Keep a stale observation distinct from death, missing stock or a rejected
// interaction. Only the journal owner can safely abandon and replan a kit.
export class StaleSupplyState extends Error {}

export function requireFreshSupply(age: number, message: string) {
    if (age > 10_000) throw new StaleSupplyState(message);
}
