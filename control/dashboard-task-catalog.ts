import type { ActivityRequirement } from '../sdk/activity-requirements';
import { productionLevels, productionOutput, type Product } from '../sdk/production';
import { baseLevelRange, meleeStylePreference, meleeStylePreferences, meleeTargetSkills, type MeleeLevels, type MeleeStylePreference } from './melee-training';
import { miningResources, miningSelection, miningSiteChoices, miningTrainers, type MiningTask } from './mining-routes';
import { woodcuttingBankItem, woodcuttingSelection, woodcuttingTrees, type WoodcuttingTask } from './woodcutting-routes';
import { fletchingBankItem, fletchingProductName, fletchingProducts, fletchingSelection, fletchingTasks,
    minimumFletchingLevel, type FletchingTask } from './fletching-selection';
import { craftingMethods, type CraftingMethod } from './crafting-selection';
import { hostedBotName } from './hosted-bot';
import { defaultBlockedRangedAmmo, rangedAmmoChoices } from './ranged-training-ammo';
import { bankStockFinishRule, supplyFinishRules, type SupplyFinish } from './dashboard-supply-finish';
import type { bankLocations } from './bank-locations';

export const trainingSkills = ['Hitpoints', 'Thieving', 'Attack', 'Strength', 'Defence', 'Ranged', 'Runecraft', 'Mining', 'Fishing', 'Cooking', 'Agility', 'Fletching', 'Smithing', 'Woodcutting', 'Crafting',
    'Prayer', 'Magic', 'Firemaking', 'Herblore'] as const;
export type TrainingSkill = typeof trainingSkills[number];
export type FinishCondition =
    | (MeleeLevels & { style?: MeleeStylePreference })
    | { type: 'complete' }
    | SupplyFinish
    | { type: 'bank-stock'; quantity: number }
    | { type: 'minutes'; minutes: number }
    | { type: 'level'; skill: TrainingSkill; level: number }
    | { type: 'forever' };

export const finishContract = {
    version: 1,
    maxAlternates: 2,
    conditions: {
        minutes: { label: 'Time spent', evidence: 'credited activity time', unit: 'minutes', baseline: 'step-start',
            minutes: { min: 1, max: 10_080, default: 30 } },
        level: { label: 'Skill level', evidence: 'base level', unit: 'levels', baseline: 'absolute', level: { ...baseLevelRange, default: 40 } },
        'melee-levels': { label: 'Skill level', evidence: 'base levels', unit: 'levels', baseline: 'absolute', level: baseLevelRange,
            defaults: { Attack: 50, Strength: 50, Defence: 50, Hitpoints: 60 } },
        'bank-stock': bankStockFinishRule,
        ...supplyFinishRules,
        forever: { label: 'Until stopped' },
        complete: { label: 'Task complete', evidence: 'activity state' },
    } satisfies Record<FinishCondition['type'], { label: string } & Record<string, unknown>>,
} as const;

export type Finish = FinishCondition & { version?: typeof finishContract.version; anyOf?: FinishCondition[] };

export type Requirement = ActivityRequirement<TrainingSkill>;
export type PrerequisiteProvider = 'mining' | 'smithing' | 'dwarf-cannon' | 'druidic-ritual' | 'rune-mysteries' | 'priest-in-peril' | 'death-plateau' | 'troll-stronghold' | 'skill';

type CheckboxOption = 'banking' | 'stunAlchemy' | 'coordinatePockets' | 'finishOnEssenceExhausted' | 'arravBlackArm' | 'rangedTraining' | 'tickManipulation';
type ActivityOption = { id: CheckboxOption; type: 'checkbox'; label: string }
    | { id: 'arravPartner'; type: 'player'; label: string }
    | { id: 'meleeStyle'; type: 'choice'; label: string; choices: readonly MeleeStylePreference[] }
    | { id: 'miningSite'; type: 'choice'; label: string; choices: readonly string[] }
    | { id: 'blockedRangedAmmo' | 'allowedRangedAmmo'; type: 'multiple'; label: string;
        choices: readonly { value: string; label: string }[]; defaults: readonly string[] };
export type ActivityOptions = Partial<Record<CheckboxOption, true>> & {
    /** Derived for an inserted trainer only. Never read from saved user settings. */
    trainingLevel?: number;
    /** Controller-owned continuation of an interrupted food reserve order. */
    pendingFoodReserve?: number;
    smithingGoal?: { level: number; reserveIron: number };
    arravPartner?: string; meleeStyle?: MeleeStylePreference; miningSite?: string; blockedRangedAmmo?: string[]; allowedRangedAmmo?: string[];
};
export type ActivitySettingsContract = {
    settingsVersion?: number;
    /** Each migration preserves behavior when moving from its key to the next settings version. */
    settingsMigrations?: Readonly<Record<number, (savedOptions: unknown) => unknown>>;
};

