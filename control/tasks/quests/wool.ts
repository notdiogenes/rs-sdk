import { auditEvent, auditOperation } from '../../../sdk/audit-trace';
import { questLoc, travel, walk, type QuestContext } from './shared';

const wool = /^wool$/i;
const ball = /^ball of wool$/i;
const shears = /^shears$/i;

export async function collectWool(ctx: QuestContext, remaining: number) {
    const { sdk } = ctx;
    const raw = () => sdk.countInventoryItems(wool);
    const balls = () => sdk.countInventoryItems(ball);
    await walk(ctx, 3198, 3265, 6);
    let lastWoolTick = sdk.getState()!.tick;
    const retrySheepAt = new Map<number, number>();
    while (raw() + balls() < remaining) {
        const state = sdk.getState()!;
        if (state.tick - lastWoolTick > 120) throw new Error('Could not collect wool from the nearby sheep');
        const sheep = sdk.getNearbyNpcs().filter(n => n.id === 43 && n.reachable !== false && (retrySheepAt.get(n.index) ?? 0) <= state.tick)
            .sort((a, b) => a.distance - b.distance)[0];
        const tool = sdk.findInventoryItem(shears);
        if (!tool) throw new Error('No shears in inventory');
        const before = raw();
        if (sheep) await auditOperation('sheep-shearer-shear', 'Gather wool needed for the remaining balls',
            { sheep: sheep.index, before, remaining }, () => sdk.getState(), async () => {
                const feedback = Math.max(0, ...state.gameMessages.map(message => message.observationId ?? message.tick));
                const sent = await sdk.sendUseItemOnNpc(tool.slot, sheep.index);
                if (!sent.success) return false;
                await sdk.waitForCondition(next => raw() > before || next.gameMessages.some(message =>
                    (message.observationId ?? message.tick) > feedback && /sheep.*(?:get away|already been shorn)/i.test(message.text)),
                5500).catch(() => null);
                return raw() > before;
            }, received => ({ outcome: received ? 'complete' : 'unconfirmed', wool: raw() }));
        if (raw() > before) {
            lastWoolTick = sdk.getState()!.tick;
        } else {
            if (sheep) retrySheepAt.set(sheep.index, sdk.getState()!.tick + 10);
            await sdk.waitForTicks(2);
        }
    }
}

export async function spinWool(ctx: QuestContext, remaining: number) {
    const { bot, sdk } = ctx;
    const balls = () => sdk.countInventoryItems(ball);
    // The castle wall separates the southern approach from the wheel room.
    await travel(ctx, 3209, 3213, 0, 1);
    const wheel = await questLoc(ctx, /^spinning wheel$/i);
    while (balls() < remaining) {
        const item = sdk.findInventoryItem(wool);
        if (!item) throw new Error('Ran out of raw wool before spinning enough balls of wool');
        const before = balls();
        const spun = await bot.useItemOnLoc(item, wheel);
        await sdk.waitForCondition(() => balls() > before, 6500).catch(() => null);
        auditEvent('check', 'sheep-shearer-spun-wool', { outcome: balls() > before ? 'complete' : 'failed', before, after: balls(), message: spun.message });
        if (balls() <= before) throw new Error(`The spinning wheel did not produce wool: ${spun.message}`);
        // Wool enters the inventory before the server releases the player from the action.
        await sdk.waitForTicks(3);
    }
}
