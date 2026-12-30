// In-process updates keep trajectories out of schedule JSON and bound memory.
import { mix, randomStream } from './clock.js';
import {
    backward,
    castingRival,
    initialize,
    INPUT,
    Optimizer,
    units,
    validate,
    type AdamState,
    type Checkpoint
} from './zero-net.js';
import { Critic, widen, type System } from './zero-systems.js';
import type { ZeroActor } from './zero.js';
import { advantages, validateDiscovery, type Discovery } from './zero-transfer.js';

type DemoState = { model: Checkpoint; optimizer: AdamState; init: number };
type RolloutState = DemoState & {
    system?: System;
    critic?: number[][];
    baseline: number[];
    hall: Checkpoint[];
    draws: number;
    games: number;
};
export type Training = {
    discovery?: Discovery;
    recordInputs?: boolean;
    populationPlan?: { pool: Checkpoint[]; pairs: number[] };
    system?: System;
    rivals?: Checkpoint[];
    prayer?: 'measure' | 'drill' | 'practice';
    resumeRL?: RolloutState;
    saveRLState?: boolean;
    saveDemoState?: boolean;
    resumeDemo?: DemoState;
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

type Attack = { tick: number; style: string; protected: boolean };

// Called after the terminal tick. A roll is dated to the decision that
// immediately preceded its world cycle. Misses still supply a style label.
export function prayerTargets(actor: Pick<ZeroActor, 'frames'>, incoming: Attack[]) {
    const targets = new Int8Array(actor.frames.length);
    const stats = { magic: 0, melee: 0, guardedMagic: 0, guardedMelee: 0, skipped: 0 };
    let previous = -1;
    for (const roll of incoming) {
        const { tick, style } = roll;
        if (
            !Number.isInteger(tick) ||
            tick <= previous ||
            tick >= targets.length ||
            (style !== 'barrage' && style !== 'melee')
        )
            throw Error('Unexpected Zero attack');
        previous = tick;
        const magic = style === 'barrage';
        stats[magic ? 'magic' : 'melee']++;
        if (roll.protected) stats[magic ? 'guardedMagic' : 'guardedMelee']++;
        // The actor masks both protection actions when points are exhausted.
        if (actor.frames[tick].input[5] > 0) targets[tick] = magic ? 1 : 2;
        else stats.skipped++;
    }
    return { targets, stats };
}

export class League {
    private observations?: { x: number[]; allowed: boolean[] }[][];
    members: Member[];
    hall: Checkpoint[] = [];
    history: object[] = [];
    updates = 0;
    learner = 0;
    opponent = 'self';
    teacher = false;
    private critic?: Critic;
    private rivalIndex?: number;
    get temperature() {
        return this.spec.system === 'exploration' ? 1.25 : 1;
    }
    private beforeRL?: Checkpoint;
    private demoState?: DemoState;
    private champion = 0;
    private rng: () => number;
    private draws = 0;
    private played = 0;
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
            (demonstrations > 0 || !!spec.resumeRL) !== (method === 'imitation')
        )
            throw Error('Invalid Zero training configuration');
        const rng = randomStream(mix(init, 717));
        this.rng = () => {
            this.draws++;
            return rng();
        };
        this.members = Array.from({ length: population }, (_, i) => new Member(initialize(mix(init, i))));
        const state = spec.resumeRL;
        if (spec.saveRLState && (method !== 'imitation' || generation !== 64))
            throw Error('Expected single imitation learner');
        if (spec.prayer !== undefined && (!state || !['measure', 'drill', 'practice'].includes(spec.prayer)))
            throw Error('Prayer study requires a resumed self-play checkpoint');
        const arm = spec.system;
        if (spec.discovery) {
            if (!state || arm || spec.prayer !== 'measure' || spec.populationPlan || spec.recordInputs)
                throw Error('Expected a resumed Plain learner for discovery');
            validateDiscovery(spec.discovery);
        }
        if (spec.recordInputs) this.observations = [];
        const plan = spec.populationPlan;
        if (plan) {
            if (!state || arm || spec.prayer !== 'measure' || spec.recordInputs ||
                !plan.pool.length || !plan.pool.every(r => validate(r).version === 'zero-1') ||
                !plan.pairs.length || plan.pairs.length % 32 ||
                plan.pairs.some(i => !Number.isInteger(i) || i < -1 || i >= plan.pool.length))
                throw Error('Invalid persistent population');
        }
        if (
            arm !== undefined &&
            (!state || !!spec.prayer || !['capacity', 'diversity', 'exploration', 'credit'].includes(arm))
        )
            throw Error('Invalid learning experiment');
        if (arm === 'diversity') {
            if (spec.rivals?.length !== 12 || !spec.rivals.every(r => validate(r).version === 'zero-1'))
                throw Error('Expected twelve fixed rivals');
        } else if (spec.rivals) throw Error('Unexpected rivals');
        if (state) {
            if (
                (state.system !== undefined && state.system !== arm) ||
                (state.model.version === 'zero-48') !== (state.system === 'capacity') ||
                !!state.critic !== (state.system === 'credit')
            )
                throw Error('Incompatible learner continuation');
            const { games, draws, hall, baseline } = state;
            if (
                spec.resumeDemo ||
                demonstrations ||
                generation !== 64 ||
                state.init !== init ||
                !Number.isSafeInteger(games) ||
                games < 64 ||
                games > 1000000 ||
                games % 64 ||
                draws !== games / 4 ||
                state.optimizer.t !== games / 8 ||
                hall.length !== Math.min(32, games / 64 + 1) ||
                baseline.length !== 2 ||
                !baseline.every(x => Number.isFinite(x) && x >= 0 && x <= 1)
            )
                throw Error('Invalid self-play checkpoint');
            this.hall = hall.map(net => clone(validate(net)));
            const parent = arm === 'capacity' && !state.system ? widen(state.model, state.optimizer, init) : state;
            this.members[0].model = clone(validate(parent.model));
            this.members[0].optimizer = new Optimizer(units(parent.model));
            this.members[0].optimizer.restore(parent.optimizer);
            if (arm === 'credit') this.critic = new Critic(baseline, state.critic);
            this.members[0].baseline = baseline.slice();
            this.played = games;
            while (this.draws < draws) this.rng();
        }
        const resume = spec.resumeDemo;
        if ((resume || spec.saveDemoState) && method !== 'imitation') throw Error('Expected imitation training');
        if (resume) {
            if (resume.init !== init) throw Error('Wrong demonstration initialization');
            this.members[0].model = clone(validate(resume.model));
            this.members[0].optimizer.restore(resume.optimizer);
        }
    }
    start(round: number) {
        this.teacher = round < this.spec.demonstrations;
        const game = Math.max(0, round - this.spec.demonstrations);
        const i = (this.learner = Math.floor(game / 8) % this.members.length);
        const own = this.members[i].model;
        this.opponent = 'self';
        this.rivalIndex = undefined;
        if (this.teacher) {
            this.opponent = 'v12';
            return { own };
        }
        if (this.spec.populationPlan) {
            // Preserve the existing RNG position even though the external plan
            // supplies opponents. A pair shares one opponent across both seats.
            if (Math.floor(game / 8) % 4 === 2) this.rng();
            const { pairs, pool } = this.spec.populationPlan;
            const index = pairs[Math.floor(game / 2)];
            if (index === undefined) throw Error('Missing population pair');
            if (index === -1) return { own, rival: own };
            this.opponent = 'population';
            this.rivalIndex = index;
            return { own, rival: pool[index] };
        }
        if (this.hall.length && Math.floor(game / 8 / this.members.length) % 4 === 2) {
            this.opponent = 'archive';
            const pool = this.spec.rivals ?? this.hall;
            const index = Math.floor(this.rng() * pool.length);
            if (this.spec.rivals) this.rivalIndex = index;
            const rival = pool[index];
            const drill = this.spec.prayer === 'drill' || this.spec.prayer === 'practice';
            return { own, rival: drill ? castingRival(rival) : rival };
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
    finish(
        round: number,
        actor: ZeroActor,
        deathmatch: boolean,
        alive: boolean,
        win: boolean,
        timeout: boolean,
        incoming?: Attack[]
    ) {
        // Normalize terminal scores before computing the policy gradient.
        const score = timeout ? 0 : deathmatch ? +win : (+win + 0.8 * +alive) / 1.8;
        const m = this.members[this.learner],
            mode = +deathmatch;
        const gain = this.teacher ? 1 : score - m.baseline[mode];
        if (!!this.spec.prayer !== !!incoming) throw Error('Missing or unexpected prayer audit');
        const prayer = incoming && prayerTargets(actor, incoming);
        this.observations?.push(actor.frames.map(f => ({
            x: f.input.slice(0, INPUT), allowed: f.p.map(p => p > 0)
        })));
        backward(
            m.model.weights,
            actor.frames,
            this.spec.discovery
                ? advantages(this.spec.discovery, actor.frames, mode, score, m.baseline[mode])
                : this.critic?.finish(actor.frames, mode, score) ?? gain,
            m.optimizer.grad,
            this.spec.prayer === 'practice' ? prayer?.targets : undefined,
            this.temperature
        );
        if (!this.teacher) {
            this.played++;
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
            this.beforeRL = clone(m.model);
            if (this.spec.saveDemoState) {
                this.demoState = { init: this.spec.init, model: this.beforeRL, optimizer: m.optimizer.snapshot() };
            }
            this.hall.push(clone(m.model));
            m.optimizer = new Optimizer();
        }
        if (after > 0 && after % (this.members.length * this.spec.generation) === 0) this.select(round + 1);
        return {
            score,
            win,
            alive,
            timeout,
            member: this.learner,
            opponent: this.opponent,
            orders: actor.counts,
            rivalIndex: this.rivalIndex,
            prayer: prayer?.stats
        };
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
        const learner = this.members[0];
        if (this.spec.saveRLState && (!this.played || this.played % 64)) throw Error('Partial generation');
        const rollout = this.spec.saveRLState
            ? {
                  system: this.spec.system,
                  critic: this.critic?.weights.map(w => w.slice()),
                  model: clone(learner.model),
                  init: this.spec.init,
                  optimizer: learner.optimizer.snapshot(),
                  games: this.played,
                  draws: this.draws,
                  baseline: learner.baseline.slice(),
                  hall: this.hall.map(clone)
              }
            : undefined;
        return {
            observations: this.observations,
            checkpoint: clone(this.members[this.champion].model),
            beforeRL: this.beforeRL,
            demoState: this.demoState,
            rollout,
            history: this.history,
            updates: this.updates
        };
    }
}