export const initialSettingsVersion = 1;
export const princeAliMinHitpoints = 20;

const pocketTechniques = [
    { id: 'coordinatePockets', type: 'checkbox', label: 'Coordinate positions with nearby pickpocketers' },
    { id: 'stunAlchemy', type: 'checkbox', label: 'High Alch strung yew longbows during stuns (55 Magic)' },
] satisfies readonly ActivityOption[];

const pickpocketOptions = [
    { id: 'banking', type: 'checkbox', label: 'Bank loot and restock food' },
    ...pocketTechniques,
] satisfies readonly ActivityOption[];

const tickManipulationOptions = [
    { id: 'tickManipulation', type: 'checkbox', label: 'Use tick manipulation when chopping' },
] satisfies readonly ActivityOption[];

const meleeStyleOption = { id: 'meleeStyle', type: 'choice', label: 'Melee style', choices: meleeStylePreferences } satisfies ActivityOption;

type Activity = ActivitySettingsContract & {
    label: string;
    category: 'Quests' | 'Combat' | 'Thieving' | 'Runecraft' | 'Mining' | 'Fishing' | 'Smithing' | 'Agility' | 'Woodcutting' | 'Crafting' | 'Fletching' | 'Firemaking' | 'Herblore' | 'Setup' | 'Legacy';
    usage: 'once' | 'repeatable';
    script: string;
    selectors?: readonly { label: string; value: string }[];
    bankStockItem?: string;
    bankStockIds?: readonly number[];
    finishModes?: readonly Finish['type'][];
    defaultFinish?: Finish['type'];
    finishAt?: 'gnome-lap-start' | { bank: keyof typeof bankLocations; depositOutput?: true }
        | { bank?: keyof typeof bankLocations; depositItemIds: readonly number[] };
    requirements?: Requirement[];
    production?: Product;
    trains?: readonly TrainingSkill[];
    prerequisiteTraining?: false;
    /** Also executable at a bank checkpoint without starting a Fleet Desk task. */
    provider?: PrerequisiteProvider;
    minimumFinishLevel?: number;
    journal?: number;
    verification?: 'unverified' | 'lockstep-verified' | 'verified';
    options?: readonly ActivityOption[];
};

const level = (skill: TrainingSkill, minimum: number): Requirement => ({ type: 'level', skill, level: minimum });

function pickpocket(target: string, ...requirements: Requirement[]): Activity {
    return {
        label: `Pickpocket ${target}`, category: 'Thieving', usage: 'repeatable', script: 'pickpocket.ts', provider: 'skill',
        trains: ['Thieving'], options: pickpocketOptions, selectors: [{ label: 'Target', value: target }],
        finishModes: ['minutes', 'level', 'shark-stock-low', 'forever'],
        ...(requirements.length > 0 && { requirements }),
    };
}

function sharkFishing(label: string, location: 'Catherby' | 'Fishing Guild', cook: boolean): Activity {
    const requirements: Requirement[] = [];
    if (location === 'Fishing Guild') {
        requirements.push(level('Fishing', 68));
        if (cook) requirements.push(level('Cooking', 10));
    }
    return {
        label, category: 'Fishing', usage: 'repeatable', script: 'fish-sharks.ts', provider: 'skill',
        trains: cook ? ['Fishing', 'Cooking'] : ['Fishing'],
        bankStockItem: cook ? 'cooked sharks' : 'raw sharks',
        bankStockIds: [cook ? 385 : 383],
        selectors: [{ label: 'Location', value: location }, { label: 'Catch handling', value: cook ? 'Cook' : 'Keep raw' }],
        ...(requirements.length > 0 && { requirements }),
    };
}

const ores = new Set(['copper', 'tin', 'iron', 'silver', 'gold', 'mithril', 'adamantite']);
const miningTasks = Object.keys(miningResources).flatMap(resource =>
    (['bank', 'power'] as const).map(mode => `mine-${resource}-${mode}` as MiningTask));
