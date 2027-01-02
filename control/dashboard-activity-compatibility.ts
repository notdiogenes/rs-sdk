import { activity, activityIds, initialSettingsVersion, isActivity, type ActivityId, type ActivitySettingsContract } from './dashboard-task-catalog';

export function upgradeActivityOptions(label: string, contract: ActivitySettingsContract, configurationVersion: number | undefined,
    savedOptions: unknown): unknown {
    const version = configurationVersion === undefined ? initialSettingsVersion : configurationVersion;
    const current = contract.settingsVersion ?? initialSettingsVersion;
    if (!Number.isSafeInteger(version) || !Number.isSafeInteger(current) || version < initialSettingsVersion || version > current) {
        throw new Error(`${label} has an unsupported saved settings version. Review this step before continuing.`);
    }
    let options = version === current ? savedOptions : structuredClone(savedOptions);
    for (let from = version; from < current; from++) {
        const migrate = contract.settingsMigrations?.[from];
        if (!migrate) throw new Error(`${label} settings changed from version ${version} to ${current}. Review the saved options before continuing.`);
        options = migrate(options);
    }
    return options;
}

const taskDirectory = 'control/tasks/';
const scripts = new Set(activityIds.map(task => activity(task).script));
const usesAdventure = (script: string) => ['pickpocket.ts', 'train-hitpoints.ts', 'train-hp-pickpocket.ts'].includes(script);
const faladorSteel = new Set(['smelt-steel-falador.ts', 'make-cannonballs-falador.ts']);
const checkpointScripts = new Set([
    ...faladorSteel, 'train-skill.ts',
    'craft-body-runes.ts', 'craft-air-runes.ts', 'fish-sharks.ts', 'kill-chaos-druids.ts', 'mine-resources.ts', 'pickpocket.ts', 'smelt-mithril-falador.ts',
    'train-agility-gnome.ts', 'train-artisan.ts', 'train-cows.ts', 'train-hill-giants.ts', 'train-hitpoints.ts', 'train-hp-pickpocket.ts',
]);
const usesMeleeEquipment = (script: string) => ['train-hill-giants.ts', 'kill-chaos-druids.ts'].includes(script);
const artisan = new Set(['train-artisan.ts', 'quests/lost-city.ts', 'quests/temple-of-ikov.ts']);
const questCombat = new Set(['quests/dragon-slayer.ts', 'quests/lost-city.ts']);
const dragonScripts = new Set(['quests/dragon-slayer.ts', 'quests/dragon-maze-recovery.ts']);
const burthorpeQuests = ['quests/death-plateau.ts', 'quests/troll-stronghold.ts'];
const toolkitQuestScripts = new Set(['quests/witchs-potion.ts', 'quests/demon-slayer.ts', 'quests/knights-sword.ts',
    'quests/pirates-treasure.ts', 'quests/prince-ali-rescue.ts', 'quests/shield-of-arrav.ts', 'quests/plague-city.ts',
    'quests/dwarf-cannon.ts', 'quests/biohazard.ts', ...burthorpeQuests]);

