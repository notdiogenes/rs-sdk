// In-process updates keep trajectories out of schedule JSON and bound memory.
import { mix, randomStream } from './clock.js';
import { backward, initialize, Optimizer, type Checkpoint } from './zero-net.js';
import type { ZeroActor } from './zero.js';

export type Training = {
    method: 'pure' | 'imitation' | 'evolution';
    init: number;
    demonstrations: number;
    population: number;
    generation: number;
};
const clone = (p: Checkpoint): Checkpoint => ({ version: p.version, weights: p.weights.slice() });
class Member {
    optimizer = new Optimizer();
    score = 0;
    wins = 0;
    games = 0;
    baseline = [0.5, 0.5];
    orders = [0, 0, 0, 0, 0];
    constructor(public model: Checkpoint) {}
}

export class League {
    members: Member[];
    hall: Checkpoint[] = [];
    history: object[] = [];
    updates = 0;
    learner = 0;
    opponent = 'self';
    teacher = false;
    private champion = 0;
    private rng: () => number;
    constructor(public spec: Training) {
        const { method, population, init, demonstrations, generation } = spec;
        if (
            !['pure', 'imitation', 'evolution'].includes(method) ||
            !Number.isSafeInteger(init) ||
            !Number.isInteger(population) ||
            (method === 'evolution' ? population < 4 || population > 32 : population !== 1) ||
            !Number.isInteger(generation) ||
            generation < 16 ||
            generation % 8 ||
            !Number.isInteger(demonstrations) ||
            demonstrations < 0 ||
            demonstrations % 8 ||
            demonstrations > 0 !== (method === 'imitation')
        )
            throw Error('Invalid Zero training configuration');
        this.rng = randomStream(mix(init, 717));
        this.members = Array.from({ length: population }, (_, i) => new Member(initialize(mix(init, i))));
    }
    start(round: number) {
        this.teacher = round < this.spec.demonstrations;
        const game = Math.max(0, round - this.spec.demonstrations);
        const i = (this.learner = Math.floor(game / 8) % this.members.length);
        const own = this.members[i].model;
        this.opponent = 'self';
        if (this.teacher) {
            this.opponent = 'v12';
            return { own };
        }
        if (this.hall.length && Math.floor(game / 8 / this.members.length) % 4 === 2) {
            this.opponent = 'archive';
            return { own, rival: this.hall[Math.floor(this.rng() * this.hall.length)] };
        }
        if (this.members.length > 1) {
            // The exploiter repeatedly challenges the incumbent.
            const index =
                i === 1 && i !== this.champion
                    ? this.champion
                    : (i + 1 + Math.floor(this.rng() * (this.members.length - 1))) % this.members.length;
            this.opponent = 'member-' + index;
            return { own, rival: this.members[index].model };
        }
        return { own, rival: own };
    }
    finish(round: number, actor: ZeroActor, deathmatch: boolean, alive: boolean, win: boolean, timeout: boolean) {
        // Terminal objectives only. Divide Escape by 1.8 so both are in [0,1].
        const score = timeout ? 0 : deathmatch ? +win : (+win + 0.8 * +alive) / 1.8;
        const m = this.members[this.learner],
            mode = +deathmatch;
        const gain = this.teacher ? 1 : score - m.baseline[mode];
        backward(m.model.weights, actor.frames, gain, m.optimizer.grad);
        if (!this.teacher) {
            m.baseline[mode] += 0.05 * gain;
            m.score += score;
            m.wins += +win;
            m.games++;
            actor.counts.forEach((n, i) => (m.orders[i] += n));
        }
        if ((round + 1) % (this.teacher ? 2 : 8) === 0) {
            m.optimizer.apply(
                m.model.weights,
                this.teacher ? 0.008 : this.spec.method === 'imitation' ? 0.00045 : 0.003
            );
            this.updates++;
        }
        const after = round + 1 - this.spec.demonstrations;
        if (after === 0) {
            this.hall.push(clone(m.model));
            m.optimizer = new Optimizer();
        }
        if (after > 0 && after % (this.members.length * this.spec.generation) === 0) this.select(round + 1);
        return { score, win, alive, timeout, member: this.learner, opponent: this.opponent, orders: actor.counts };
    }
    private select(played: number) {
        const ids = this.members.map((_, i) => i).sort((a, b) => this.members[b].score - this.members[a].score);
        this.champion = ids[0];
        const parent = this.members[this.champion].model;
        this.hall.push(clone(parent));
        if (this.hall.length > 32) this.hall.shift();
        const distribution = this.members.map(m =>
            m.orders.map(
                k =>
                    k /
                    Math.max(
                        1,
                        m.orders.reduce((a, b) => a + b, 0)
                    )
            )
        );
        const novelty = distribution.map(d =>
            Math.min(...distribution.map(q => (q === d ? Infinity : q.reduce((s, x, i) => s + Math.abs(x - d[i]), 0))))
        );
        const diverse = ids.slice(1).sort((a, b) => novelty[b] - novelty[a])[0];
        this.history.push({
            played,
            champion: this.champion,
            diverse,
            members: this.members.map(m => ({
                games: m.games,
                wins: m.wins,
                score: m.score,
                orders: m.orders.slice()
            }))
        });
        for (const i of ids.slice(Math.ceil(ids.length / 2))) {
            if (i === diverse) continue;
            const net = clone(parent);
            net.weights = net.weights.map(x => x + (this.rng() - 0.5) * 0.08);
            this.members[i] = new Member(net);
        }
        for (const m of this.members) {
            m.games = m.score = m.wins = 0;
            m.orders.fill(0);
        }
    }
    export() {
        return { checkpoint: clone(this.members[this.champion].model), history: this.history, updates: this.updates };
    }
}
