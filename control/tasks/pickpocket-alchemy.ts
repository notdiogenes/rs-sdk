import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import type { ScriptContext } from '../../sdk/runner';
import type { TaskCheckpoint } from './update-checkpoint';
import { resolveItemSupply } from './supply-sources';
import { castableYews, confirmedYewCast, yewAlchemy } from './yew-longbow-alchemy';

const { BOW, NATURE, FIRE, FIRE_COST, COINS, HIGH_ALCHEMY, FIRE_STAVES } = yewAlchemy;
const supplies = new Set<number>([BOW, NATURE, FIRE]);
export const isYewCastSupply = (id: number) => supplies.has(id);

function materials({ sdk }: ScriptContext) {
    const held = (id: number) => countItems(sdk.getInventory(), id);
    return {
        bows: held(BOW), nature: held(NATURE), fire: held(FIRE), coins: held(COINS),
        fireStaff: sdk.getEquipment().some(i => FIRE_STAVES.has(i.id)),
        magicXp: sdk.getSkill('Magic')?.experience,
    };
}

// Piggyback on a normal food/loot trip. Never travel, shop, or displace food
// to keep this optional activity running. Leave six slots for mixed loot.
export async function stockPocketYews(ctx: ScriptContext) {
    const { sdk, bot } = ctx;
    if ((sdk.getSkill('Magic')?.level ?? 0) < 55) return;
    const bank = () => sdk.getState()?.bank.items ?? [];
    const available = (id: number) => (bank().find(item => item.id === id)?.count ?? 0) + countItems(sdk.getInventory(), id);
    const { fireStaff } = materials(ctx);
    const casts = Math.min(12, castableYews({
        bows: available(BOW), nature: available(NATURE), fire: available(FIRE), fireStaff,
    }));
    if (!casts) {
        auditEvent('decision', 'pickpocket-alch-no-stock', { outcome: 'continue-pickpocketing' });
        return;
    }
    const requests = [[NATURE, casts], [FIRE, fireStaff ? 0 : casts * FIRE_COST], [BOW, casts]] as const;
    for (const [id, amount] of requests) {
        const count = () => countItems(sdk.getInventory(), id);
        const room = 22 - sdk.getInventory().length;
        const target = id === BOW ? Math.min(count() + room, amount) : amount;
        if (count() >= target || room <= 0) continue;
        const result = await resolveItemSupply(ctx, {
            name: 'Optional yew longbow alchemy', itemId: id, target, count,
            sources: [{
                id: 'pickpocket-bank-' + id,
                async acquire(missing) {
                    const item = bank().find(i => i.id === id);
                    if (item) await bot.withdrawItem(item, Math.min(item.count, missing), { asNote: false });
                },
            }],
        });
        if (result.shortage) break;
    }
}

// At most one cast, one tick after the stun. The caller waits only the
// remainder of the original cooldown, including any dispatch time.
export async function alchDuringStun(ctx: ScriptContext, failureTick: number, retryAt: number,
    safeHp: number, checkpoint?: TaskCheckpoint) {
    const { sdk } = ctx;
    const start = sdk.getState();
    if (!start?.player || start.player.isDead || start.player.hp <= safeHp ||
        (sdk.getSkill('Magic')?.level ?? 0) < 55 || !castableYews(materials(ctx))) return;
    const life = start.player.lifeId;
    const delay = failureTick + 3 - start.tick;
    if (delay > 0) await sdk.waitForTicks(delay);
    const state = sdk.getState();
    const p = state?.player;
    if (!state?.inGame || !p || p.lifeId !== life || p.isDead || p.hp <= safeHp || checkpoint?.isRequested?.() ||
        state.modalOpen || state.dialog?.isOpen || state.bank?.isOpen || state.interface?.isOpen ||
        state.tick + 5 > retryAt || (sdk.getSkill('Magic')?.level ?? 0) < 55 ||
        !state.gameMessages.some(m => m.type === 0 && !m.sender && m.tick >= failureTick + 2 &&
            m.tick < state.tick && /^you've been stunned!/i.test(m.text))) return;
    const bow = sdk.getInventory().find(i => i.id === BOW);
    const before = materials(ctx);
    if (!bow || !castableYews(before)) return;
    auditEvent('intent', 'pickpocket-stun-alch', { itemId: BOW, slot: bow.slot, retryAt, before });
    const dispatch = await sdk.sendSpellOnItem(bow.slot, HIGH_ALCHEMY);
    const left = state.tick + 4 - (sdk.getState()?.tick ?? state.tick);
    if (left > 0) await sdk.waitForTicks(left);
    const player = sdk.getState()?.player;
    const after = materials(ctx);
    const confirmed = player?.lifeId === life && !player?.isDead && confirmedYewCast(before, after);
    auditEvent(confirmed ? 'milestone' : 'setback', 'pickpocket-stun-alch-result', {
        outcome: confirmed ? 'confirmed' : 'unconfirmed', itemId: BOW, before, after, dispatch: dispatch.success,
    });
}
