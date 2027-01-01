import type { QuestJournal } from '../sdk/types';

// A completion is durable, but an explicit live journal value always wins.
// This is only prerequisite evidence; it must never be written to game state
// or used as a quest task's completion receipt.
export function encodeQuestCompletions(journal?: QuestJournal): string {
    return JSON.stringify(Object.entries(journal ?? {}).filter(([id, status]) =>
        /^\d{1,5}$/.test(id) && status === 'complete').map(([id]) => Number(id)));
}

export function readQuestCompletions(encoded: string | undefined): ReadonlySet<number> {
    try {
        const ids: unknown = JSON.parse(encoded ?? '[]');
        if (Array.isArray(ids)) return new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0 && id <= 99999));
    } catch { /* Older workers and standalone scripts may have no saved evidence. */ }
    return new Set();
}

export function hasQuestPrerequisite(live: QuestJournal | undefined, id: number, saved: ReadonlySet<number>): boolean {
    return live?.[id] === 'complete' || (live?.[id] === undefined && saved.has(id));
}
