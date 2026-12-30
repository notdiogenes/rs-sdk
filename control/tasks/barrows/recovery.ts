import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { recoverQuestLife } from '../quests/recover-life';
import { StaleSupplyState } from '../supply-freshness';
import { StandaloneProgress } from './standalone';
import { progress, supportsObservation, type BarrowsContext } from './context';
import { prepare } from './preparation';

/** Keep the chest receipt local to the interrupted attempt. The shared recovery
 * scope cancels pending SDK work and waits for two advancing living ticks. */
export async function recoverExpedition(ctx: BarrowsContext, work: (life: number) => Promise<void>, nextTrip = false) {
    const { sdk } = ctx;
    let previousLife: number | undefined;
    await recoverQuestLife(ctx, async () => {
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || sdk.getStateAge() > 10_000)
            throw new Error('Barrows requires a fresh living player.');
        // Select one source once. A native stream losing fields mid-run must stop.
        if (previousLife === undefined && !nextTrip && supportsObservation(s)) ctx.standalone = new StandaloneProgress();
        if (ctx.standalone) ctx.standalone.sixConfirmed = false;
        if (previousLife !== undefined || !nextTrip) {
            ctx.log(previousLife === undefined ? 'start' : 'resume', {
                ...progress(ctx), previousLife, priestInPeril: s.questJournal?.[8115],
                inventory: s.inventory.map(i => i.id), equipment: s.equipment.map(i => i.id),
                carried: s.inventory.map(({ id, count }) => ({ id, count })),
            });
        }
        previousLife = s.player.lifeId;
        await work(s.player.lifeId);
    });
}

/** A kit can change after the bank opens but before its last withdrawal.
 * Replan only observed losses. Preserve failures without evidence of loss. */
export async function prepareTrip(ctx: BarrowsContext) {
    const { sdk } = ctx;
    const before = sdk.getState()!;
    let ready: Record<string, unknown> | undefined;
    const missing = () => {
        const worn = sdk.getEquipment();
        const lost = before.equipment.filter(i => [0, 3, 4, 5, 7].includes(i.slot) && !worn.some(w => w.slot === i.slot)).map(i => i.id);
        if (before.inventory.some(i => i.id === 952) && !sdk.getInventory().some(i => i.id === 952)) lost.push(952);
        return lost;
    };
    try {
        await prepare({ ...ctx, log(event, details) {
            if (event === 'barrows-ready') ready = details;
            else ctx.log(event, details);
        } });
    } catch (error) {
        throwIfExecutionAborted();
        if (!missing().length) throw error;
    }
    throwIfExecutionAborted();
    const lost = missing();
    if (lost.length) {
        ctx.log('kit-loss', { lost, ...progress(ctx) });
        throw new StaleSupplyState('Barrows equipment or spade changed during preparation.');
    }
    if (!ready) throw new Error('Barrows preparation did not confirm a kit.');
    ctx.log('barrows-ready', ready);
}
