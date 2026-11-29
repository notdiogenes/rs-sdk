import { expect, test } from 'bun:test';
import { crossAt } from './burthorpe-quest';
import type { QuestContext } from './shared';

test.each([true, false])('a walk that crosses the passage does not reopen it (walk success %s)', async success => {
    let crossed = false;
    let scans = 0;
    const ctx = {
        bot: { async walkTo() {
            crossed = true;
            return { success, message: 'The doorway placed the character on the other side.' };
        } },
        sdk: {
            getDialog: () => null,
            getState: () => null,
            async scanNearbyLocs() { scans++; return []; },
        },
    } as unknown as QuestContext;

    await crossAt(ctx, [2905, 3541], [2906, 3543], 3747, () => crossed);
    expect(scans).toBe(0);
});