const miningActivities = Object.fromEntries<Activity>(miningTasks.map(id => {
    const { resource, mode } = miningSelection(id);
    const { label: name, level: minimum } = miningResources[resource];
    return [id, {
        label: mode === 'bank' ? `Mine and bank ${name.toLowerCase()}` : `Powermine ${name.toLowerCase()}`,
        category: 'Mining', usage: 'repeatable', script: 'mine-resources.ts', trains: ['Mining'],
        ...(minimum > 1 && { requirements: [level('Mining', minimum)] }),
        ...(miningTrainers.includes(id) ? { provider: 'mining' as const } : { prerequisiteTraining: false as const }),
        selectors: [{ label: 'Resource', value: name }, { label: 'Method', value: mode === 'bank' ? 'Bank the yield' : 'Powermine' }],
        options: [{ id: 'miningSite', type: 'choice', label: 'Mining site', choices: ['Automatic', ...miningSiteChoices(resource)] }],
        ...(mode === 'bank' && { bankStockItem: ores.has(resource) ? `${resource} ore` : name.toLowerCase(),
            bankStockIds: miningResources[resource].items }),
        ...(id === 'mine-iron-bank' && { defaultFinish: 'bank-stock' }),
    } satisfies Activity];
})) as Record<MiningTask, Activity>;

const woodcuttingTasks: WoodcuttingTask[] = [
    'train-woodcutting-drop',
    ...Object.keys(woodcuttingTrees).flatMap(tree =>
        (['bank', 'drop'] as const).map(mode => `chop-${tree}-${mode}` as WoodcuttingTask)),
];

function woodcuttingActivity(task: WoodcuttingTask | 'train-woodcutting'): Activity {
    const selection = woodcuttingSelection(task);
    const { tree, mode } = selection;
    const settings = tree === 'auto' ? undefined : woodcuttingTrees[tree];
    const stock = woodcuttingBankItem(selection);
    const method = mode === 'bank' ? 'Chop and bank' : 'Chop and drop';
    const label = task === 'train-woodcutting' ? 'Train Woodcutting'
        : settings ? `${method} ${settings.label.toLowerCase()} logs` : 'Train Woodcutting and drop logs';
    return {
        label, category: 'Woodcutting', usage: 'repeatable', script: 'train-artisan.ts',
        trains: ['Woodcutting'], finishModes: ['level', 'minutes', ...(stock ? ['bank-stock'] as const : []), 'forever'],
        ...(stock && { bankStockItem: stock.name, bankStockIds: [stock.id] }),
        options: tickManipulationOptions,
        selectors: [{ label: 'Tree', value: settings?.label ?? 'Automatic' }, { label: 'Method', value: method }],
        ...(settings && settings.level > 1 && {
            requirements: [level('Woodcutting', settings.level)], minimumFinishLevel: settings.level + 1,
        }),
        ...(task === 'train-woodcutting' ? { provider: 'skill' } : { prerequisiteTraining: false }),
    };
}

const woodcuttingActivities = Object.fromEntries(woodcuttingTasks.map(task => [task, woodcuttingActivity(task)])) as
    Record<WoodcuttingTask, Activity>;

function fletchingActivity(task: FletchingTask | 'train-fletching'): Activity {
    const automatic = task === 'train-fletching';
    const selection = fletchingSelection(task);
    const { tree, product, mode } = selection;
    const minimum = minimumFletchingLevel(selection);
    const logs = tree === 'auto' ? 'Automatic' : woodcuttingTrees[tree].label;
    const result = product === 'auto' ? 'Automatic' : fletchingProducts[product].label;
    const method = mode === 'bank' ? 'Fletch and bank' : 'Fletch and drop';
    const stock = fletchingBankItem(selection);
    const output = fletchingProductName(selection) ?? `${logs.toLowerCase()} logs`;
    return {
        label: automatic ? 'Train Fletching' : tree === 'auto' ? 'Train Fletching and drop products' : `${method} ${output}`,
        category: 'Fletching', usage: 'repeatable', script: 'train-artisan.ts',
        trains: ['Fletching'], finishModes: ['level', 'minutes', ...(stock ? ['bank-stock'] as const : []), 'forever'],
        ...(stock && { bankStockItem: stock.name, bankStockIds: [stock.id] }),
        options: tickManipulationOptions,
        selectors: [{ label: 'Logs', value: logs }, { label: 'Product', value: result }, { label: 'Method', value: method }],
        ...(minimum > 1 && { requirements: [level('Fletching', minimum)], minimumFinishLevel: minimum + 1 }),
        ...(automatic ? { provider: 'skill' } : { prerequisiteTraining: false }),
    };
}

const fletchingActivities = Object.fromEntries(fletchingTasks.map(task => [task, fletchingActivity(task)])) as
    Record<FletchingTask, Activity>;

function craftingActivity(method?: CraftingMethod): Activity {
    const selected = method && craftingMethods[method];
    return {
        label: selected ? `${selected.label} and bank` : 'Train Crafting',
        category: 'Crafting', usage: 'repeatable', script: 'train-artisan.ts', trains: ['Crafting'],
        selectors: [{ label: 'Method', value: selected ? selected.label : 'Automatic' }],
        finishModes: ['level', 'minutes', ...(selected ? ['bank-stock'] as const : []), 'forever'],
        ...(selected ? { bankStockItem: selected.item.name, bankStockIds: [selected.item.id], prerequisiteTraining: false }
            : { provider: 'skill' }),
        ...(selected && selected.level > 1 && { requirements: [level('Crafting', selected.level)], minimumFinishLevel: selected.level + 1 }),
    };
}

