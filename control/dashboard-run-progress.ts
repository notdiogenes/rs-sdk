import type { BotWorldState } from '../sdk/types';
import type { activity } from './dashboard-task-catalog';

type Sample = Pick<BotWorldState, 'skills' | 'inventory' | 'bank'>;
export type RunProgress = {
    elapsed: number;
    produced?: number;
    xp?: number;
    milestones?: string[];
};

// Descriptive telemetry only. Never use these samples as proof that a plan can advance.
export function runProgress(meta: Pick<ReturnType<typeof activity>, 'bankStockIds' | 'trains'>, start: Sample) {
    const ids = meta.bankStockIds;
    const total = (s: Sample) => ids?.length && Array.isArray(s.inventory)
        ? s.inventory.reduce((n, item) => n + (ids.includes(item.id) ? item.count : 0), 0) : undefined;
    const experience = (s: Sample) => {
        const values = s.skills?.filter(skill => !meta.trains?.length || meta.trains.some(name =>
            name.toLowerCase() === skill.name.toLowerCase()));
        if (!values?.length || !values.every(v => Number.isFinite(v.experience))) return;
        return new Map(values.map(skill => [skill.name, skill.experience]));
    };
    let previous = total(start), priorXp = experience(start), elapsed = 0, produced = 0, xp = 0;
    let banking = !!start.bank?.isOpen;
    return (state: Sample, interval: number, milestones?: string[]): RunProgress => {
        const current = total(state), skills = experience(state);
        // Deposits must not erase production. Withdrawals and reconnects are not production.
        if (interval > 0) {
            elapsed += interval;
            if (current != null && previous != null && !banking && !state.bank?.isOpen)
                produced += Math.max(0, current - previous);
            if (skills && priorXp) for (const [name, value] of skills)
                xp += Math.max(0, value - (priorXp.get(name) ?? value));
        }
        previous = current;
        banking = !!state.bank?.isOpen;
        priorXp = skills;
        return { elapsed, produced: current == null ? undefined : produced, xp: skills ? xp : undefined, milestones };
    };
}
