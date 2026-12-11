// LocalGame preload. Restrict availability only. Never substitute a provider or edit player state.
import { mock } from 'bun:test';
import * as bread from '../../../tasks/bread';
import type { QuestContext } from '../../../tasks/quests/shared';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '')) throw new Error('Local game only.');
const prior = JSON.parse(process.env.BREAD_UNAVAILABLE!) as string[];
const resolve = bread.ensureBread;
mock.module('../../../tasks/bread', () => ({
    ...bread,
    ensureBread: (ctx: QuestContext, target: number, options: bread.BreadOptions) => {
        const unavailable = new Map(options.unavailable);
        for (const id of prior) unavailable.set(id, 'Unavailable in I02 fixture');
        return resolve(ctx, target, { ...options, unavailable });
    },
}));
