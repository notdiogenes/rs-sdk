// Closed-loop approximation from the prior failure. No updates, no training scores.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Agent, rng, type Policy, type Option, type Obs } from '../leg2/actor';
import { Pending } from '../leg3/pending';
import { menu } from '../leg3/explain';
import { History } from './history';
import assert from 'node:assert/strict';

type Row = [
    number,
    number,
    number,
    number,
    number,
    number,
    boolean,
    number,
    Option,
    number[] | null,
    Option | null,
    number[] | null,
    Option | null,
];
const prior = import.meta.dir + '/../leg4/results/';
const logs = JSON.parse(gunzipSync(readFileSync(prior + 'orders.json.gz')).toString());
const rows: Row[] = logs['interface-1935206043'];
const first = rows.findIndex((r) => r[0] === 3785);
const [tick, x, z, hp, gp, food, open] = rows[first]!;
assert.deepEqual([tick, hp, gp, food, open], [3785, 99, 3200, 0, true]);
const before = rows.slice(first - 8, first);

export function visit(m: Policy, lag: number, seed: number) {
    const agent = new Agent(m),
        draw = rng(seed),
        pending = new Pending(),
        memory = new History();
    for (const r of before) {
        memory.observe(r[5], r[4]);
        memory.sent(r[8]);
        agent.prev = r[8];
        agent.last = { x: r[1], z: r[2], hp: r[3], food: r[5], gp: r[4], bank: r[6], stun: false };
    }
    let held = gp,
        bank = 54800,
        sharks = food,
        stock = 992;
    let seen = { held, bank, sharks };
    const queue: { due: number; state: typeof seen }[] = [];
    const sample: string[] = [];
    let time = 0;
    for (let i = 0; i < 128; i++) {
        while (queue.length && queue[0]!.due <= time) seen = queue.shift()!.state;
        const s: Obs = {
            x,
            z,
            hp,
            food: seen.sharks,
            gp: seen.held,
            bank: true,
            stun: false,
            pending: pending.observe(time, seen.sharks, seen.held),
            history: memory.observe(seen.sharks, seen.held),
        };
        const { a, span } = agent.choose(s, menu(seen.held, seen.sharks, seen.bank), draw, 0.1);
        if (i < 10) sample.push([a.kind, a.id, a.amount].filter((v) => v !== undefined).join('/'));
        if (a.kind === 'close')
            return { closed: true, sharks, secured: bank > 54800 && stock < 992, decisions: i + 1, time, sample };
        pending.sent(a, time);
        memory.sent(a);
        const cap = a.amount === -1 ? Infinity : (a.amount ?? 1);
        const prevFood = sharks,
            prevGp = held;
        if (a.kind === 'deposit') {
            if (a.id === 995) held -= Math.min(held, cap);
            else sharks -= Math.min(sharks, cap);
        }
        if (a.kind === 'withdraw') {
            if (a.id === 995) {
                if (held || sharks < 28) held += Math.min(bank, cap);
            } else sharks += Math.min(stock, cap, 28 - sharks - Number(held > 0));
        }
        bank = 54800 + gp - held;
        stock = 992 - sharks;
        if (sharks !== prevFood || held !== prevGp)
            queue.push({ due: time + lag + 1, state: { held, bank, sharks } });
        time += span;
    }
    return { closed: false, sharks, secured: false, decisions: 128, time, sample };
}
