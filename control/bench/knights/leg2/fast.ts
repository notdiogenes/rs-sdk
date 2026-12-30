// Approximate rollouts for policy search only. No score from here is a Referee score.
import { Agent, rng, type Obs, type Option, type Policy } from './actor';
import { VisibleProgress, district } from '../leg7/observations';
import { InterfaceRequests, ModalFeed } from '../leg4/interface';
import { audited } from '../leg3/audit';
import { History, Progress } from '../leg5/history';
import { Feed, Pending } from '../leg3/pending';
export type Timing = {
    inspect?: (tick: number, agent: Agent, view: Obs, options: Option[]) => void;
    initialFood?: number;
    district?: boolean;
    // Optional sensitivity test. Archived training uses one-tile reach for all destinations.
    exactWalk?: boolean;
    // Ground truth for post-training analysis only. Never sent to the actor.
    ledger?: (tick: number, open: boolean, food: number, held: number, bank: number, order: Option) => void;
    progress?: boolean;
    gapStart?: boolean;
    modalLag?: number;
    maxLag: number | null;
    trace?: (
        time: number,
        s: Obs,
        a: Option,
        span: number,
        hidden?: Option,
        withoutUI?: Option,
        withoutHistory?: Option,
        withoutSpatial?: Option,
        withoutQuantity?: Option,
        withoutDestinations?: Option,
        withoutClock?: Option,
    ) => void;
};
const walks: Option[] = [];
for (const x of [2645, 2655, 2665, 2675])
    for (const z of [3283, 3293, 3303, 3313]) walks.push({ kind: 'walk', x, z });
