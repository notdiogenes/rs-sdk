// Only narrow availability on the isolated client. Never return a synthetic provider result.
import { mock } from 'bun:test';
import * as coins from '../../../tasks/quests/quest-world-supplies';
import * as gear from '../../../tasks/merlin-gear';
import * as shared from '../../../tasks/quests/shared';
import * as tools from '../../../tasks/merlin-tools';
import * as bones from '../../../tasks/merlin-bones';

if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '')) throw new Error('Local game only.');
const { id, unavailable, scenario } = JSON.parse(process.env.MERLIN_SUPPLY_PROBE!) as {
    id: number; unavailable: string[]; scenario: string;
};

function restrict<T extends { unavailable?: ReadonlyMap<string, string> }>(options?: T, excluded = unavailable) {
    const held = new Map(options?.unavailable);
    for (const key of excluded) held.set(key, 'Higher-priority source unavailable for isolated I02 case');
    return { ...options, unavailable: held };
}

if (scenario === 'bucket-karamja') {
    // Leave the candle resolver and its failure handling intact. Only deny the preflight bank visit.
    const prepare = shared.prepareQuestStep;
    mock.module('../../../tasks/quests/shared', () => ({
        ...shared, prepareQuestStep: (ctx: shared.QuestContext, options: shared.QuestStepSupplies) => {
            if (options.withdrawAny && options.withdraw?.some(item => item.id === 30)) {
                return prepare(ctx, { ...options, beforeBank: async () => {
                    throw new Error('Candle bank unavailable in bucket-karamja');
                } });
            }
            return prepare(ctx, options);
        },
    }));
}

if (id === 995) {
    const resolve = coins.ensureQuestCoins;
    mock.module('../../../tasks/quests/quest-world-supplies', () => ({
        ...coins, ensureQuestCoins: (...[ctx, target, bank, spots, options]: Parameters<typeof resolve>) =>
            resolve(ctx, target, bank, spots, restrict(options)),
    }));
    if (scenario.startsWith('coins-ground-brimhaven-')) {
        const tinderbox = tools.ensureMerlinTool;
        const rank = tools.merlinToolSources(590);
        const excluded = rank.slice(0, rank.indexOf('jiminua'));
        mock.module('../../../tasks/merlin-tools', () => ({
            ...tools, ensureMerlinTool: (...[ctx, item, options]: Parameters<typeof tinderbox>) =>
                tinderbox(ctx, item, item === 590 ? restrict(options, excluded) : options),
        }));
    }
} else if (id === 530) {
    const resolve = bones.ensureBatBones;
    mock.module('../../../tasks/merlin-bones', () => ({
        ...bones, ensureBatBones: (...[ctx, options]: Parameters<typeof resolve>) => resolve(ctx, restrict(options)),
    }));
} else if ([1420, 1424, 1430].includes(id)) {
    const resolve = gear.ensureMerlinGear;
    mock.module('../../../tasks/merlin-gear', () => ({
        ...gear, ensureMerlinGear: (...[ctx, options]: Parameters<typeof resolve>) => resolve(ctx, restrict(options)),
    }));
} else {
    const resolve = tools.ensureMerlinTool;
    mock.module('../../../tasks/merlin-tools', () => ({
        ...tools, ensureMerlinTool: (...[ctx, item, options]: Parameters<typeof resolve>) =>
            resolve(ctx, item, item === id || item === 30 && (id === 1925 || id === 28) ? restrict(options) : options),
    }));
}