function skillTrainer(skill: 'Prayer' | 'Magic' | 'Herblore' | 'Firemaking', label: string): Activity {
    return {
        label, category: skill === 'Firemaking' || skill === 'Herblore' ? skill : 'Combat',
        usage: 'repeatable', script: 'train-skill.ts', provider: 'skill', verification: 'unverified',
        trains: [skill], finishModes: ['level'],
        ...(skill === 'Herblore' && { requirements: [{ type: 'quest', task: 'druidic-ritual' }] }),
    };
}

export const activityCatalog = {
    'train-prayer': skillTrainer('Prayer', 'Train Prayer by burying bones'),
    'train-magic': skillTrainer('Magic', 'Train Magic automatically'),
    'high-alch-yew-longbows': {
        label: 'High Alchemy — yew longbows', category: 'Combat', usage: 'repeatable',
        script: 'high-alch-yew-longbows.ts', trains: ['Magic'], prerequisiteTraining: false,
        finishModes: ['alch-supplies-exhausted'], defaultFinish: 'alch-supplies-exhausted',
        verification: 'unverified',
    },
    'train-firemaking': skillTrainer('Firemaking', 'Train Firemaking with logs'),
    'train-herblore': skillTrainer('Herblore', 'Train Herblore with guam'),
    barrows: {
        label: 'Barrows — all six brothers and maximum reward potential', category: 'Combat',
        usage: 'repeatable', script: 'barrows.ts', verification: 'unverified',
        finishModes: ['complete'], defaultFinish: 'complete',
        requirements: [{ type: 'quest', task: 'priest-in-peril' }, level('Prayer', 43), level('Magic', 25)],
        finishAt: { bank: 'east', depositOutput: true },
    },
    'yanille-lockpicks': {
        label: 'Collect and bank lockpicks in Yanille', category: 'Agility',
        usage: 'repeatable', script: 'yanille-lockpicks.ts', verification: 'unverified',
        bankStockItem: 'lockpicks', bankStockIds: [1523], finishModes: ['bank-stock'],
        finishAt: { bank: 'yanille', depositOutput: true },
    },
    'inspect-slayer-assignment': {
        label: 'Inspect Slayer assignment', category: 'Setup', usage: 'once', script: 'inspect-slayer-assignment.ts',
    },
    'chaeldar-assignment': {
        label: 'Get Chaeldar Slayer assignment', category: 'Setup', usage: 'once', script: 'chaeldar-assignment.ts',
    },
    'lost-city': {
        label: 'Lost City', category: 'Quests', usage: 'once', script: 'quests/lost-city.ts', journal: 7367,
        verification: 'unverified',
    },
    'dragon-maze-recovery': {
        label: 'Check Melzar’s Maze for dropped items', category: 'Setup', usage: 'once',
        script: 'quests/dragon-maze-recovery.ts',
    },
    'heroes-quest': {
        label: 'Heroes’ Quest', category: 'Quests', usage: 'once', script: 'quests/heroes-quest.ts', journal: 7363,
        verification: 'unverified',
        options: [
            { id: 'arravBlackArm', type: 'checkbox', label: 'Join the Black Arm Gang for Shield of Arrav' },
            { id: 'arravPartner', type: 'player', label: 'Opposite-gang partner' },
        ],
        requirements: [
            { type: 'quest', task: 'shield-of-arrav' }, { type: 'quest', task: 'lost-city' },
            { type: 'quest', task: 'merlins-crystal' }, { type: 'quest', task: 'dragon-slayer' },
        ],
    },
    'dragon-slayer': {
        label: 'Dragon Slayer', category: 'Quests', usage: 'once', script: 'quests/dragon-slayer.ts', journal: 7383,
        verification: 'unverified',
    },
    'sheep-shearer': {
        label: 'Sheep Shearer', category: 'Quests', usage: 'once', script: 'quests/sheep-shearer.ts', journal: 7344,
        verification: 'unverified',
    },
    'romeo-and-juliet': {
        label: 'Romeo & Juliet', category: 'Quests', usage: 'once', script: 'quests/romeo-and-juliet.ts', journal: 7343,
        verification: 'unverified',
    },
    'vampire-slayer': {
        label: 'Vampire Slayer', category: 'Quests', usage: 'once', script: 'quests/vampire-slayer.ts', journal: 7347,
        verification: 'unverified',
    },
    'ernest-the-chicken': {
        label: 'Ernest the Chicken', category: 'Quests', usage: 'once', script: 'quests/ernest-the-chicken.ts', journal: 7339,
        verification: 'unverified',
    },
    'goblin-diplomacy': {
        label: 'Goblin Diplomacy', category: 'Quests', usage: 'once', script: 'quests/goblin-diplomacy.ts', journal: 7338,
        verification: 'unverified',
    },
    'druidic-ritual': {
        label: 'Druidic Ritual', category: 'Quests', usage: 'once', script: 'quests/druidic-ritual.ts', provider: 'druidic-ritual', journal: 7355,
        verification: 'unverified',
    },
    'dwarf-cannon': {
        label: 'Dwarf Cannon', category: 'Quests', usage: 'once', script: 'quests/dwarf-cannon.ts', journal: 7356, provider: 'dwarf-cannon',
        verification: 'unverified',
    },
    'witchs-house': {
        label: 'Witch’s House', category: 'Quests', usage: 'once', script: 'quests/witchs-house.ts', journal: 7351,
        verification: 'unverified',
    },
    'black-knights-fortress': {
        label: 'Black Knight’s Fortress', category: 'Quests', usage: 'once', script: 'quests/black-knights-fortress.ts', journal: 7332,
        verification: 'unverified',
    },
    'dorics-quest': {
        label: 'Doric’s Quest', category: 'Quests', usage: 'once', script: 'quests/dorics-quest.ts', journal: 7336,
        verification: 'lockstep-verified',
    },
    'cooks-assistant': {
        label: 'Cook’s Assistant', category: 'Quests', usage: 'once', script: 'quests/cooks-assistant.ts', journal: 7333,
        verification: 'unverified',
    },
    'restless-ghost': {
        label: 'The Restless Ghost', category: 'Quests', usage: 'once', script: 'quests/restless-ghost.ts', journal: 7337,
        verification: 'unverified',
    },
    'imp-catcher': {
        label: 'Imp Catcher', category: 'Quests', usage: 'once', script: 'quests/imp-catcher.ts', journal: 7340,
        verification: 'unverified',
    },
    'rune-mysteries': {
        label: 'Rune Mysteries', category: 'Quests', usage: 'once', script: 'quests/rune-mysteries.ts', provider: 'rune-mysteries', journal: 7335,
        verification: 'unverified',
    },
    'witchs-potion': {
        label: 'Witch’s Potion', category: 'Quests', usage: 'once', script: 'quests/witchs-potion.ts', journal: 7348,
        verification: 'unverified',
    },
    'demon-slayer': {
        label: 'Demon Slayer', category: 'Quests', usage: 'once', script: 'quests/demon-slayer.ts', journal: 7334,
        verification: 'unverified',
    },
    'knights-sword': {
        label: 'The Knight’s Sword', category: 'Quests', usage: 'once', script: 'quests/knights-sword.ts', journal: 7346,
        requirements: [level('Mining', 10)], verification: 'unverified',
    },
    'pirates-treasure': {
        label: 'Pirate’s Treasure', category: 'Quests', usage: 'once', script: 'quests/pirates-treasure.ts', journal: 7341,
        verification: 'unverified',
    },
    'prince-ali-rescue': {
        label: 'Prince Ali Rescue', category: 'Quests', usage: 'once', script: 'quests/prince-ali-rescue.ts', journal: 7342,
        requirements: [level('Hitpoints', princeAliMinHitpoints)], verification: 'unverified',
    },
    'shield-of-arrav': {
        label: 'Shield of Arrav', category: 'Quests', usage: 'once', script: 'quests/shield-of-arrav.ts', journal: 7345,
        verification: 'unverified',
        options: [
            { id: 'arravBlackArm', type: 'checkbox', label: 'Join the Black Arm Gang' },
            { id: 'arravPartner', type: 'player', label: 'Partner bot' },
        ],
    },
    'plague-city': {
        label: 'Plague City', category: 'Quests', usage: 'once', script: 'quests/plague-city.ts', journal: 7372,
        verification: 'unverified',
    },
    'biohazard': {
        label: 'Biohazard', category: 'Quests', usage: 'once', script: 'quests/biohazard.ts', journal: 7352,
        verification: 'unverified', requirements: [{ type: 'quest', task: 'plague-city' }],
    },
    'underground-pass': {
        label: 'Underground Pass', category: 'Quests', usage: 'once', script: 'quests/underground-pass.ts', journal: 9927,
        verification: 'unverified',
        requirements: [
            { type: 'quest', task: 'biohazard' }, level('Ranged', 25), level('Thieving', 50),
            level('Attack', 40), level('Strength', 40), level('Defence', 40), level('Hitpoints', 40),
        ],
    },
    'regicide': {
        label: 'Regicide', category: 'Quests', usage: 'once', script: 'quests/regicide.ts', journal: 8576,
        verification: 'unverified',
        requirements: [
            { type: 'quest', task: 'underground-pass' }, level('Agility', 56), level('Crafting', 10),
            level('Ranged', 25), level('Thieving', 50),
            level('Attack', 40), level('Strength', 40), level('Defence', 40), level('Hitpoints', 40),
        ],
    },
    'death-plateau': {
        label: 'Death Plateau', category: 'Quests', usage: 'once', script: 'quests/death-plateau.ts', provider: 'death-plateau', journal: 8438,
        verification: 'lockstep-verified',
    },
    'priest-in-peril': {
        label: 'Priest in Peril', category: 'Quests', usage: 'once', script: 'quests/priest-in-peril.ts', provider: 'priest-in-peril', journal: 8115,
        verification: 'lockstep-verified',
    },
    'the-dig-site': {
        label: 'The Dig Site', category: 'Quests', usage: 'once', script: 'quests/the-dig-site.ts', journal: 7354,
        verification: 'lockstep-verified', requirements: [level('Agility', 10), level('Herblore', 10), level('Thieving', 25)],
    },
    'waterfall-quest': {
        label: 'Waterfall Quest', category: 'Quests', usage: 'once', script: 'quests/waterfall-quest.ts', journal: 7350,
        verification: 'lockstep-verified',
    },
    'tourist-trap': {
        label: 'Tourist Trap', category: 'Quests', usage: 'once', script: 'quests/tourist-trap.ts', journal: 7379,
        verification: 'lockstep-verified', requirements: [level('Fletching', 10), level('Smithing', 20)],
    },
    'temple-of-ikov': {
        label: 'Temple of Ikov', category: 'Quests', usage: 'once', script: 'quests/temple-of-ikov.ts', journal: 7378,
        verification: 'lockstep-verified', requirements: [level('Thieving', 42), level('Ranged', 1), level('Hitpoints', 20)],
    },
    'troll-stronghold': {
        label: 'Troll Stronghold', category: 'Quests', usage: 'once', script: 'quests/troll-stronghold.ts', provider: 'troll-stronghold', journal: 191,
        verification: 'lockstep-verified', requirements: [{ type: 'quest', task: 'death-plateau' }, level('Agility', 15)],
    },
    'merlins-crystal': {
        label: 'Merlin’s Crystal', category: 'Quests', usage: 'once', script: 'quests/merlins-crystal.ts', journal: 7368,
        verification: 'unverified',
    },
    'train-woodcutting': woodcuttingActivity('train-woodcutting'),
    ...woodcuttingActivities,
    'train-fletching': fletchingActivity('train-fletching'),
    ...fletchingActivities,
    'train-crafting': craftingActivity(),
    'spin-wool-bank': craftingActivity('spin-wool-bank'),
    'spin-flax-bank': craftingActivity('spin-flax-bank'),
    'train-agility-gnome': {
        label: 'Train Agility at Gnome Stronghold', category: 'Agility', usage: 'repeatable', script: 'train-agility-gnome.ts', provider: 'skill',
        trains: ['Agility'], finishModes: ['level', 'minutes', 'forever'],
        finishAt: 'gnome-lap-start',
    },
    'train-hitpoints': {
        label: 'Train Hitpoints', category: 'Combat', usage: 'repeatable', script: 'train-hitpoints.ts', provider: 'skill', trains: ['Hitpoints'],
    },
    'train-cows': {
        label: 'Train melee on cows', category: 'Combat', usage: 'repeatable', script: 'train-cows.ts', provider: 'skill',
        finishModes: ['minutes', 'level', 'melee-levels', 'forever'],
        requirements: [level('Hitpoints', 15)], trains: ['Attack', 'Strength', 'Defence'],
        options: [meleeStyleOption],
    },
    'train-hill-giants': {
        label: 'Train combat on Hill Giants', category: 'Combat', usage: 'repeatable', script: 'train-hill-giants.ts', provider: 'skill',
        finishModes: ['minutes', 'level', 'melee-levels', 'forever'],
        requirements: [level('Hitpoints', 15)], trains: ['Attack', 'Strength', 'Defence', 'Ranged'],
        options: [
            meleeStyleOption,
            { id: 'rangedTraining', type: 'checkbox', label: 'Use Ranged for timed or indefinite training' },
            { id: 'blockedRangedAmmo', type: 'multiple', label: 'Blocked ammo', choices: rangedAmmoChoices, defaults: defaultBlockedRangedAmmo },
            { id: 'allowedRangedAmmo', type: 'multiple', label: 'Allowed ammo', choices: rangedAmmoChoices, defaults: [] },
        ],
    },
    'kill-chaos-druids': {
        label: 'Kill Chaos druids in Ardougne', category: 'Combat', usage: 'repeatable', script: 'kill-chaos-druids.ts', provider: 'skill',
        finishModes: ['minutes', 'level', 'melee-levels', 'forever'],
        requirements: [level('Thieving', 46)], trains: ['Attack', 'Strength', 'Defence'], options: [meleeStyleOption],
    },
    'pickpocket-men': pickpocket('Men'),
    'pickpocket-guards': pickpocket('Guards', level('Thieving', 40)),
    'pickpocket-knights': pickpocket('Ardougne Knights', level('Thieving', 55)),
    'pickpocket-paladins': pickpocket('Paladins', level('Thieving', 70)),
    'pickpocket-heroes': pickpocket('Heroes', level('Thieving', 80), level('Hitpoints', 80)),
    'craft-body-runes': {
        label: 'Craft Body runes', category: 'Runecraft', usage: 'repeatable', script: 'craft-body-runes.ts', provider: 'skill', trains: ['Runecraft'],
        finishModes: ['minutes', 'level', 'essence-exhausted', 'forever'],
        finishAt: { depositItemIds: [556, 559] },
        options: [{ id: 'finishOnEssenceExhausted', type: 'checkbox', label: 'Also finish when rune essence runs out' }],
    },
    'craft-air-runes': {
        label: 'Craft Air runes via Falador East Bank', category: 'Runecraft', usage: 'repeatable', script: 'craft-air-runes.ts',
        trains: ['Runecraft'], prerequisiteTraining: false, verification: 'unverified',
        finishModes: ['minutes', 'level', 'essence-exhausted', 'forever'],
        finishAt: { bank: 'falador', depositItemIds: [556] },
        options: [{ id: 'finishOnEssenceExhausted', type: 'checkbox', label: 'Also finish when rune essence runs out' }],
    },
    'craft-law-runes': {
        label: 'Craft Law runes on Entrana', category: 'Runecraft', usage: 'repeatable', script: 'craft-law-runes.ts',
        trains: ['Runecraft'], prerequisiteTraining: false,
        requirements: [level('Runecraft', 54)], minimumFinishLevel: 55, finishModes: ['essence-exhausted', 'minutes', 'level', 'forever'],
        finishAt: { bank: 'draynor', depositItemIds: [563] },
    },
    ...miningActivities,
    'train-smithing': {
        label: 'Train Smithing', category: 'Setup', usage: 'repeatable', script: 'train-artisan.ts',
        trains: ['Smithing'], provider: 'smithing', finishModes: ['level'], verification: 'unverified',
    },
    'smelt-steel-falador': {
        label: 'Smelt steel bars in Falador', category: 'Smithing', usage: 'repeatable',
        script: 'smelt-steel-falador.ts', production: 'steel', bankStockItem: 'steel bars', bankStockIds: [productionOutput.steel],
        trains: ['Smithing'], prerequisiteTraining: false, finishModes: ['bank-stock'],
        requirements: [level('Smithing', productionLevels.steel)], verification: 'unverified',
        finishAt: { bank: 'falador', depositOutput: true },
    },
    'make-cannonballs-falador': {
        label: 'Make cannonballs in Falador', category: 'Smithing', usage: 'repeatable',
        script: 'make-cannonballs-falador.ts', production: 'cannonballs', bankStockItem: 'cannonballs', bankStockIds: [productionOutput.cannonballs],
        trains: ['Smithing'], prerequisiteTraining: false, finishModes: ['bank-stock'],
        requirements: [level('Smithing', productionLevels.cannonballs)], verification: 'unverified',
        finishAt: { bank: 'falador', depositOutput: true },
    },
    'smelt-mithril-falador': {
        label: 'Smelt mithril bars in Falador', category: 'Smithing', usage: 'repeatable',
        script: 'smelt-mithril-falador.ts', bankStockItem: 'mithril bars', bankStockIds: [2359],
        trains: ['Smithing'], prerequisiteTraining: false, minimumFinishLevel: 50, finishModes: ['bank-stock', 'minutes', 'level', 'forever'],
        finishAt: { bank: 'falador', depositOutput: true },
    },
    'fish-sharks': sharkFishing('Fish sharks', 'Catherby', false),
    'fish-sharks-cook': sharkFishing('Fish sharks and cook them', 'Catherby', true),
    'fish-sharks-guild': sharkFishing('Fish sharks at the Fishing Guild', 'Fishing Guild', false),
    'fish-sharks-guild-cook': sharkFishing('Fish and cook sharks at the Fishing Guild', 'Fishing Guild', true),
    'skip-tutorial': { label: 'Skip Tutorial Island', category: 'Setup', usage: 'once', script: 'skip-tutorial.ts' },
    'train-hp-pickpocket': {
        label: 'Train Hitpoints, then pickpocket', category: 'Legacy', usage: 'repeatable', script: 'train-hp-pickpocket.ts', options: pocketTechniques,
    },
} satisfies Record<string, Activity>;

