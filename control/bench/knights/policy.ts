import type { BotWorldState, BotAction, ActionResult } from '../../../sdk/types';
import type { BotSDK } from '../../../sdk';

export const kinds = ['wait', 'walk', 'pick', 'open', 'eat', 'close', 'deposit', 'withdraw'] as const;
type Kind = (typeof kinds)[number];
type Choice = { kind: Kind; x?: number; z?: number; id?: number; slot?: number; op?: number; amount?: number };
type State = BotWorldState & { player: NonNullable<BotWorldState['player']> };
export const count = (items: { id: number; count: number }[], id: number) =>
    items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0);

// Match the action vocabulary to the local fixture. No ordering or priority among choices.
export function choices(s: State) {
    const list: Choice[] = [{ kind: 'wait' }];
    if (s.bank.isOpen) {
        list.push({ kind: 'close' });
        for (const kind of ['deposit', 'withdraw'] as const) {
            const items = kind === 'deposit' ? s.inventory : s.bank.items;
            for (const item of items.filter((i, j) => items.findIndex((t) => t.id === i.id) === j)) {
                const n = count(items, item.id);
                for (const amount of [1, 5, 10, -1])
                    if (amount === -1 || amount < n) list.push({ kind, id: item.id, slot: item.slot, amount });
            }
        }
        return list;
    }
    if (s.modalInterface !== -1 || s.dialog?.isOpen) list.push({ kind: 'close' });
    for (const target of s.nearbyNpcs) {
        const opt = target.optionsWithIndex.find((o) => /^pickpocket$/i.test(o.text));
        if (opt && target.name === 'Knight of Ardougne')
            list.push({ kind: 'pick', id: target.index, op: opt.opIndex, x: target.x, z: target.z });
    }
    for (const obj of s.nearbyLocs) {
        for (const opt of obj.optionsWithIndex.filter((o) => /^(bank|use.quickly|use)$/i.test(o.text)))
            if (/^bank booth$/i.test(obj.name))
                list.push({ kind: 'open', id: obj.id, op: opt.opIndex, x: obj.x, z: obj.z });
    }
    const food = s.inventory.find((i) => i.id === 385);
    const eat = food?.optionsWithIndex.find((o) => /^eat$/i.test(o.text));
    if (food && eat) list.push({ kind: 'eat', slot: food.slot, op: eat.opIndex });
    // Uniform grid across East Ardougne plus short relative moves.
    for (const x of [2645, 2655, 2665, 2675])
        for (const z of [3283, 3293, 3303, 3313]) list.push({ kind: 'walk', x, z });
    for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ] as const)
        list.push({ kind: 'walk', x: s.player.worldX + dx, z: s.player.worldZ + dz });
    return list;
}

export async function execute(sdk: BotSDK, a: Choice) {
    // Local harness only. Emit a single normal client action without the SDK's
    // high-level route planner selecting approach tiles or retrying it.
    const client = sdk as unknown as { sendPacket(action: BotAction): Promise<ActionResult> };
    switch (a.kind) {
        case 'wait':
            return;
        case 'walk':
            return sdk.sendWalk(a.x!, a.z!);
        case 'pick':
            return client.sendPacket({
                type: 'interactNpc',
                npcIndex: a.id!,
                optionIndex: a.op!,
                reason: 'local policy',
            });
        case 'open':
            return client.sendPacket({
                type: 'interactLoc',
                x: a.x!,
                z: a.z!,
                locId: a.id!,
                optionIndex: a.op!,
                reason: 'local policy',
            });
        case 'eat':
            return sdk.sendUseItem(a.slot!, a.op!);
        case 'close':
            return sdk.sendCloseModal();
        case 'deposit':
            return sdk.sendBankDeposit(a.slot!, a.amount!);
        case 'withdraw':
            return sdk.sendBankWithdraw(a.slot!, a.amount!);
    }
}

const width = 25;
export function fresh() {
    return { weights: Array(kinds.length * width).fill(0) as number[], updates: 0 };
}
export type Model = ReturnType<typeof fresh>;

export class Actor {
    private trace = fresh().weights;
    private previous?: Choice;
    private last?: [number, number];
    constructor(
        public model: Model,
        private seed: number,
    ) {}
    private draw() {
        this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }
    act(s: State) {
        const actions = choices(s);
        const { worldX: x, worldZ: z, hp } = s.player;
        const gp = count(s.inventory, 995);
        const food = count(s.inventory, 385);
        const seen = (kind: Kind) => +actions.some((a) => a.kind === kind);
        const context = [
            1,
            hp / 99,
            food / 28,
            +!!food,
            Math.tanh(gp / 10000),
            +!!gp,
            +s.bank.isOpen,
            seen('pick'),
            seen('open'),
            (x - 2660) / 30,
            (z - 3298) / 30,
            +(this.last !== undefined && (this.last[0] !== x || this.last[1] !== z)),
            +s.gameMessages.some((m) => m.type === 0 && m.tick >= s.tick - 4 && /stunned|fail to pick/i.test(m.text)),
        ];
        const rows = actions.map((a) => {
            const dx = (a.x ?? x) - x,
                dz = (a.z ?? z) - z;
            const f = [
                ...context,
                +(this.previous?.kind === a.kind),
                dx / 32,
                dz / 32,
                Math.min(1, Math.max(Math.abs(dx), Math.abs(dz)) / 20),
                Math.tanh(((a.x ?? x) - 2660) / 12),
                Math.tanh(((a.z ?? z) - 3298) / 12),
                +(a.id === 995),
                +(a.id === 385),
                +(a.amount === -1),
                (a.amount ?? 0) / 10,
                +(this.previous?.kind === a.kind && this.previous?.id === a.id),
                (a.op ?? 0) / 2,
            ];
            const offset = kinds.indexOf(a.kind) * width;
            const logit = f.reduce((v, u, i) => v + u * this.model.weights[offset + i]!, 0);
            // Equal prior mass per command family, independent of entity count.
            return { a, f, offset, logit: logit - Math.log(actions.filter((b) => b.kind === a.kind).length) };
        });
        const max = Math.max(...rows.map((r) => r.logit));
        const ps = rows.map((r) => Math.exp(r.logit - max));
        const sum = ps.reduce((a, b) => a + b);
        let u = this.draw() * sum;
        const j = ps.findIndex((v) => (u -= v) <= 0);
        for (const [i, r] of rows.entries()) {
            const scale = +(i === j) - ps[i]! / sum;
            for (let k = 0; k < width; k++) this.trace[r.offset + k] = this.trace[r.offset + k]! + scale * r.f[k]!;
        }
        this.last = [x, z];
        if (!actions[j]) throw Error('Invalid policy distribution');
        return (this.previous = actions[j]);
    }
    // Online likelihood-ratio gradient with a decaying eligibility trace.
    learn(reward: number, elapsed: number) {
        const decay = Math.pow(0.9, elapsed);
        for (let k = 0; k < this.trace.length; k++) {
            const v = this.model.weights[k]! + 0.012 * reward * this.trace[k]!;
            this.model.weights[k] = Math.max(-2, Math.min(2, v));
            this.trace[k] = this.trace[k]! * decay;
        }
        this.model.updates++;
    }
}
