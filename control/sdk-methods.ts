import { readFileSync } from 'node:fs';
import type { BotSDK } from '../sdk/index';
import type { BotActions } from '../sdk/actions';

// This table is the entire remote capability boundary. Never look up a
// caller-supplied property on the live SDK or return a live host reference.
type Client = { sdk: BotSDK; bot: BotActions };
type Method = `sdk.${keyof BotSDK}` | `bot.${keyof BotActions}`;
const methods = {
    'sdk.getState': [], 'sdk.getStateAge': [], 'sdk.getSkills': [],
    'sdk.getSkill': ['text'], 'sdk.getSkillXp': ['text'],
    'sdk.getInventory': [], 'sdk.getInventoryItem': ['slot'],
    'sdk.findInventoryItem': ['text'], 'sdk.countInventoryItems': ['text'],
    'sdk.getEquipment': [], 'sdk.getEquipmentItem': ['slot'], 'sdk.findEquipmentItem': ['text'],
    'sdk.isBankOpen': [], 'sdk.getBankItems': [], 'sdk.getBankItem': ['slot'], 'sdk.findBankItem': ['text'],
    'sdk.getNearbyNpcs': [], 'sdk.getNearbyNpc': ['slot'], 'sdk.getNearbyPlayers': [],
    'sdk.getNearbyLocs': [], 'sdk.getGroundItems': [], 'sdk.findNearbyLoc': ['text'],
    'sdk.findNearbyNpc': ['text'], 'sdk.findGroundItem': ['text'],
    'sdk.getDialog': [], 'sdk.getPrayerState': [], 'sdk.getActivePrayers': [],
    'sdk.getTradeState': [], 'sdk.getGEState': [], 'sdk.getChat': [],
    'sdk.waitForTicks': ['ticks?'], 'sdk.waitForStateUpdate': [],
    'bot.openBank': ['timeout?'], 'bot.closeBank': ['timeout?'],
    'bot.withdrawItem': ['bankItem', 'amount?', 'noteOptions?'],
    'bot.depositItem': ['inventoryItem', 'amount?'],
    'bot.walkTo': ['coordinate', 'coordinate', 'tolerance?'],
    'bot.travelTo': ['tile'], 'bot.openDoor': ['text?'], 'bot.closeInterface': [],
    'bot.waitForIdle': ['timeout?'], 'bot.waitForInventoryItem': ['text', 'timeout?'],
    'bot.equipItem': ['inventoryItem'], 'bot.unequipItem': ['text'], 'bot.eatFood': ['inventoryItem?'],
    'bot.activatePrayer': ['text'], 'bot.deactivatePrayer': ['text'], 'bot.deactivateAllPrayers': [],
    'bot.talkTo': ['text'], 'bot.interactNpc': ['text', 'option?'], 'bot.interactLoc': ['text', 'option?'],
    'bot.chopTree': ['text?'], 'bot.mineRock': ['text?'], 'bot.pickpocketNpc': ['text'],
    'bot.burnLogs': ['inventoryItem?'], 'bot.pickupItem': ['text'],
} satisfies Partial<Record<Method, string[]>>;
export const catalog = new Map<string, string[]>(Object.entries(methods));
// Keep return types tied to the generated SDK reference. The remote input
// schema is deliberately narrower than the local TypeScript signatures.
const returns = new Map<string, string>();
let group = '';
for (const line of readFileSync(new URL('../sdk/API.md', import.meta.url), 'utf8').split('\n')) {
    if (line.startsWith('## ')) group = line.startsWith('## BotSDK ') ? 'sdk' : line.startsWith('## BotActions ') ? 'bot' : '';
    const match = /^\| `(?:async )?(\w+)\(.*\): ([^`]+)` \|/.exec(line);
    if (group && match) returns.set(group + '.' + match[1], match[2]!.replaceAll('\\|', '|'));
}
export const describeMethod = (name: string) => ({ args: catalog.get(name), returns: returns.get(name) });
const integer = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const label = (s: unknown) => typeof s === 'string' && s.trim().length > 0 && s.length <= 128;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function argument(sdk: BotSDK, type: string, value: unknown): unknown {
    if (type.endsWith('?') && value === undefined) return undefined;
    switch (type.replace(/\?$/, '')) {
        case 'text': if (label(value)) return value; break;
        case 'slot': if (integer(value, 0, 65535)) return value; break;
        case 'coordinate': if (integer(value, 0, 16383)) return value; break;
        case 'tolerance': if (integer(value, 0, 32)) return value; break;
        case 'timeout': if (integer(value, 1, 60000)) return value; break;
        case 'ticks': if (integer(value, 1, 100)) return value; break;
        case 'option': if (integer(value, 1, 5) || label(value)) return value; break;
        case 'amount': if (value === -1 || integer(value, 1, 2147483647)) return value; break;
        case 'noteOptions':
            if (record(value) && typeof value.asNote === 'boolean') return { asNote: value.asNote };
            break;
        case 'tile':
            if (record(value) && integer(value.x, 0, 16383) && integer(value.z, 0, 16383) &&
                integer(value.level, 0, 3))
                return { x: value.x, z: value.z, level: value.level };
            break;
        case 'bankItem':
        case 'inventoryItem': {
            if (label(value)) return value;
            const bank = type.startsWith('bank');
            const slot = record(value) ? value.slot : bank ? value : null;
            if (!integer(slot, 0, 65535)) break;
            const item = bank ? sdk.getBankItem(slot) : sdk.getInventoryItem(slot);
            if (item && (!record(value) || (item.id === value.id && item.count === value.count))) return item;
            break;
        }
    }
    throw Error('Invalid argument or stale item');
}

export function invokeMethod(client: Client, method: string, args: unknown[]) {
    const signature = catalog.get(method);
    if (!signature || !Array.isArray(args) || args.length > signature.length) throw Error('Invalid method or arity');
    const target = method.startsWith('sdk.') ? client.sdk : client.bot;
    const fn = Reflect.get(target, method.slice(4));
    const params = signature.map((type, index) => argument(client.sdk, type, args[index]));
    return Reflect.apply(fn, target, params);
}
