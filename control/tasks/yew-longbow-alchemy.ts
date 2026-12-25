import type { ScriptContext } from '../../sdk/runner';

// Exact item and spell IDs from fletching-selection, navgrid/teleports and sdk/spells.
const BOW = 855;
const NATURE = 561;
const FIRE = 554;
const COINS = 995;
const FIRE_STAVES = new Set([1387, 1393, 1401, 3053, 3054]);
const HIGH_ALCHEMY = 1178;
const FIRE_COST = 5;
const PACK_SIZE = 28;

export const yewAlchemy = { BOW, NATURE, FIRE, FIRE_COST, COINS, HIGH_ALCHEMY, FIRE_STAVES } as const;

type AlchMaterials = { bows: number; nature: number; fire: number; fireStaff: boolean };
export function castableYews(items: AlchMaterials) {
    return Math.min(items.bows, items.nature, items.fireStaff ? Infinity : Math.floor(items.fire / FIRE_COST));
}

type AlchReceipt = AlchMaterials & { coins: number; magicXp?: number };
export function confirmedYewCast(before: AlchReceipt, after: AlchReceipt) {
    return after.bows === before.bows - 1 && after.nature === before.nature - 1 &&
        after.coins > before.coins && (after.magicXp ?? 0) > (before.magicXp ?? 0);
}

type Audit = (kind: string, name: string, evidence: object) => void;
type Item = { id: number; count: number };
const count = (items: readonly Item[], id: number) =>
    items.reduce((sum, item) => sum + (item.id === id ? item.count : 0), 0);

