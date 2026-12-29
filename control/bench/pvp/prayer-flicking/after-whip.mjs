// Research only. Call once per nonterminal view after the frozen policy,
// before sending any extras. Return true if a cycle was attempted.
export function afterWhip() {
    let restore = false;
    return (tick, v, batch, primary) => {
        const active = v.active;
        if (restore) {
            restore = false;
            const missing = [10, 11].filter(p => !active.includes(p) && !batch.some(a => a.pray === p));
            if (v.points && missing.length + batch.length + Number(!!primary) <= 5)
                batch.unshift(...missing.map(pray => ({ pray })));
        }
        if (primary || v.swing !== 4151 || v.foe.distance !== 1 || !v.points ||
            v.hp < 25 || (v.foe.hp ?? 0) < 25 || active.length !== 3 ||
            !active.includes(10) || !active.includes(11)) return false;
        const overhead = active.find(p => p >= 12 && p <= 14);
        if (!overhead || batch.some(a => a.equip === undefined && !(a.pray >= 12 && a.pray <= 14))) return false;
        const gear = batch.filter(a => a.equip !== undefined);
        if (gear.length > 1 || batch.length - gear.length > 1) return false;
        const next = batch.find(a => a.pray)?.pray ?? overhead;
        batch.splice(0, batch.length, ...[10, 11, overhead, next].map(pray => ({ pray })), ...gear);
        restore = true;
        return true;
    };
}
