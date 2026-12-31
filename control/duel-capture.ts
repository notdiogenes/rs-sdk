import type { DuelCapture, Snapshot } from '../server/engine/tools/lockstep/duel-port';

export const versions = {
    stride: 'v15', guided: 'v15.1', loadout: 'v15.2', switches: 'v15.3',
    v16: 'v16', v161: 'v16.1', v164: 'v16.4', v165: 'v16.5', 'break-contact': 'v14'
} as const;
export type BrowserModel = keyof typeof versions;
export function browserModel(id: string): BrowserModel {
    return Object.hasOwn(versions, id) ? id as BrowserModel : 'stride';
}
export const maxFrames = 6000;
export const partBytes = 4000;
export const maxParts = 512;

type Result = Parameters<DuelCapture['result']>[0] | 'unknown';
type Settings = { mode: string; model: string; safety: number };
type Frame = ReturnType<typeof observe> & {
    orders: { action: Parameters<DuelCapture['order']>[0]; result: string; reason?: string }[];
    manual: [string, ...number[]][];
    record?: string;
    readout?: string;
};
export type Duel = {
    id: string; start: number; player: string; opponent: string; revision: string;
    result: Result; gaps: number; truncated: boolean; frames: Frame[];
};

// Only copy combat fields. Snapshot may also contain bystanders, functions and live entities.
function observe(v: Snapshot, tick: number, elapsed: number, settings: Settings) {
    const c = v.combat!;
    const foe = v.nearby?.find(p => p.key === v.duel!.opponent);
    return {
        tick, elapsed, ...settings, rules: c.rules, blocked: v.blocked, npc: v.npc,
        self: {
            slot: c.selfSlot, x: c.x, z: c.z, level: c.level, face: v.selfFace, hp: v.hp, maxHp: v.maxHp,
            prayer: v.prayer, basePrayer: v.basePrayer, active: v.active, base: c.base, effective: c.effective,
            attack: v.attack, ranged: v.ranged, magic: v.magic, ancient: v.ancient, magicTab: c.magicTab,
            autocast: !!v.autoSpell, native: v.native, rapid: c.rapid, energy: c.energy, special: v.special,
            weapon: v.weapon, worn: c.worn, pack: v.pack, quest440: c.quest?.(440) ?? null,
            animation: c.animation, impact: c.impact, effect: v.effect, cycles: v.cycles, types: v.types, damage: c.damage
        },
        foe: {
            slot: v.duel!.slot, x: c.foeX, z: c.foeZ, hp: c.foeHp, maxHp: c.foeMax,
            targeting: v.threats.some(t => t.key === v.duel!.opponent), weapon: foe?.weapon,
            worn: c.foeWorn, overhead: foe?.overhead, animation: foe?.animation,
            castEffect: foe?.castEffect, projectile: foe?.projectile, distance: foe?.distance,
            cycles: c.foeCycles, types: c.foeTypes, damage: c.foeDamage
        }
    };
}

export function duelCapture(player: string, revision: string, save: (fight: Duel) => void,
    status: (message: string) => void = () => {}): DuelCapture {
    let settings = { mode: 'manual', model: '', safety: 50 };
    let duel: Duel | undefined;
    let current: Frame | undefined;
    let key = '', missing = 0, index = 0, openingGaps = 0;
    let ended = false;
    function finish() {
        const completed = duel;
        duel = current = undefined;
        ended = true;
        if (completed?.frames.length) save(completed);
    }
    return {
        get active() { return !!duel || ended; },
        settings(mode, model, safety) {
            settings = { mode, model: mode === 'full' ? versions[browserModel(model)] : '', safety };
        },
        tick(v) {
            current = undefined;
            // Result packets and the hint reset may straddle a PLAYER_INFO boundary.
            if (!v?.duel?.started) {
                ended = false;
                openingGaps = 0;
                if (duel && (duel.result !== 'unknown' || ++missing >= 5)) finish();
                return;
            }
            if (ended) return;
            const d = v.duel;
            if (duel && d.opponent && d.opponent !== key) {
                duel.gaps++;
                finish();
                return;
            }
            if (!d.opponent || !v.combat) {
                if (duel) { duel.gaps++; index++; }
                else openingGaps++;
                return;
            }
            if (!duel) {
                key = d.opponent;
                const start = Date.now();
                index = openingGaps;
                missing = 0;
                duel = { id: start + '-' + crypto.randomUUID(), start, player, revision,
                    opponent: key.slice(key.indexOf('/') + 1), frames: [], gaps: openingGaps, truncated: false, result: 'unknown' };
                status('Recording in-game duel');
            }
            if (v.combat.rules !== duel.frames[0]?.rules && duel.frames.length) {
                duel.gaps++;
                finish();
                return;
            }
            if (missing) { duel.gaps += missing; index += missing; missing = 0; }
            if (duel.frames.length >= maxFrames) { duel.truncated = true; return; }
            current = { ...observe(v, index++, Math.max(0, Date.now() - duel.start), settings), manual: [], orders: [] };
            duel.frames.push(current);
        },
        result(kind) {
            if (!duel) return;
            if (duel.result === 'unknown') duel.result = kind;
            // Game result messages follow the last combat update. Never sample restored lobby stats.
            finish();
        },
        manual(kind, ...args) {
            if (!current || !duel) return;
            if (current.manual.length >= 64) { duel.truncated = true; return; }
            current.manual.push([kind, ...args]);
        },
        decision(record, readout) {
            if (current) { current.record = record; current.readout = readout; }
        },
        order(action, result, reason) { current?.orders.push({ action, result, reason }); }
    };
}