const booths: Option[] = [3283, 3286].flatMap((z) =>
    [1, 2].map((op) => ({ kind: 'open' as const, id: 2213, op, x: 2656, z })),
);
const dist = (dx: number, dz: number) => Math.max(Math.abs(dx), Math.abs(dz));
const step = (v: number) => Math.max(-1, Math.min(1, v));
function transfers(list: Option[], kind: 'deposit' | 'withdraw', id: number, n: number) {
    if (n > 0) for (const amount of [1, 5, 10, -1]) if (amount === -1 || amount < n) list.push({ kind, id, amount });
}
export function episode(
    m: Policy,
    seed: number,
    horizon: number,
    band: number,
    long = false,
    endurance = false,
    timing?: Timing,
) {
    const draw = rng(seed);
    const pick = (n: number) => Math.floor(draw() * n);
    const start = band === 0 ? [2655, 3285] : band === 1 ? [2654, 3300] : [2645 + pick(30), 3282 + pick(29)];
    const loot = band === 0 ? 50 * (1 + pick(250)) : band === 1 ? 0 : pick(2) * 50 * pick(250);
    let initial = band === 1 ? 99 : 15 + pick(85);
    const s: Obs = {
        x: start[0]!,
        z: start[1]!,
        hp: initial,
        food: band === 1 ? 8 : pick(11),
        gp: loot,
        bank: false,
        stun: false,
    };
    if (band === 3 || band === 4) {
        s.bank = band === 3;
        s.x = 2655;
        s.z = s.bank ? 3285 : 3300;
        s.food = pick(2);
        s.hp = initial = 12 + pick(45);
    }
    if (band === 5) {
        s.bank = true;
        s.x = 2655;
        s.z = pick(2) ? 3283 : 3286;
        s.hp = initial = pick(2) ? 99 : 85 + pick(15);
        s.food = pick(4);
    }
    if (band === 6) {
        s.x = 2614 + pick(10);
        s.z = 3332 + pick(6);
        s.hp = initial = 1 + pick(99);
    }
    if (band === 7) {
        s.x = 2655;
        s.z = 3285;
        s.hp = initial = 1 + pick(20);
        s.bank = !!pick(2);
    }
    const locations = timing?.district ? district(rng(seed ^ 0x58c1692)) : booths;
    const clock = m.clock ? new VisibleProgress() : undefined;
    if (timing?.initialFood !== undefined) s.food = timing.initialFood;
    const history = m.history ? new History() : undefined;
    const progress = timing?.progress ? new Progress(loot) : undefined;
    const npcs: Option[] = [
        [2653, 3300],
        [2672, 3298],
        [2671, 3313],
        [2652, 3318],
    ].map(([x, z], i) => ({
        kind: 'pick',
        x: x! - 4 + pick(9),
        z: z! - 4 + pick(9),
        id: 100 + i,
        op: 3,
    }));
    const agent = new Agent(m);
    let time = 0,
        blocked = 0,
        bank = 0,
        supply = 1000,
        consumed = 0,
        withdrawn = 0;
    const feed =
        timing && timing.maxLag !== null
            ? new Feed({ food: s.food, gp: s.gp, bank, supply }, rng(seed ^ 0x4fa10009), timing.maxLag)
            : undefined;
    const pending = timing ? new Pending() : undefined;
    const modal =
        timing?.modalLag === undefined ? undefined : new ModalFeed(s.bank, rng(seed ^ 0x1e5f0312), timing.modalLag);
    const requests = modal ? new InterfaceRequests() : undefined;
    const pace = 1 + pick(2);
    let mid = 0,
        late = 0;
    while (time < horizon && s.hp > 0) {
        if (time < horizon / 2) mid = bank;
        if (time < 0.75 * horizon) late = bank;
        s.stun = blocked > time;
        const snapshot = feed?.read(time);
        const view: Obs = snapshot
            ? {
                  ...s,
                  food: snapshot.food,
                  gp: snapshot.gp,
                  pending: pending!.observe(time, snapshot.food, snapshot.gp),
              }
            : timing
              ? { ...s, pending: pending!.observe(time, s.food, s.gp) }
              : s;
        if (modal) {
            view.bank = modal.read(time);
            view.ui = requests!.observe(time, view.bank);
        }
        if (clock) view.elapsed = clock.observe(time, view.gp, view.bank ? (snapshot?.bank ?? bank) : undefined);
        if (history) view.history = history.observe(view.food, view.gp);
        const opts: Option[] = [{ kind: 'wait' }];
        if (view.bank) {
            opts.push({ kind: 'close' });
            transfers(opts, 'deposit', 995, view.gp);
            transfers(opts, 'deposit', 385, view.food);
            transfers(opts, 'withdraw', 995, snapshot?.bank ?? bank);
            transfers(opts, 'withdraw', 385, snapshot?.supply ?? supply);
        } else {
            for (const n of npcs) if (dist(n.x! - s.x, n.z! - s.z) <= 15) opts.push(n);
            opts.push(...locations);
            if (view.food) opts.push({ kind: 'eat', op: 1 });
            opts.push(...walks);
            for (const [dx, dz] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ] as const)
                opts.push({ kind: 'walk', x: s.x + dx, z: s.z + dz });
        }
        timing?.inspect?.(time, agent, view, opts);
        const {
            a,
            span,
            hidden,
            withoutUI,
            withoutHistory,
            withoutSpatial,
            withoutQuantity,
            withoutDestinations,
            withoutClock,
        } = timing?.trace
            ? audited(agent, view, opts, draw)
            : {
                  ...agent.choose(view, opts, draw, 0.1),
                  hidden: undefined,
                  withoutUI: undefined,
                  withoutHistory: undefined,
                  withoutSpatial: undefined,
                  withoutQuantity: undefined,
                  withoutDestinations: undefined,
                  withoutClock: undefined,
              };
        const startGP = s.gp,
            startFood = s.food;
        const wasOpen = s.bank;
        history?.sent(a);
        requests?.sent(a, time);
        pending?.sent(a, time);
        timing?.trace?.(
            time,
            view,
            a,
            span,
            hidden,
            withoutUI,
            withoutHistory,
            withoutSpatial,
            withoutQuantity,
            withoutDestinations,
            withoutClock,
        );
        if (modal && view.bank !== s.bank) {
            // A stale modality can produce an order the simulator cannot execute.
        } else if (a.kind === 'eat' && s.food > 0) {
            s.hp = Math.min(99, s.hp + 20);
            s.food--;
            consumed++;
        } else if (a.kind === 'close') s.bank = false;
        else if (a.kind === 'deposit' || a.kind === 'withdraw') {
            const out = a.kind === 'withdraw',
                coins = a.id === 995;
            const available = coins ? (out ? bank : s.gp) : out ? supply : s.food;
            const n =
                Math.min(
                    available,
                    a.amount === -1 ? available : a.amount!,
                    out && !coins ? 28 - s.food - +!!s.gp : Infinity,
                ) * (out ? 1 : -1);
            if (coins) {
                bank -= n;
                s.gp += n;
            } else {
                supply -= n;
                s.food += n;
                if (n > 0) withdrawn += n;
            }
        } else if (a.x !== undefined && !s.stun) {
            const dx = a.x - s.x,
                dz = a.z! - s.z,
                d = dist(dx, dz);
            const delay = Math.ceil(Math.max(0, d - 1) / pace);
            const travel = timing?.exactWalk && a.kind === 'walk' ? d : d - 1;
            for (let i = 0; i < Math.min(span * pace, travel); i++) {
                s.x += step(a.x - s.x);
                s.z += step(a.z! - s.z);
            }
            if (delay < span) {
                if (a.kind === 'open' && a.op === 2) s.bank = true;
                if (a.kind === 'pick' && (s.gp || s.food < 28)) {
                    const ok = pick(256) < 241;
                    if (ok) s.gp += 50;
                    else s.hp -= 3;
                    blocked = time + delay + (ok ? 2 : 11);
                }
            }
        }
        if (modal && wasOpen !== s.bank) modal.submit(time, s.bank);
        if (feed && (s.gp !== startGP || s.food !== startFood))
            feed.submit(time, { food: s.food, gp: s.gp, bank, supply });
        time += span;
        timing?.ledger?.(time, s.bank, s.food, s.gp, bank, a);
        progress?.observe(Math.min(time, horizon), s.gp + bank);
        for (const n of npcs)
            if (draw() < 0.12 * span) {
                n.x = n.x! + pick(3) - 1;
                n.z = n.z! + pick(3) - 1;
            }
    }
    const earned = bank + s.gp - loot;
    // Net wealth, credit for secure holdings, supply and health cost. No action labels.
    const score =
        (0.12 * earned + 0.88 * (bank - 0.5 * loot)) / 50 -
        (long ? 5 : 1.2) * consumed +
        (long ? 0.7 : 0.09) * (s.hp - initial) -
        (s.hp <= 0 ? (long ? 450 : 200) : 0);
    // Relative value of late production. Do not credit the initial purse twice.
    const sustained =
        score + Math.max(0, bank - Math.max(mid, loot)) / 50 + Math.max(0, bank - Math.max(late, loot)) / 25;
    return {
        score: endurance ? sustained : score,
        bank,
        earned,
        consumed,
        withdrawn,
        hp: s.hp,
        ...(progress
            ? {
                  idle: progress.excess(horizon),
                  longest: progress.longest,
                  gapStart: timing?.gapStart ? progress.gapStart : undefined,
              }
            : {}),
        ...(modal ? { initial, loot } : {}),
    };
}
