import { escapeScores } from './arena-rules.js';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type Player from '#/engine/entity/Player.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import Protocol from '#/network/game/client/ClientGameProt.js';
import repository from '#/network/game/client/ClientGameProtRepository.js';
import { combatAudit } from './combat-audit.js';
import { observe } from './duel-client.js';
import type { Pair } from './gear.js';

type Match = { group: string; gear: Pair; mid?: boolean; deep: boolean; deathmatch: boolean; safety: number; generation?: number };
type Input = { kind: string; handled: boolean; [key: string]: number | boolean | string };
const scored = new Set(['You win by KO', 'Bot wins by KO', 'Double KO', 'You escaped', 'Bot escaped', 'Both escaped', 'Contact lost · draw']);

// Only decoded gameplay messages. No player names, chat, credentials or raw packets.
function inputs(players: Player[], receive: (side: number, input: Input) => void) {
    const undo: (() => void)[] = [];
    for (const [kind, prot] of Object.entries(Protocol)) {
        if (!/^(OPPLAYER[1-5T]|OPHELD[1-5]|INV_BUTTON[1-5]|IF_BUTTON|MOVE_(GAME|MINIMAP|OP)CLICK)$/.test(kind)) continue;
        const handler = repository.getHandler(prot);
        if (!handler) continue;
        const original = handler.handle;
        handler.handle = function (message, player) {
            const handled = original.call(this, message, player);
            const side = players.indexOf(player);
            if (side >= 0) {
                const item: Input = { kind, handled };
                for (const key of ['op','com','obj','slot','spellCom','ctrlHeld'] as const) {
                    const value = Reflect.get(message, key);
                    if (Number.isInteger(value)) item[key] = value;
                }
                const dest = Reflect.get(message, 'path')?.at(-1);
                if (Number.isInteger(dest?.x) && Number.isInteger(dest?.z)) Object.assign(item, { x: dest.x, z: dest.z });
                receive(side, item);
            }
            return handled;
        };
        undo.push(() => { handler.handle = original; });
    }
    return () => undo.forEach(restore => restore());
}

function hitmarks(p: Player) {
    const marks: number[][] = [];
    if (p.masks & PlayerInfoProt.DAMAGE) marks.push([p.hitmarkType, p.hitmarkDamage]);
    if (p.masks & PlayerInfoProt.DAMAGE2) marks.push([p.hitmark2Type, p.hitmark2Damage]);
    return marks;
}

// Each frame contains both observations and the inputs processed before the
// next observation. Side 0 is the human. Terminal frames have no actions.
export function recordFight(directory: string, spec: Match, players: Player[]) {
    const start = Date.now();
    const read = players.map((p,i) => observe(p, players[1-i], true, spec.gear[i]));
    const frames: { tick: number; views: ReturnType<typeof read[0]>[]; hits: number[][][]; inputs: Input[][] }[] = [];
    const audit = combatAudit(players, 0, true);
    const restore = inputs(players, (side, input) => {
        frames.at(-1)?.inputs[side].push(input);
    });
    const detach = audit.listen();
    return {
        sample(tick: number) {
            if (tick !== frames.length || tick > 750) throw Error('Fight outside capture window');
            frames.push({ tick, views: read.map(fn => fn(tick)), hits: players.map(hitmarks), inputs: [[], []] });
            audit.record(tick, [], []);
        },
        finish(outcome: string) {
            restore();
            const { rolls, valid } = detach();
            if (!scored.has(outcome) || frames.length < 2) return 'discarded';
            const ticks = frames.length - 1;
            const fighters = players.map((_, side) => {
                const attacks = rolls.filter(r => r.side === side);
                const damage = frames.reduce((n, f) => n + f.hits[1-side].reduce((d,[type,hp]) => d + (type === 1 ? hp : 0), 0), 0);
                const styles: Record<string, { attacks: number; accurate: number; protected: number }> = {};
                for (const r of attacks) {
                    const stat = styles[r.style] ??= { attacks: 0, accurate: 0, protected: 0 };
                    stat.attacks++;
                    stat.accurate += Number(r.accurate);
                    stat.protected += Number(r.protected);
                }
                return { damage, dps: Number((damage / (0.4 * ticks)).toFixed(4)), styles,
                    inputs: frames.reduce((n,f) => n + f.inputs[side].length, 0),
                    hp: frames.at(-1)!.views[side].hp, prayer: players[side].levels[5] };
            });
            const id = Date.now() + '-' + randomUUID();
            const summary = { id, schema: 1, source: 'fleet-human', start, tickMs: 400, ticks, outcome,
                escapeScore: spec.deathmatch ? undefined : escapeScores(outcome, spec.safety),
                opponent: spec.group, generation: spec.generation, safety: spec.safety,
                level: spec.mid ? 22 : spec.deep ? 30 : 1, mode: spec.deathmatch ? 'deathmatch' : 'escape',
                kit: spec.gear[0].goondelf ? 'goondelf' : spec.group, valid, human: fighters[0], bot: fighters[1] };
            const data = '{"summary":' + JSON.stringify(summary) + ',\n"frames":' + JSON.stringify(frames) +
                ',"rolls":' + JSON.stringify(rolls) + '}\n';
            if (Buffer.byteLength(data) > 3 * 1024 * 1024) return 'too large';
            mkdirSync(directory, { recursive: true, mode: 0o700 });
            const path = join(directory, id + '.json');
            try {
                writeFileSync(path + '.tmp', data, { mode: 0o600, flag: 'wx' });
                renameSync(path + '.tmp', path);
            } finally {
                rmSync(path + '.tmp', { force: true });
            }
            let bytes = 0;
            const files = readdirSync(directory).filter(f => /^\d{13}-[a-f0-9-]{36}\.json$/.test(f)).sort().reverse();
            files.forEach((file,i) => {
                const old = join(directory, file);
                bytes += statSync(old).size;
                if (i >= 64 || bytes > 32 * 1024 * 1024) rmSync(old, { force: true });
            });
            return valid ? 'saved' : 'review only';
        }
    };
}