export function activityAffected(task: ActivityId, paths: readonly string[]): boolean {
    if (!isActivity(task)) return true;
    const { script, category } = activity(task);
    return paths.some(path => {
        if (/\.test\.[cm]?[jt]sx?$/.test(path) || path.startsWith('sdk/test/') || path.startsWith('sdk/docs/')) return false;
        if (path.startsWith('sdk/') || path.startsWith('server/vendor/rsmod-pathfinder/')) return true;
        if (['package.json', 'bun.lock', 'bun.lockb'].includes(path)) return true;
        if ((task === 'train-magic' || task === 'death-plateau') && [
            'control/tasks/fish-sharks.ts', 'control/tasks/mine-resources.ts', 'control/mining-routes.ts',
            'control/tasks/resolve-activity.ts', 'control/tasks/activity-providers.ts', 'control/tasks/bank-stock.ts',
            'control/tasks/skill-training.ts', 'control/dashboard-task-catalog.ts', 'control/bank-locations.ts',
        ].includes(path)) return true;
        if (task === 'train-magic' && [
            'control/tasks/craft-body-runes.ts', 'control/tasks/quests/rune-mysteries.ts',
            'control/tasks/craft-law-runes.ts', 'control/tasks/quests/death-plateau.ts', 'control/tasks/quests/troll-stronghold.ts',
            'control/tasks/quests/burthorpe-quest.ts', 'control/tasks/quests/death-plateau-progress.ts',
            'control/tasks/quests/troll-stronghold-pass.ts', 'control/tasks/quests/toolkit-quest.ts',
            'control/tasks/train-agility-gnome.ts', 'control/gnome-agility-course.ts', 'control/tasks/gnome-stronghold.ts',
            'control/tasks/quests/wizards-tower.ts',
        ].includes(path)) return true;
        if (script === 'train-skill.ts' && [
            'control/tasks/train-cows.ts', 'control/tasks/quests/quest-combat.ts',
            'control/tasks/quests/shared.ts', 'control/tasks/quests/artisan-training.ts', 'control/dashboard-task-catalog.ts',
            'control/bank-locations.ts', 'control/melee-training.ts',
        ].includes(path)) return true;
        if (path === 'control/gnome-agility-course.ts') return script === 'train-agility-gnome.ts';
        if (path === 'control/melee-training.ts') return ['train-cows.ts', 'train-hill-giants.ts'].includes(script);
        if (path === 'control/melee-equipment.ts' || path === 'control/melee-food.ts') return usesMeleeEquipment(script);
        if (path === 'control/combat-projectiles.ts') return ['train-hill-giants.ts', 'quests/temple-of-ikov.ts'].includes(script);
        if (path === 'control/ranged-training-ammo.ts') return script === 'train-hill-giants.ts';
        const guildFishing = task === 'fish-sharks-guild' || task === 'fish-sharks-guild-cook';
        if (path === 'control/tasks/shark-tackle.ts' || path === 'control/tasks/shark-timing.ts') return guildFishing;
        if (path === 'control/tasks/artisan-tools.ts') return guildFishing || artisan.has(script) ||
            script === 'train-skill.ts' || task === 'prince-ali-rescue' || task === 'sheep-shearer';
        if (path === 'control/woodcutting-routes.ts' || path === 'control/tasks/woodcutting-training.ts' ||
            path === 'control/tasks/woodcutting-tick-chop.ts' || path === 'control/fletching-selection.ts') {
            return guildFishing || category === 'Woodcutting' || category === 'Fletching';
        }
        if (faladorSteel.has(script) && [
            'control/dashboard-task-catalog.ts', 'control/mining-routes.ts', 'control/tasks/mine-resources.ts',
            'control/tasks/quests/dwarf-cannon.ts', 'control/tasks/quests/quest-combat.ts',
            'control/tasks/quests/toolkit-quest.ts', 'control/tasks/quests/shared.ts',
        ].includes(path)) return true;
        if (path === 'control/mining-routes.ts') return category === 'Mining' || script === 'smelt-mithril-falador.ts';
        if (path === 'control/fleet-task.ts') return true;
        if (path === 'control/dashboard-task-activity.ts') return true;
        if (path === 'control/dashboard-pickpocket-activity.ts') return usesAdventure(script);
        if (path === 'control/bank-locations.ts') {
            return category === 'Mining' || category === 'Fishing' || category === 'Smithing' || category === 'Runecraft' || artisan.has(script) ||
                usesMeleeEquipment(script) || script === 'quests/dwarf-cannon.ts' || script === 'quests/biohazard.ts';
        }
        if (path === 'control/task-update-safety.ts' || path === 'control/tasks/update-checkpoint.ts') return checkpointScripts.has(script);
        if (path === 'control/dashboard-worker-policy.ts' || path === 'control/dashboard-task-policy.ts') return true;
        if (path === 'control/dashboard-task-catalog.ts') return usesAdventure(script);
        if (path.startsWith('wiki/items/')) return script === 'train-cows.ts' || usesMeleeEquipment(script);
        if (!path.startsWith(taskDirectory)) return /^control\/(?!dashboard-|public-status)[^/]+\.[cm]?[jt]s$/.test(path);

        const changed = path.slice(taskDirectory.length);
        if (changed === script) return true;
        if (changed === 'craft-body-runes.ts' && script === 'craft-air-runes.ts') return true;
        if (changed === 'falador-steel-plan.ts') return faladorSteel.has(script);
        if (changed === 'falador-steel-cannonballs.ts') return faladorSteel.has(script) || dragonScripts.has(script);
        if (changed === 'activity-providers.ts' || changed === 'resolve-activity.ts') return faladorSteel.has(script);
        if (changed === 'quests/dragon-slayer.ts') return dragonScripts.has(script);
        if (changed.startsWith('quests/heroes-quest')) return script === 'quests/heroes-quest.ts';
        if (scripts.has(changed)) return false;
        if (changed === 'chaos-druid-respawns.ts' || changed === 'chaos-druid-tower.ts') return script === 'kill-chaos-druids.ts';
        if (changed === 'bank-stock.ts') {
            return faladorSteel.has(script) || category === 'Woodcutting' || ['mine-resources.ts', 'fish-sharks.ts', 'smelt-mithril-falador.ts'].includes(script);
        }
        if (changed === 'adventure.ts') return usesAdventure(script);
        if (changed === 'mithril-smithing-training.ts') return script === 'smelt-mithril-falador.ts';
        if (changed === 'tutorial.ts') return script === 'pickpocket.ts' || script === 'skip-tutorial.ts';
        if (changed === 'quests/artisan-training.ts') return artisan.has(script);
        if (changed === 'quests/shared.ts') return script.startsWith('quests/') || artisan.has(script);
        if (changed === 'quests/wizards-tower.ts') return ['quests/imp-catcher.ts', 'quests/rune-mysteries.ts', 'quests/demon-slayer.ts'].includes(script);
        if (changed === 'quests/death-plateau-progress.ts') return script === 'quests/death-plateau.ts';
        if (changed === 'quests/troll-stronghold-pass.ts') return script === 'quests/troll-stronghold.ts';
        if (changed === 'gnome-stronghold.ts') return burthorpeQuests.includes(script) || script === 'train-agility-gnome.ts';
        if (changed === 'quests/burthorpe-quest.ts') return burthorpeQuests.includes(script) || script === 'train-agility-gnome.ts';
        if (changed === 'quests/biohazard-supplies.ts') return script === 'quests/biohazard.ts';
        if (changed === 'quests/temple-of-ikov-ranged.ts') return script === 'quests/temple-of-ikov.ts';
        if (changed === 'quests/toolkit-quest.ts') return toolkitQuestScripts.has(script);
        if (changed === 'quests/quest-combat.ts') {
            return questCombat.has(script) || dragonScripts.has(script) || toolkitQuestScripts.has(script) || artisan.has(script);
        }
        if (changed === 'quests/dragon-slayer-return.ts' || changed === 'quests/dragon-slayer-smithing.ts') {
            return dragonScripts.has(script);
        }
        // A new helper may be shared. Treat it as a possible task change until scoped.
        return true;
    });
}
