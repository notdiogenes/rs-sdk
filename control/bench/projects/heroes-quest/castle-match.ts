// Prior task only. The normal tool controller owns the table interaction, match exit and onward travel.
import { runScript } from '../../../../sdk/runner';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^(sp|rp)[0-9a-f]{9}$/.test(BOT_USERNAME ?? '')) throw new Error('Private Castle Wars pair required');
const hero = BOT_USERNAME!.startsWith('sp'), cloak = hero ? 4041 : 4042;
const result = await runScript(async ({ sdk, bot }) => {
    const first = sdk.getState();
    if (!first?.player || first.equipment.length || first.inventory.length !== (hero ? 8 : 0))
        throw new Error('Unexpected team loadout');
    const lifeId = first.player.lifeId;
    function state() {
        const s = sdk.getState(), p = s?.player;
        if (!s?.inGame || !p || p.isDead || p.lifeId !== lifeId || p.hp <= 0 || sdk.getStateAge() >= 2000 ||
            s.inventory.some(i => i.id === 1265)) throw new Error('Changed player or unexpected pickaxe in setup');
        return s;
    }
    const at = (x:number,z:number,level:number,radius=0) => {
        const p = state().player!;
        return p.level === level && Math.max(Math.abs(p.worldX-x),Math.abs(p.worldZ-z)) <= radius;
    };
    const wearing = () => state().equipment.some(i => i.slot === 1 && i.id === cloak && i.count === 1);
    async function wait(until: () => boolean, budget: number | null, step: string) {
        const start = state().tick;
        while (!until()) {
            if (budget !== null && state().tick - start > budget) throw new Error('No Castle Wars ' + step);
            await sdk.waitForTicks(budget === null ? 3 : 1);
        }
        const s = state(), p = s.player!;
        console.log('[heroes-castle] ' + JSON.stringify({ step, tick:s.tick, lifeId, tile:[p.worldX,p.worldZ,p.level],
            cloak: wearing() ? cloak : 0, ticket:s.inventory.find(i => i.id === 4067)?.count ?? 0 }));
    }
    async function click(id:number, x:number, z:number, level:number, text:string) {
        const loc = (await sdk.scanNearbyLocs(12)).find(l => l.id===id && l.x===x && l.z===z &&
            l.level===level && l.reachable!==false && l.optionsWithIndex.some(o=>o.opIndex===1 && o.text===text));
        if (!loc || state().player!.level!==level || !(await sdk.sendInteractLoc(x,z,id,1)).success)
            throw new Error('Missing Castle Wars location ' + id);
    }
    const z = hero ? 3096 : 3082;
    if (!at(2438,z,0)) throw new Error('Unexpected portal start');
    await click(hero ? 4387 : 4388,2436,z,0,'Enter');
    await wait(() => wearing() && (hero ? at(2381,9489,0,7) : at(2422,9524,0,7)), 25, 'waiting');
    await wait(() => wearing() && (hero ? at(2427,3076,1,4) : at(2372,3131,1,4)), null, 'active');
    if (!hero) {
        await wait(() => !wearing() && at(2441,3090,0,2) && state().inventory.length === 1 &&
            state().inventory[0]?.id===4067 && state().inventory[0]?.count===1, null, 'draw');
        return;
    }
    await click(4469,2422,3076,1,'Pass');
    await wait(() => at(2422,3076,1), 25, 'barrier');
    await click(4415,2419,3080,1,'Climb');
    await wait(() => at(2419,3077,0), 25, 'stairs');
    if (!(await bot.walkTo(2425,3077,0)).success) throw new Error('Could not navigate into the supply room');
    await wait(() => at(2425,3077,0) && wearing() && state().nearbyLocs.some(l =>
        l.id===4464 && l.x===2426 && l.z===3077 && l.level===0 && l.reachable!==false &&
        l.optionsWithIndex.some(o=>o.opIndex===1 && o.text==='Take-from')), 15, 'table');
}, { printState:false });
if (!result.success) process.exitCode = 1;
