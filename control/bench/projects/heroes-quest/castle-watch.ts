// Read-only evidence from the native judge. Never advance the clock, team counters or inventories.
const { HEROES_PICKAXE_ACTOR: actor, HEROES_PICKAXE_WORLD: config, NODE_PROFILE, LOGIN_SERVER } = process.env;
if (!actor || !/^sp[0-9a-f]{9}$/.test(actor) || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    LOGIN_SERVER !== 'false' || !config || JSON.parse(config).kind !== 'active-match')
    throw new Error('Expected a private Castle Wars match');
const engine = process.cwd() + '/src';
const { default: World } = await import(engine + '/engine/World');
const { default: InvType } = await import(engine + '/cache/config/InvType');
const { default: VarNpcType } = await import(engine + '/cache/config/VarNpcType');
const rival = 'rp' + actor.slice(2);
type Player = {x:number;z:number;level:number;getVar(id:number):unknown;invTotal(inv:number,id:number):number};
let judge: {getVar(id:number): unknown} | undefined;
let home: Player | undefined, away: Player | undefined, last = -1, phase = 'pending';
const watch = setInterval(() => {
    if (last===World.currentTick) return;
    last = World.currentTick;
    const count = World.getTotalPlayers();
    if (count > 2) throw new Error('Unexpected player in private match');
    const a = World.getPlayerByUsername(actor), b = World.getPlayerByUsername(rival);
    if (!a || !b) {
        if (home) throw new Error('Lost a participant during Castle Wars');
        return;
    }
    home ??= a;
    away ??= b;
    if (home!==a || away!==b || a.getVar(188)!==1 || count!==2) throw new Error('Unexpected match identity or quest stage');
    if (!judge) {
        for (const npc of World.npcs) if (npc.type===1526 && npc.isActive) {
            if (judge) throw new Error('More than one Castle Wars judge');
            judge = npc;
        }
        if (!judge) throw new Error('Missing Castle Wars judge');
    }
    const clock = Number(judge.getVar(VarNpcType.getId('npc_int')));
    const session = Number(judge.getVar(VarNpcType.getId('npc_int2')));
    const inv = InvType.getId('inv'), worn = InvType.getId('worn');
    const read = (p: Player) => ({
        tile:[p.x,p.z,p.level], team:p.getVar(376), timer:p.getVar(380),
        sara:p.invTotal(worn,4041), zam:p.invTotal(worn,4042), pick:p.invTotal(inv,1265),
        ticket:p.invTotal(inv,4067),
    });
    const hero = read(a), opponent = read(b);
    function record(event: string) {
        phase = event;
        console.log('[heroes-pickaxe] ' + JSON.stringify({name:'heroes-castle-match',event,tick:last,
            clock,session,hero,opponent,players:count,stage:a.getVar(188)}));
    }
    if (opponent.pick || hero.pick>1) throw new Error('Wrong pickaxe owner or excess quantity');
    if (phase==='pending' && clock>0 && clock<100 && hero.sara && opponent.zam) record('warmup');
    else if (phase==='warmup' && clock>100 && a.level===1 && b.level===1) record('started');
    else if (phase==='started' && a.level===0 && a.x===2425 && a.z===3077 && !hero.pick) record('ready');
    else if (phase==='ready' && hero.pick===1) record('acquired');
    else if (phase==='acquired' && clock>=480 && clock<=500) record('late');
    else if (phase==='late' && hero.ticket===1 && opponent.ticket===1 && !hero.sara && !opponent.zam) {
        record('ended');
        clearInterval(watch);
    }
}, 30);
watch.unref();
export {};
