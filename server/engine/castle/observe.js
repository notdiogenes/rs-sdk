// Loaded only by the local benchmark in its disposable engine copy.
// Move to checkpoints without changing the judge, score, flags or rewards.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
const ticks = [];
const cycle = world.cycle.bind(world);
world.cycle = () => {
    const begin = performance.now();
    cycle();
    const elapsed = performance.now() - begin;
    const players = (existsSync('start.ts') ? ['guest1', 'guest2'] : ['arenaone', 'arenatwo']).map(name => world.getPlayerByUsername(name));
    if (!players.every(Boolean)) return;
    ticks.push(elapsed);
    if (world.currentTick % 5 !== 0) return;
    if (existsSync('checkpoint')) {
        const key = readFileSync('checkpoint', 'utf8');
        unlinkSync('checkpoint');
        const [a,b] = players;
        if (key === 'combat') {
            a.teleport(2399, 3103, 0);
            b.teleport(2400, 3103, 0);
        }
        if (key === 'enemy') a.teleport(2371, 3133, 3);
        if (key === 'home') a.teleport(2428, 3074, 3);
        if (key === 'supply') a.teleport(2424, 3073, 0);
        if (key === 'measure') ticks.length = 0;
        if (key === 'finish') writeFileSync('ticks.json', JSON.stringify(ticks));
    }
    writeFileSync('state.json', JSON.stringify(players.map(p => ({
        name:p.username, combat:p.combatLevel, bronze:[1117,1189,1075].every(id=>p.invTotal(94,id)===1), x:p.x, z:p.z, level:p.level, hp:p.levels[3], team:p.vars[376],
        tickets:p.invTotal(93,4067), bandages:p.invTotal(93,4049),
        flag:p.invTotal(94,4039), sword:p.invTotal(94,1321)+p.invTotal(93,1321)
    }))));
};
