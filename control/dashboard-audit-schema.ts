export const auditDay = 86_400_000;
export const auditRetentionDays = 35;
export const safeAuditName = /^[a-z0-9][a-z0-9-]{0,63}$/i;
export const auditKinds = new Set(['phase', 'action', 'check', 'failure', 'state', 'milestone', 'setback', 'worker', 'task-event', 'decision', 'intent', 'result']);

export const pickpocketCategories = ['stationary', 'following', 'switching', 'returning', 'positioning'] as const;
export type PickpocketCategory = typeof pickpocketCategories[number];
export type PickpocketTiming = Partial<Record<PickpocketCategory, { ticks: number; ms: number }>>;