export async function alchYewLongbows({ sdk, bot }: ScriptContext, audit: Audit = () => {}, report = (_label: string) => {}) {
    let casts = 0;
    const held = (id: number) => count(sdk.getInventory(), id);
    const banked = (id: number) => count(sdk.getBankItems(), id);
    const fireStaff = () => sdk.getEquipment().some(item => FIRE_STAVES.has(item.id));
    const magic = () => sdk.getSkill('Magic');
    const ready = () => castableYews(evidence()) > 0;
    const evidence = () => ({
        tick: sdk.getState()?.tick, lifeId: sdk.getState()?.player?.lifeId,
        bows: held(BOW), nature: held(NATURE), fire: held(FIRE), coins: held(COINS),
        fireStaff: fireStaff(), magicXp: magic()?.experience, casts,
    });

    async function closeBank() {
        if (!sdk.isBankOpen()) return;
        const result = await bot.closeBank();
        if (sdk.isBankOpen()) throw new Error('Bank did not close: ' + result.message);
    }

    async function makeSpace() {
        if (sdk.getInventory().length < PACK_SIZE) return;
        // Only move things this script owns; leave unrelated inventory intact.
        const coins = sdk.getInventory().find(item => item.id === COINS);
        const bow = sdk.getInventory().find(item => item.id === BOW);
        const item = coins ?? bow;
        if (!item) throw new Error('Inventory is full of items outside the alchemy loop.');
        const before = sdk.getInventory().length;
        const result = await bot.depositItem(item, coins ? coins.count : 1);
        if (sdk.getInventory().length >= before) throw new Error('Could not free a slot: ' + result.message);
    }

    async function withdraw(id: number, amount: number) {
        if (amount <= 0) return;
        if (held(id) === 0) await makeSpace();
        const stock = sdk.getBankItems().find(item => item.id === id && item.count > 0);
        if (!stock) throw new Error('Stock changed while banking item #' + id);
        const before = held(id);
        const result = await bot.withdrawItem(stock, Math.min(amount, stock.count), { asNote: false });
        if (held(id) <= before) throw new Error('No verified withdrawal for #' + id + ': ' + result.message);
        audit('milestone', 'alch-withdraw', { ...evidence(), itemId: id, withdrawn: held(id) - before });
    }

    await sdk.waitForReady();
    audit('state', 'alch-entry', { ...evidence(), player: sdk.getState()?.player &&
        { x: sdk.getState()?.player?.worldX, z: sdk.getState()?.player?.worldZ },
        baseLevels: Object.fromEntries(['Attack', 'Strength', 'Defence', 'Hitpoints']
            .map(name => [name, sdk.getSkill(name)?.baseLevel])) });

    while (true) {
        const state = sdk.getState();
        if (!state?.player || state.player.isDead || state.player.hp <= 0) {
            audit('decision', 'alch-wait-for-life', evidence());
            await sdk.waitForTicks(1);
            continue;
        }

        if (!ready() || sdk.isBankOpen()) {
            report('Checking High Alchemy bank supplies');
            await bot.dismissBlockingUI();
            if (!sdk.isBankOpen()) {
                if (sdk.getState()?.modalOpen) await bot.closeInterface();
                const rejected = sdk.getState()?.opFeedback?.opRejectedCount ?? 0;
                let result = await bot.openBank();
                if (!sdk.isBankOpen() && (sdk.getState()?.opFeedback?.opRejectedCount ?? 0) > rejected) {
                    audit('decision', 'alch-bank-retry', { ...evidence(), message: result.message });
                    await sdk.waitForTicks(1);
                    await bot.dismissBlockingUI();
                    result = await bot.openBank();
                }
                if (!sdk.isBankOpen()) throw new Error('Start within reach of a bank: ' + result.message);
            }
            const totalBows = held(BOW) + banked(BOW);
            const totalNature = held(NATURE) + banked(NATURE);
            audit('state', 'alch-bank-stock', { ...evidence(), totalBows, totalNature });
            // Exhaustion is verified against BOTH bank and inventory.
            if (totalBows === 0 || totalNature === 0) {
                const reason = totalBows === 0 ? 'yew-longbows-depleted' : 'nature-runes-depleted';
                const itemId = totalBows === 0 ? BOW : NATURE;
                const bankedCount = banked(itemId), carried = held(itemId);
                await closeBank();
                audit('milestone', 'alch-supplies-exhausted', { itemId, banked: bankedCount, carried });
                audit('milestone', 'alch-complete', { ...evidence(), totalBows, totalNature, reason });
                console.log('High Alchemy complete: ' + reason + '; casts=' + casts);
                return { casts, reason, totalBows, totalNature };
            }

            const remaining = Math.min(totalBows, totalNature);
            if (!fireStaff() && held(FIRE) + banked(FIRE) < FIRE_COST) {
                await closeBank();
                throw new Error('Fire supply exhausted before bows or Nature runes; equip a fire staff or stock Fire runes.');
            }
            // Pull stackable runes first, then only as many unnoted bows as can be cast and fit.
            if (held(NATURE) === 0) await withdraw(NATURE, Math.min(remaining, banked(NATURE)));
            if (!fireStaff() && held(FIRE) < FIRE_COST) {
                await withdraw(FIRE, Math.min(remaining * FIRE_COST - held(FIRE), banked(FIRE)));
            }
            if (held(BOW) === 0) {
                await makeSpace();
                const capacity = Math.min(held(NATURE), fireStaff() ? Infinity : Math.floor(held(FIRE) / FIRE_COST));
                await withdraw(BOW, Math.min(PACK_SIZE - sdk.getInventory().length, banked(BOW), capacity));
            }
            await closeBank();
            if (!ready()) throw new Error('Bank supplies exist but a castable inventory could not be prepared.');
            report('High Alchemy on strung yew longbows');
            continue;
        }

        await bot.dismissBlockingUI();
        if (sdk.getState()?.modalOpen) await bot.closeInterface();
        const live = sdk.getState();
        if (!live?.player || live.player.isDead || live.player.lifeId !== state.player.lifeId) continue;
        if ((magic()?.level ?? 0) < 55) throw new Error('High Alchemy requires Magic 55.');
        const target = sdk.getInventory().find(item => item.id === BOW);
        if (!target || !ready()) continue;
        const before = evidence();
        audit('intent', 'alch-cast', { ...before, slot: target.slot, itemId: BOW, spell: HIGH_ALCHEMY });
        const dispatched = await sdk.sendSpellOnItem(target.slot, HIGH_ALCHEMY);
        // Check the effect after four ticks. The engine accepts the next input on tick five.
        await sdk.waitForTicks(4);
        const after = evidence();
        const player = sdk.getState()?.player;
        if (!player || player.isDead || player.lifeId !== before.lifeId) {
            audit('decision', 'alch-life-changed', { before, after });
            continue;
        }
        if (confirmedYewCast(before, after)) {
            casts++;
            audit('milestone', 'alch-cast-confirmed', { ...after, casts });
            // This also gates the first bank action after the last bow.
            await sdk.waitForTicks(1);
        } else if (after.bows === before.bows && after.nature === before.nature) {
            // A dispatch acknowledgement is not proof of the game effect. Reobserve and retry.
            audit('decision', 'alch-cast-retry', { before, after, dispatch: dispatched.message });
        } else {
            throw new Error('Alchemy changed supplies without the expected coin and Magic XP effect.');
        }
    }
}