export type ActivityId = keyof typeof activityCatalog;
export const isActivity = (id: unknown): id is ActivityId => typeof id === 'string' && Object.hasOwn(activityCatalog, id);
export const activity = (id: ActivityId): Activity => activityCatalog[id];
export const activityIds = Object.keys(activityCatalog) as ActivityId[];

export function activityOptionsFor(task: ActivityId, values?: Readonly<Record<string, unknown>>): ActivityOptions | undefined {
    const enabled: ActivityOptions = {};
    for (const option of activity(task).options ?? []) {
        const value = values?.[option.id];
        if (option.type === 'checkbox' && value === true) enabled[option.id] = true;
        if (option.type === 'player' && typeof value === 'string' && hostedBotName.test(value.trim())) enabled[option.id] = value.trim();
        if (option.type === 'choice') {
            if (option.id === 'meleeStyle') {
                const choice = meleeStylePreference(value);
                if (choice) enabled.meleeStyle = choice;
            } else if (typeof value === 'string' && value !== 'Automatic' && option.choices.includes(value)) {
                enabled.miningSite = value;
            }
        }
        if (option.type === 'multiple' && Array.isArray(value)) {
            enabled[option.id] = option.choices.filter(choice => value.includes(choice.value)).map(choice => choice.value);
        }
    }
    return Object.keys(enabled).length ? enabled : undefined;
}

