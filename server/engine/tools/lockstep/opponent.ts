import { weapon } from './forecast.js';
import type { MobileView } from './tactics.js';

// The first columns describe a single snapshot. Later columns require a
// history, rebuilt from one fighter's Lite view at the start of every duel.
export const snapshotWidth = 10;
export function profile() {
    let prior: MobileView | undefined;
    let lastMark = -99,
        interval = 99,
        lastOutgoing = -99,
        lastRise = -99,
        lastSpell = -99;
    let ourSwitch = 0,
        theirSwitch = 0,
        prayerTick = 0,
        changes = 0,
        rises = 0;
    let priorHp = -1,
        lowestRise = 100,
        lastDouble = -99,
        doubles = 0;
    let firstPrayer = -1,
        lastWeapon = -1,
        lastProtection = -1;
    let previousGap = 0,
        recentDamage = 0,
        recentThreat = 0,
        progress = 0;
    return (tick: number, v: MobileView) => {
        const f = v.foe;
        const hp = f.hp ?? -1;
        const overhead = [8, 16, 32].indexOf(v.overhead ?? 0) + 1;
        const style = weapon(f.weapon);
        const self = weapon(v.weapon);
        const incoming = v.hits.filter(h => h.type === 'damage_taken');
        const dealt = v.hits.filter(h => h.type === 'damage_dealt');
        if (incoming.length) {
            interval = Math.min(99, tick - lastMark);
            lastMark = tick;
            if (incoming.length > 1) {
                lastDouble = tick;
                doubles++;
            }
        }
        if (v.incoming) lastSpell = tick;
        if (dealt.length) lastOutgoing = tick;
        if (prior) {
            if (prior.weapon !== v.weapon) ourSwitch = tick;
            if (prior.foe.weapon !== f.weapon) {
                lastWeapon = weapon(prior.foe.weapon);
                theirSwitch = tick;
            }
            if (prior.overhead !== v.overhead) {
                prayerTick = tick;
                lastProtection = [8, 16, 32].indexOf(prior.overhead ?? 0) + 1;
                changes++;
                if (firstPrayer < 0) firstPrayer = tick;
            }
            if (prior.foe.hp !== null && hp > prior.foe.hp) {
                lastRise = tick;
                lowestRise = Math.min(lowestRise, prior.foe.hp);
                rises++;
            }
            progress = prior.foeZ! - v.foeZ!;
        }
        if (hp >= 0) priorHp = hp;
        recentDamage = recentDamage * 0.75 + dealt.reduce((a, h) => a + h.damage, 0);
        recentThreat = recentThreat * 0.75 + incoming.reduce((a, h) => a + h.damage, 0);
        const age = (t: number) => Math.min(30, tick - t);
        const x = [
            hp,
            v.hp,
            f.distance,
            style,
            self,
            overhead,
            +(f.weapon === 1231),
            +(v.weapon === 1231),
            +!!v.breakContact,
            +!!v.incoming,
            age(lastMark),
            interval,
            age(lastOutgoing),
            age(lastRise),
            age(lastSpell),
            age(ourSwitch),
            age(theirSwitch),
            age(prayerTick),
            changes,
            rises,
            priorHp,
            lowestRise,
            age(lastDouble),
            doubles,
            firstPrayer,
            lastWeapon,
            lastProtection,
            prior ? f.distance - previousGap : 0,
            Math.round(recentDamage),
            Math.round(recentThreat),
            progress,
            tick,
            +(overhead === self + 1)
        ];
        prior = v;
        previousGap = f.distance;
        return x;
    };
}

export type OpponentModel = Record<'retreat' | 'meal' | 'prayer' | 'hit' | 'special', number[][]>;

export function probabilities(nodes: number[][], x: number[]) {
    let i = 0;
    for (let depth = 0; depth <= 14; depth++) {
        const node = nodes[i];
        if (node[0] === -1) return node.slice(1);
        if (!Number.isFinite(x[node[0]])) throw Error('Unknown opponent feature');
        i = x[node[0]] <= node[1] ? node[2] : node[3];
    }
    throw Error('Opponent tree exceeds trained depth');
}

export function opponentForecast(model: OpponentModel) {
    const update = profile();
    return (tick: number, view: MobileView) => {
        const x = update(tick, view);
        return {
            retreat: view.breakContact ? probabilities(model.retreat, x)[1] : 0,
            meal: probabilities(model.meal, x)[1],
            prayer: probabilities(model.prayer, x),
            hit: probabilities(model.hit, x)[1],
            special: probabilities(model.special, x)[1]
        };
    };
}
