import data from './obj-tables.json';

export interface TransportReq {
    items?: number[]; coins?: number; stats?: Record<string, number>; axe?: boolean;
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
export function transportUsable(t: { id?: string; req?: TransportReq }, caps: TransportCaps): boolean {
    if (t.id && caps.deny?.includes(t.id)) return false;
    const r = t.req;
    if (!r) return true;
    if (r.items && !r.items.every(o => caps.items?.includes(o))) return false;
    if (r.coins && (caps.coins ?? 0) < r.coins) return false;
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