export function parseActivityOptions(task: ActivityId, value: unknown): ActivityOptions | undefined {
    if (value === undefined) return undefined;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid activity options.');
    const values = value as Record<string, unknown>;
    const options = activity(task).options;
    for (const [id, enabled] of Object.entries(values)) {
        const option = options?.find(entry => entry.id === id);
        if (!option) throw new Error(`Choose a valid option for this activity. "${id}" is unavailable.`);
        const valid = option.type === 'multiple'
            ? Array.isArray(enabled) && enabled.length <= option.choices.length &&
                (option.id !== 'allowedRangedAmmo' || enabled.length > 0) &&
                enabled.every(value => option.choices.some(choice => choice.value === value))
            : option.type === 'choice' ? option.choices.some(choice => enabled === choice)
            : option.type === 'player' ? typeof enabled === 'string' && hostedBotName.test(enabled.trim()) : typeof enabled === 'boolean';
        if (!valid) {
            throw new Error(`Choose a valid option value for "${id}".`);
        }
    }
    return activityOptionsFor(task, values);
}

export function finishModesFor(meta: Activity): readonly Finish['type'][] {
    if (meta.finishModes) return meta.finishModes;
    if (meta.usage === 'once') return ['complete'];
    const modes: Finish['type'][] = ['minutes'];
    if (meta.trains?.length) modes.push('level');
    if (meta.bankStockItem) modes.push('bank-stock');
    modes.push('forever');
    return modes;
}

