import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import type { FleetViewState } from '../sdk/fleet-telemetry';

export type LastActivity = { at: string; reason: string };
export type BotObservation = {
    position?: [x: number, z: number, plane: number | null];
    xp: Record<string, number>;
    inCombat?: boolean;
    inventorySignature?: string;
};

// Compare quantities by item ID, not slot order or changing UI metadata. An
// absent or invalid inventory is unknown, distinct from an observed empty one.
function inventorySignature(inventory: FleetViewState['inventory'] | undefined): string | undefined {
    if (!Array.isArray(inventory)) return undefined;
    const counts = new Map<number, number>();
    for (const item of inventory) {
        if (!item || !Number.isSafeInteger(item.id) || item.id < 0 ||
            !Number.isSafeInteger(item.count) || item.count <= 0) return undefined;
        const count = (counts.get(item.id) ?? 0) + item.count;
        if (!Number.isSafeInteger(count)) return undefined;
        counts.set(item.id, count);
    }
    return [...counts].sort(([a], [b]) => a - b).map(([id, count]) => `${id}:${count}`).join(',');
}

export function activityObservation(state: FleetViewState): BotObservation | undefined {
    const player = state.player;
    if (!state.inGame || !player) return undefined;
    const { worldX, worldZ, level } = player;
    const plane = Number.isInteger(level) && level >= 0 && level <= 3 ? level : null;
    return {
        position: Number.isSafeInteger(worldX) && Number.isSafeInteger(worldZ) ? [worldX, worldZ, plane] : undefined,
        xp: Object.fromEntries((state.skills ?? []).map(skill => [skill.name, skill.experience])),
        inCombat: player.combat?.inCombat,
        inventorySignature: inventorySignature(state.inventory),
    };
}

type ActivityTimes = { lastActivity: LastActivity | null; movedAt: string | null; gainedXpAt: string | null; inventoryChangedAt: string | null };
type StoredActivity = { observation: BotObservation; lastActivity: LastActivity | null;
    movedAt?: string | null; gainedXpAt?: string | null; inventoryChangedAt?: string | null };

export function dashboardLastActivity(directory: string, clock = () => new Date().toISOString()) {
    let database: Database | undefined;
    function store() {
        if (!database) {
            const db = new Database(join(directory, 'last-activity.sqlite'));
            db.run('CREATE TABLE IF NOT EXISTS bot_activity (bot TEXT PRIMARY KEY, data TEXT NOT NULL)');
            database = db;
        }
        return database;
    }

    return function lastActivity(bot: string, observation?: BotObservation): ActivityTimes {
        const db = store();
        const row = db.query('SELECT data FROM bot_activity WHERE bot = ?').get(bot) as { data: string } | null;
        const prior = row ? JSON.parse(row.data) as StoredActivity : null;
        const lastActivity = prior?.lastActivity ?? null;
        const movedAt = prior?.movedAt ?? (lastActivity?.reason.includes('Moved') ? lastActivity.at : null);
        const gainedXpAt = prior?.gainedXpAt ?? (lastActivity?.reason.includes('Gained XP') ? lastActivity.at : null);
        const inventoryChangedAt = prior?.inventoryChangedAt ?? null;
        if (!observation) return { lastActivity, movedAt, gainedXpAt, inventoryChangedAt };
        const previous = prior?.observation;
        const before = previous?.position;
        const after = observation.position;
        const signals: string[] = [];
        if (before && after && (before[0] !== after[0] || before[1] !== after[1] ||
            (before[2] !== null && after[2] !== null && before[2] !== after[2]))) signals.push('Moved');
        if (previous && Object.entries(observation.xp)
            .some(([skill, xp]) => xp > (previous.xp[skill] ?? xp))) signals.push('Gained XP');
        if (previous?.inCombat !== undefined && observation.inCombat !== undefined &&
            previous.inCombat !== observation.inCombat) {
            signals.push(observation.inCombat ? 'Entered combat' : 'Left combat');
        }
        if (previous?.inventorySignature !== undefined && observation.inventorySignature !== undefined &&
            previous.inventorySignature !== observation.inventorySignature) signals.push('Inventory changed');
        const at = clock();
        const times = {
            lastActivity: signals.length ? { at, reason: signals.join(' · ') } : lastActivity,
            movedAt: signals.includes('Moved') ? at : movedAt,
            gainedXpAt: signals.includes('Gained XP') ? at : gainedXpAt,
            inventoryChangedAt: signals.includes('Inventory changed') ? at : inventoryChangedAt,
        };
        if (!previous || JSON.stringify(previous) !== JSON.stringify(observation)) {
            db.query('INSERT OR REPLACE INTO bot_activity (bot, data) VALUES (?, ?)').run(bot, JSON.stringify({
                observation, ...times,
            } satisfies StoredActivity));
        }
        return times;
    };
}
