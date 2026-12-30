// Post-hoc replay of the final bank visit on the long test seed.
// Use the logged previous action, observed quantities and pending fields.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Agent, rng, type Obs, type Option } from '../leg2/actor';
import { menu } from '../leg3/explain';
const root = import.meta.dir + '/results/';
const logs = JSON.parse(gunzipSync(readFileSync(root + 'orders.json.gz')).toString());
const model = JSON.parse(readFileSync(root + 'interface.json', 'utf8'));
type Order = [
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
const visits = [];
for (const [key, rows] of Object.entries(logs) as [string, Order[]][]) {
    if (!key.startsWith('interface-')) continue;
    let last = rows.length;
    while (last > 0 && rows[last - 1]![6]) last--;
    if (rows.length - last < 2) continue;
    const tail = rows.slice(last);
    const commands: Record<string, number> = {};
    let changed = 0,
        withInventory = 0,
        withUI = 0;
    for (const r of tail) {
        const a = r[8];
        const kind = [a.kind, a.id, a.amount].join('/');
        commands[kind] = (commands[kind] ?? 0) + 1;
        if (r[9]) {
            withInventory++;
            if (JSON.stringify(a) !== JSON.stringify(r[10])) changed++;
        }
        if (r[11]) withUI++;
    }
    const probes = [];
    for (let i = 1; i < Math.min(tail.length, 7); i++) {
        const [tick, x, z, actualHP, gp, food, bank, , , pending, , ui] = tail[i]!;
        const prev: Option = tail[i - 1]![8];
        // Only availability of each transfer size matters beyond 10 banked GP.
        const opts = menu(gp, food, 58000);
        for (const hp of [39, 55, 75, 90, 99]) {
            const s: Obs = {
                x,
                z,
                hp,
                food,
                gp,
                bank,
                stun: false,
                pending: pending ?? undefined,
                ui: ui ?? undefined,
            };
            const agent = new Agent(model),
                draw = rng(4212);
            const choices: Record<string, number> = {};
            for (let n = 0; n < 1000; n++) {
                agent.prev = prev;
                agent.last = s;
                const a = agent.choose(s, opts, draw, 0.1).a;
                const label = [a.kind, a.id, a.amount].join('/');
                choices[label] = (choices[label] ?? 0) + 1;
            }
            probes.push({ tick, actualHP, hp, food, choices });
        }
    }
    visits.push({
        key,
        start: tail[0]![0],
        end: tail.at(-1)![0],
        length: tail.length,
        commands,
        withInventory,
        changed,
        withUI,
        probes,
    });
}
writeFileSync(root + 'visit.json', JSON.stringify(visits, null, 2) + '\n');
