import { executionContext } from '../execution-context';
import type { BotWorldState } from '../types';
import type { TransportCaps } from './levels';
import { TELEPORTS, type TeleportCaps } from './teleports';

const itemTeleports = TELEPORTS.filter(t => t.kind === 'item').map(t => t.id);

// Quest keys used by the toolkit map to the game's quest journal components.
const JOURNAL_COMPONENTS = {
    biohazard: 7352, dragon: 7383, druidspirit: 8137, grandtree: 7361,
    itwatchtower: 7349, legends: 7366, priestperil: 8115, regicide: 8576,
    seaslug: 7374, tree: 7380, troll: 191, viking: 10115, waterfall: 7350,
    zombiequeen: 7376, plague_city: 7372, watchtower: 7349, eadgars_ruse: 8679,
};

export function travelCapabilities(state: BotWorldState, allowedTeleports?: readonly string[]): { transports: TransportCaps; teleports: TeleportCaps } {
    const backpack = state.inventory ?? [];
    const equipment = state.equipment ?? [];
    const counts: Record<number, number> = {};
    for (const { id, count } of backpack) counts[id] = (counts[id] ?? 0) + count;
    const items = [...new Set([...backpack, ...equipment].map(item => item.id))];
    const worn = equipment.map(item => item.id);
    const stats = Object.fromEntries((state.skills ?? []).map(skill => [skill.name.toLowerCase(), skill.level]));
    const quests: string[] = [];
    const questsStarted: string[] = [];
    const completed = executionContext.getStore()?.travelCompletions;
    for (const [key, component] of Object.entries(JOURNAL_COMPONENTS)) {
        const progress = state.questJournal?.[component];
        if (progress === 'complete' || (progress === undefined && completed?.has(component))) quests.push(key);
        else if (progress === 'in-progress') questsStarted.push(key);
    }
    const hasAxe = [...backpack, ...equipment].some(item => /\baxe$/i.test(item.name) && !/pickaxe$/i.test(item.name));
    // All travel spells use the standard book. Both planners and the executor
    // honor this list, including when the magic tab hasn't been reported yet.
    const only = state.player?.spellbook === 'standard' ? allowedTeleports
        : allowedTeleports ? itemTeleports.filter(id => allowedTeleports.includes(id)) : itemTeleports;
    return {
        transports: { items, worn, stats, coins: counts[995] ?? 0, hasAxe, quests, questsStarted },
        teleports: {
            magicLevel: stats.magic, worn, inv: counts, only,
            quests: { plague_city: quests.includes('plague_city'), watchtower: quests.includes('watchtower'),
                eadgars_ruse: quests.includes('eadgars_ruse') },
        },
    };
}
