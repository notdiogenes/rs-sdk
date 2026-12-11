// Local-only faults. All acquisitions run through the candidate's actual providers.
import { mock } from 'bun:test';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import * as food from '../../../tasks/food';
import * as bread from '../../../tasks/bread';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '')) throw new Error('Local game only.');
const prior: string[] = JSON.parse(process.env.FOOD_UNAVAILABLE!);
if (prior.length) {
    const resolve = food.ensureFood;
    mock.module('../../../tasks/food', () => ({
        ...food,
        ensureFood: (...[ctx, target, options]: Parameters<typeof resolve>) => {
            const unavailable = new Map(options?.unavailable);
            for (const id of prior) unavailable.set(id, 'Unavailable in I02 fixture');
            return resolve(ctx, target, { ...options, unavailable });
        },
    }));
}
if (process.env.FOOD_CONSUME === '1') {
    // Spend one carried meal during loaf recovery, before preparation rechecks its kit.
    const acquire = bread.ensureBread;
    let consumed = false;
    mock.module('../../../tasks/bread', () => ({
        ...bread,
        ensureBread: async (...args: Parameters<typeof acquire>) => {
            const result = await acquire(...args);
            if (!consumed) {
                const { sdk, bot } = args[0];
                const before = auditState(sdk.getState()!);
                const meal = sdk.getInventory().find(i => i.id === 379);
                if (!meal || !(await bot.eatFood(meal)).success || sdk.getInventory().some(i => i.id === 379)) {
                    throw new Error('Failed to consume the fixture lobster.');
                }
                consumed = true;
                auditEvent('check', 'food-consumed', { before, after: auditState(sdk.getState()!) });
            }
            return result;
        },
    }));
}
