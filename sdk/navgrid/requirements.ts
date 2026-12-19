import data from './obj-tables.json';

export interface TransportReq {
    items?: number[]; coins?: number; coinFare?: 'shilo-cart'; stats?: Record<string, number>; axe?: boolean;
    quests?: string[]; worn?: number[]; anyItems?: number[]; banned?: 'entrana'; slash?: boolean;
    questsStarted?: string[];
    // TRAVEL NETWORK: wilderness = the edge drops you deep in the Wilderness (Ardougne lever -> level 51, the KBD
    // lever): OPT-IN, only a caller with caps.wilderness === true gets it. members = the script refuses on a free world
    // (map_members: spirit trees, gliders, Zanaris); refused only when caps.members === false.
    wilderness?: boolean; members?: boolean;
}

export interface TransportCaps {
    items?: number[]; coins?: number; stats?: Record<string, number>; hasAxe?: boolean; deny?: string[];
    quests?: string[]; worn?: number[]; canSlash?: boolean; questsStarted?: string[];
    admissionProbes?: string[]; // Only the nearby, potentially already-paid entrance can be probed without funds.
    wilderness?: boolean; members?: boolean;   // TRAVEL NETWORK: opt into deep-Wilderness edges; false = a free world
}

const objects = { slash: new Set(data.slash), entranaBanned: new Set(data.entranaBanned) };
export function objTables() { return objects; }

export const KNIFE = 946;
export function canSlash(caps: TransportCaps): boolean {
    if (caps.canSlash !== undefined) return caps.canSlash;
    const t = objTables();
    return (caps.worn ?? []).some(o => t.slash.has(o)) || !!caps.items?.includes(KNIFE);   // worn unknown = not worn
}
export type PricedTransport = { id?: string; req?: TransportReq; action?: { kind: string; probeAdmission?: boolean } };

export function canProbeAdmission(t: PricedTransport, caps: TransportCaps): boolean {
    return t.action?.probeAdmission === true && !!t.id && !!caps.admissionProbes?.includes(t.id);
}

/** Reserve the actual fixed fare, or the maximum ticket price where it is random.
 * Shilo carts charge 5% of the current bag, clamped to [10, 200]. */
export function transportCoinCharge(t: PricedTransport, coins: number, probes: readonly string[] = []): number {
    if (t.action?.probeAdmission && t.id && probes.includes(t.id)) return 0;
    if (t.req?.coinFare === 'shilo-cart') return Math.max(10, Math.min(200, Math.floor(coins * 5 / 100)));
    return t.req?.coins ?? 0;
}

/** Work backwards through a chain: minimum coins before this edge to retain downstream funds. */
export function coinsBeforeTransport(t: PricedTransport, downstream: number, probes: readonly string[] = []): number {
    if (t.action?.probeAdmission && t.id && probes.includes(t.id)) return downstream;
    if (t.req?.coinFare !== 'shilo-cart') return downstream + (t.req?.coins ?? 0);
    // The cart leaves a monotonic remainder as the starting balance increases.
    let lo = downstream, hi = downstream + 200;
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (mid - transportCoinCharge(t, mid) >= downstream) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}

export function coinsForTransportRoute(legs: readonly { portal?: PricedTransport }[], probes: readonly string[] = []): number {
    return legs.reduceRight((needed, leg) => leg.portal ? coinsBeforeTransport(leg.portal, needed, probes) : needed, 0);
}

export function transportUsable(t: PricedTransport, caps: TransportCaps): boolean {
    if (t.id && caps.deny?.includes(t.id)) return false;
    const r = t.req;
    if (!r) return true;
    if (r.items && !r.items.every(o => caps.items?.includes(o))) return false;
    if (r.coins && (caps.coins ?? 0) < r.coins && !canProbeAdmission(t, caps)) return false;
    if (r.axe && !caps.hasAxe) return false;
    for (const [k, v] of Object.entries(r.stats ?? {})) if ((caps.stats?.[k] ?? 0) < v) return false;
    if (r.quests && !r.quests.every(q => caps.quests?.includes(q))) return false;
    if (r.questsStarted && !r.questsStarted.every(q => caps.questsStarted?.includes(q) || caps.quests?.includes(q))) return false;
    if (r.worn && !r.worn.every(o => caps.worn?.includes(o))) return false;
    if (r.anyItems && !r.anyItems.some(o => caps.items?.includes(o))) return false;
    if (r.banned === 'entrana') { const ban = objTables().entranaBanned; if ((caps.items ?? []).some(o => ban.has(o)) || (caps.worn ?? []).some(o => ban.has(o))) return false; }
    if (r.slash && !canSlash(caps)) return false;
    if (r.wilderness && caps.wilderness !== true) return false;
    if (r.members && caps.members === false) return false;
    return true;
}
