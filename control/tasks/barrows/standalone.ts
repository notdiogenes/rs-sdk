import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { prayerDoses } from '../barrows-supplies';
import { BROTHERS, progress, requireRestock, TARGET, type BarrowsContext } from './context';
import type { BotWorldState } from '../../../sdk/types';
import { section, type Section } from './rooms';

// barrows.npc, in npc.pack order. Only deaths witnessed by this invocation count.
// Ignoring an unobserved kill can require extra combat, never an early chest.
const levels = [98, 115, 115, 98, 115, 115, 52, 43, 76, 56, 79, 77, 77];

export class StandaloneProgress {
    kills = 0;
    levels = 0;
    count = 0;
    tunnel = -1;
    locked = 0xffff;
    looted = false;
    puzzleSolved = false;
    sixConfirmed = false;

    private doorSpawn?: { index: number; id: number; tick: number };

    spawn(index: number, id: number, tick: number) {
        this.doorSpawn = { index, id, tick };
    }

    freshSpawn(index: number, id: number, tick: number) {
        const npc = this.doorSpawn;
        return !!npc && npc.index === index && npc.id === id && tick >= npc.tick && tick - npc.tick < 500;
    }

    // Only the monster spawned beside us at this crossing has a known
    // lifetime. An existing room monster could have earlier damage credits.
    watchDoor(sdk: BarrowsContext['sdk'], from: Section, to: Section) {
        this.doorSpawn = undefined;
        const seen = new Set<number>();
        let approach: number | undefined;
        let crossing: number | undefined;
        const watch = (s: BotWorldState) => {
            const p = s.player;
            if (!p || p.level !== 0) return;
            const here = section(p.worldX, p.worldZ);
            if (here === from && crossing === undefined) {
                for (const n of s.nearbyNpcs) seen.add(n.index);
                approach = s.tick;
            }
            if (here !== to || approach === undefined) return;
            crossing ??= s.tick;
            if (crossing - approach > 1 || s.tick > crossing + 1) return;
            const fresh = s.nearbyNpcs.filter(n => [2031, 2032, 2036, 2037].includes(n.id) &&
                n.distance <= 2 && !seen.has(n.index) && n.hp === null);
            if (fresh.length === 1) this.spawn(fresh[0]!.index, fresh[0]!.id, crossing);
        };
        watch(sdk.getState()!);
        return sdk.onStateUpdate(watch);
    }

    forgetSpawn(index: number) {
        if (this.doorSpawn?.index === index) this.doorSpawn = undefined;
    }

    credit(id: number) {
        const i = id - 2025;
        const level = levels[i];
        if (!level || this.looted) throw Error('Unexpected Barrows kill credit.');
        if (i < BROTHERS.length) {
            if (this.kills & (1 << i)) return;
            this.kills |= 1 << i;
        }
        this.count++;
        this.levels = Math.min(1000, this.levels + level);
    }

    read() {
        const { kills, levels, count, tunnel, locked, looted, puzzleSolved } = this;
        const brothers = BROTHERS.filter((_, i) => kills & (1 << i)).length;
        return { source: 'observed', kills, levels, brothers, count, tunnel, locked, looted, puzzleSolved,
            potential: levels + 2 * brothers };
    }

    reset() {
        Object.assign(this, new StandaloneProgress());
    }
}

// barrows_prayer_drain subtracts 8 + popcount(personal brother flags) every
// 30 ticks. Read a whole, unclipped drain in the centre with all prayers off.
export async function confirmSix(ctx: BarrowsContext) {
    const { sdk, bot, standalone } = ctx;
    if (!standalone) return;
    const life = sdk.getState()?.player?.lifeId;
    function sample() {
        throwIfExecutionAborted();
        const s = sdk.getState(), p = s?.player;
        if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.lifeId !== life || sdk.getStateAge() > 10_000 ||
            p.level !== 0 || section(p.worldX, p.worldZ) !== 'C' || progress(ctx).potential !== TARGET || standalone!.looted)
            throw Error('Barrows lacks verified chest progress on this life.');
        return s;
    }
    standalone.sixConfirmed = false;
    if (sample().prayers.activePrayers.some(Boolean)) {
        await bot.deactivateAllPrayers();
        await sdk.waitForTicks(2);
    }
    let previous: { tick: number; points: number } | undefined;
    for (let i = 0; i < 65; i++) {
        const s = sample();
        const { prayerPoints: points, prayerLevel, activePrayers } = s.prayers;
        if (activePrayers.some(Boolean) || points > prayerLevel || points < 0)
            requireRestock('Cannot isolate the Barrows prayer drain.');
        if (previous && s.tick === previous.tick + 1 && previous.points - points === 14 && points > 0) {
            standalone.sixConfirmed = true;
            ctx.log('six-confirmed', { ...progress(ctx), before: previous.points, after: points });
            return;
        }
        if (points < 15) {
            const dose = s.inventory.find(item => prayerDoses.has(item.id) && item.optionsWithIndex.some(o => /^drink$/i.test(o.text)));
            if (!dose) requireRestock('Need a prayer potion to confirm all six Barrows brothers.');
            const result = await bot.eatFood(dose, { urgent: true });
            ctx.log('barrows-drink', { id: dose.id, before: points, after: sample().prayers.prayerPoints, consumed: result.success });
            if (!result.success) requireRestock('Could not restore Prayer for Barrows confirmation.');
            previous = undefined;
        } else {
            previous = { tick: s.tick, points };
        }
        await sdk.waitForTicks(1);
    }
    requireRestock('Could not independently confirm all six personal Barrows kills.');
}
