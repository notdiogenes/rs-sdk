import { expect, test } from 'bun:test';
import type { BotWorldState } from '../sdk/types';
import { activityAffected, upgradeActivityOptions } from './dashboard-activity-compatibility';
import { checkStepCompatibility, nextWork, parseSteps, PlanConfigurationConflict, type Step } from './dashboard-plan';

test('Biohazard follows its preparation and shared quest dependencies across revisions', () => {
    expect(activityAffected('biohazard', ['control/tasks/quests/biohazard-supplies.ts'])).toBe(true);
    expect(activityAffected('biohazard', ['control/tasks/quests/toolkit-quest.ts'])).toBe(true);
    expect(activityAffected('biohazard', ['control/bank-locations.ts'])).toBe(true);
    expect(activityAffected('plague-city', ['control/tasks/quests/biohazard-supplies.ts'])).toBe(false);
});

test('a mining route release changes mining tasks without flagging fishing', () => {
    const paths = ['control/tasks/mine-resources.ts', 'control/mining-routes.ts', 'control/mining-service.test.ts'];
    expect(activityAffected('mine-adamantite-bank', paths)).toBe(true);
    expect(activityAffected('fish-sharks-cook', paths)).toBe(false);
    expect(activityAffected('fish-sharks-cook', ['control/bank-locations.ts'])).toBe(true);
    expect(activityAffected('mine-coal-bank', ['control/bank-locations.ts'])).toBe(true);
    expect(activityAffected('fish-sharks', ['control/public-status-controls.js', 'sdk/test/mine-rock.test.ts'])).toBe(false);
    expect(activityAffected('fish-sharks', ['sdk/actions.ts'])).toBe(true);
    expect(activityAffected('train-hitpoints', ['control/tasks/adventure.ts'])).toBe(true);
    expect(activityAffected('fish-sharks', ['control/tasks/adventure.ts'])).toBe(false);
    expect(activityAffected('lost-city', ['control/tasks/quests/quest-combat.ts'])).toBe(true);
    expect(activityAffected('lost-city', ['control/tasks/quests/dragon-slayer.ts'])).toBe(false);
    expect(activityAffected('dwarf-cannon', ['control/bank-locations.ts'])).toBe(true);
    expect(activityAffected('dwarf-cannon', ['control/tasks/quests/quest-combat.ts'])).toBe(true);
    expect(activityAffected('dwarf-cannon', ['control/tasks/quests/toolkit-quest.ts'])).toBe(true);
    const tower = ['control/tasks/quests/wizards-tower.ts'];
    expect(activityAffected('imp-catcher', tower)).toBe(true);
    expect(activityAffected('rune-mysteries', tower)).toBe(true);
    expect(activityAffected('cooks-assistant', tower)).toBe(false);
    expect(activityAffected('fish-sharks', ['control/tasks/new-shared-helper.ts'])).toBe(true);
    expect(activityAffected('fish-sharks', ['control/new-shared-helper.ts'])).toBe(true);
    expect(activityAffected('train-cows', ['control/tasks/update-checkpoint.ts'])).toBe(true);
    const bankStock = ['control/tasks/bank-stock.ts'];
    expect(activityAffected('fish-sharks-guild-cook', bankStock)).toBe(true);
    expect(activityAffected('mine-iron-bank', bankStock)).toBe(true);
    expect(activityAffected('chop-yew-bank', bankStock)).toBe(true);
    expect(activityAffected('smelt-mithril-falador', bankStock)).toBe(true);
    expect(activityAffected('craft-body-runes', bankStock)).toBe(false);
    const smithingTraining = 'control/tasks/mithril-smithing-training.ts';
    expect(activityAffected('smelt-mithril-falador', [smithingTraining])).toBe(true);
    expect(activityAffected('smelt-mithril-falador', ['control/tasks/update-checkpoint.ts'])).toBe(true);
    expect(activityAffected('fish-sharks-cook', [smithingTraining])).toBe(false);
    expect(activityAffected('lost-city', ['control/tasks/update-checkpoint.ts'])).toBe(false);
});

test('artisan training releases reach the three skills and their quest callers', () => {
    const trainer = ['control/tasks/quests/artisan-training.ts'];
    for (const task of ['train-woodcutting', 'train-fletching', 'train-crafting', 'lost-city', 'temple-of-ikov'] as const) {
        expect(activityAffected(task, trainer)).toBe(true);
    }
    expect(activityAffected('train-crafting', ['control/tasks/quests/shared.ts'])).toBe(true);
    expect(activityAffected('train-crafting', ['control/tasks/update-checkpoint.ts'])).toBe(true);
    expect(activityAffected('fish-sharks', trainer)).toBe(false);
});

test('stored legacy steps validate under their original settings version before launch', () => {
    const step = parseSteps([{ task: 'pickpocket-heroes', finish: { type: 'forever' }, options: { banking: true } }])[0]!;
    expect(step.configurationVersion).toBe(1);
    const { configurationVersion, ...legacy } = step;
    expect(checkStepCompatibility(legacy)).toEqual({ status: 'compatible', step, migrated: false });

    const future = { ...legacy, configurationVersion: 2 };
    expect(checkStepCompatibility(future)).toMatchObject({ status: 'review', reason: expect.stringContaining('unsupported') });
    expect(() => nextWork(future, {} as BotWorldState)).toThrow(PlanConfigurationConflict);

    const removed = { ...legacy, options: { oldBanking: true } } as Step;
    const before = structuredClone(removed);
    expect(checkStepCompatibility(removed)).toMatchObject({ status: 'review', reason: expect.stringContaining('"oldBanking"') });
    expect(removed).toEqual(before);

    const unsupportedFinish: Step = { ...legacy, finish: { type: 'bank-stock', quantity: 6000 } };
    expect(checkStepCompatibility(unsupportedFinish)).toMatchObject({ status: 'review', reason: expect.stringContaining('finish condition') });
    expect(() => nextWork(unsupportedFinish, {} as BotWorldState)).toThrow(PlanConfigurationConflict);
});