export const planCatalog = activityIds.flatMap(id => {
    const entry = activity(id);
    if (entry.category === 'Legacy' || entry.category === 'Setup') return [];
    const { script, settingsMigrations, prerequisiteTraining, provider, production, ...meta } = entry;
    const finishModes = finishModesFor(entry);
    const selectors = meta.selectors ?? (meta.category === 'Quests' ? [{ label: 'Quest', value: meta.label }]
        : meta.category === 'Combat' ? [{ label: 'Training activity', value: meta.label }] : []);
    return [{
        id, ...meta, selectors, finishModes, defaultFinish: meta.defaultFinish ?? finishModes[0],
        ...(finishModes.includes('melee-levels') && { meleeTraining: { skills: meleeTargetSkills, styles: meleeStylePreferences } }),
        settingsVersion: meta.settingsVersion ?? initialSettingsVersion,
        // Older dashboard versions interpret this field as a mandatory bank target.
        ...(finishModes.length === 1 && finishModes[0] === 'bank-stock' && { stockTargetItem: meta.bankStockItem }),
    }];
});

export function onTutorial(x: number, z: number) {
    return (x >= 3053 && x <= 3156 && z >= 3056 && z <= 3136) ||
        (x >= 3072 && x <= 3118 && z >= 9492 && z <= 9535);
}

export function inTutorialDestination(x: number, z: number, plane: number) {
    return plane === 0 && x >= 3200 && x <= 3255 && z >= 3190 && z <= 3250;
}