test('an explicit settings migration can preserve both parts of a split option', () => {
    const savedOptions = { banking: true };
    const contract = { settingsVersion: 2, settingsMigrations: {
        1: (options: unknown) => (options as typeof savedOptions | undefined)?.banking
            ? { bankFood: true, depositLoot: true }
            : undefined,
    } };
    expect(upgradeActivityOptions('Pickpocketing', contract, undefined, savedOptions)).toEqual({ bankFood: true, depositLoot: true });
    expect(upgradeActivityOptions('Pickpocketing', contract, 1, undefined)).toBeUndefined();
    expect(() => upgradeActivityOptions('Pickpocketing', { settingsVersion: 2 }, 1, savedOptions)).toThrow('settings changed');
    expect(savedOptions).toEqual({ banking: true });

    const incomplete = { settingsVersion: 3, settingsMigrations: {
        1: (input: unknown) => { (input as typeof savedOptions).banking = false; return input; },
    } };
    expect(() => upgradeActivityOptions('Pickpocketing', incomplete, 1, savedOptions)).toThrow('settings changed');
    expect(savedOptions).toEqual({ banking: true });
});

test('the Burthorpe quest helper affects both mountain quests', () => {
    const release = ['control/tasks/quests/burthorpe-quest.ts'];
    expect(activityAffected('death-plateau', release)).toBe(true);
    expect(activityAffected('troll-stronghold', release)).toBe(true);
    expect(activityAffected('plague-city', release)).toBe(false);
});

test('the Trollheim crossing helper affects Troll Stronghold', () => {
    const release = ['control/tasks/quests/troll-stronghold-pass.ts'];
    expect(activityAffected('troll-stronghold', release)).toBe(true);
    expect(activityAffected('death-plateau', release)).toBe(false);
    expect(activityAffected('fish-sharks', release)).toBe(false);
});

test('Falador follows changes to its inline providers across revisions', () => {
    for (const path of ['control/activity-requirements.ts', 'control/dashboard-task-catalog.ts',
        'control/tasks/resolve-activity.ts', 'control/tasks/activity-providers.ts', 'control/tasks/mine-resources.ts', 'control/mining-routes.ts',
        'control/tasks/quests/dwarf-cannon.ts', 'control/tasks/quests/shared.ts', 'control/tasks/supply-requirements.ts']) {
        expect(activityAffected('make-cannonballs-falador', [path])).toBe(true);
        expect(activityAffected('smelt-steel-falador', [path])).toBe(true);
    }
});

test('Heroes stage releases affect just the Heroes controller', () => {
    const paths = ['control/tasks/quests/heroes-quest/gang-partner-sync.ts'];
    expect(activityAffected('heroes-quest', paths)).toBe(true);
    expect(activityAffected('shield-of-arrav', paths)).toBe(false);
});

test('Magic follows its essence, quest and altar dependencies', () => {
    for (const path of ['mining-routes.ts', 'tasks/mine-resources.ts', 'tasks/craft-body-runes.ts',
        'tasks/quests/rune-mysteries.ts', 'tasks/quests/wizards-tower.ts', 'tasks/craft-law-runes.ts',
        'tasks/quests/death-plateau.ts', 'tasks/quests/troll-stronghold.ts', 'tasks/quests/burthorpe-quest.ts',
        'tasks/quests/troll-stronghold-pass.ts', 'tasks/quests/death-plateau-progress.ts', 'tasks/train-agility-gnome.ts']) {
        expect(activityAffected('train-magic', ['control/' + path])).toBeTrue();
        expect(activityAffected('train-prayer', ['control/' + path])).toBeFalse();
    }
});

test('Death Plateau and Magic include supply trainer updates', () => {
    for (const task of ['death-plateau', 'train-magic'] as const) {
        for (const path of ['fish-sharks', 'mine-resources', 'resolve-activity', 'activity-providers', 'smithing-iron']) {
            expect(activityAffected(task, ['control/tasks/' + path + '.ts'])).toBeTrue();
        }
    }
});

test('shark timing updates reach the Guild and leave active Knight trips alone', () => {
    for (const helper of ['shark-tackle', 'shark-timing', 'artisan-tools', 'woodcutting-tick-chop', 'woodcutting-training']) {
        const paths = ['control/tasks/' + helper + '.ts'];
        expect(activityAffected('fish-sharks-guild-cook', paths)).toBe(true);
        expect(activityAffected('fish-sharks-guild', paths)).toBe(true);
        expect(activityAffected('pickpocket-knights', paths)).toBe(false);
        expect(activityAffected('fish-sharks-cook', paths)).toBe(false);
    }
    for (const task of ['sheep-shearer', 'prince-ali-rescue', 'train-fletching'] as const)
        expect(activityAffected(task, ['control/tasks/artisan-tools.ts'])).toBe(true);
});
