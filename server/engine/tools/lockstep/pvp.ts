import { containDeathmatch, EscapeWindow, ESCAPE_CLEAR_TICKS } from './arena-rules.js';
import { ZeroActor } from './zero.js';
import { Exchange } from './zero-transfer.js';
import { League, type Training } from './zero-train.js';
import type { Checkpoint } from './zero-net.js';
import { equipAncients, verifyAncients } from './ice-kit.js';
import { outfit, confirm, mixedFighter, blockedPath } from './mixed-fixture.js';
import { parity } from './combat-fixture.js';
import ClientGameProt from '#/network/game/client/ClientGameProt.js';
import { prepare, initial, routedWalk, session } from './assistant-fixture.js';
import { redFeint } from './red-feint.js';
import { turnFighter } from './turn-fighter.js';
import { arenaOpponent } from './adaptive-opponent.js';
import { kitAction, onKit } from './saradomin.js';
import { decisionLog, stairDecision, successor } from './successor.js';
import { counterplay } from './counterplay.js';
import { installStairs, staircase } from './stair-chase.js';
import { variant, reactiveMage } from './encounter.js';
import { hunter, runner, type Race } from './breakaway.js';
import type { FreezeLog } from './freeze.js';
import { combatAudit } from './combat-audit.js';
import { profile as opponentProfile } from './opponent.js';
import { stepLog } from './walk-under.js';
import { DISTILL_PARAMETERS, STRIDE_PARAMETERS, UNIFIED_PARAMETERS } from './tide.js';
import { arenaMap, EDGE_Z, DEEP, ESCAPE_ROUTES, SOUTH_ROUTE } from './arena-map.js';
import type { MobileView } from './tactics.js';
import { isLineOfSight, isLineOfWalk } from '#/engine/GameMap.js';
import type { Network, Trial } from './forecast.js';
import { spawn, saveName, type Kit, type Pair } from './gear.js';
// Local-only, melee benchmark. No listening socket, login or policy access to a World.
import { readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import type Player from '#/engine/entity/Player.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import { fighter, type View, type MealPolicy } from './duel.js';
import { controller, recorder, type Match } from './experiment.js';
import {
    tactics,
    result,
    type Mobile,
    type MobileAction
} from './tactics.js';
import World from '#/engine/World.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import { MemoryClient, observe, bufferAction } from './duel-client.js';
import Packet from '#/io/Packet.js';
import Environment from '#/util/Environment.js';
import { seedRolls } from './rolls.js';
import { mix, randomStream } from './clock.js';

export function seedPlayers(seed: number, frame: number) {
    const worldSeed = mix(seed, Math.floor(seed / 2 ** 32));
    Math.random = randomStream(mix(worldSeed, frame));
    seedRolls(worldSeed, frame);
}

export async function trainBench(spec: {
    names: string[];
    profile: string;
    out: string;
    seed: number;
    rounds: number;
    schedule?: string;
    replayRunner?: Race['runner'];
    networks?: string;
    gear?: Pair;
    mobile?: Mobile;
    policy?: MealPolicy;
    food: number;
    safety: [number, number];
}) {
    const { names, profile, out, rounds } = spec;
    if (
        profile !== Environment.node.profile ||
        !/^sp[0-9a-f]{16}$/.test(profile) ||
        names.length !== 2 ||
        new Set(names).size !== 2 ||
        names.some(name => !/^sp[0-9a-f]{9}$/.test(name)) ||
        !Number.isSafeInteger(rounds) ||
        rounds < 1 ||
        !Number.isSafeInteger(spec.seed + rounds)
    )
        throw Error('Bad local fixture');
    const schedule: Match[] | undefined = spec.schedule ? JSON.parse(readFileSync(spec.schedule, 'utf8')) : undefined;
    if (schedule && (schedule.length !== rounds || spec.food !== 2)) throw Error('Bad experiment schedule');
    const networks: Record<string, Network> = spec.networks ? JSON.parse(readFileSync(spec.networks, 'utf8')) : {};
    const zeroConfig = networks.__zeroTraining as unknown as Training | undefined;
    const league = zeroConfig ? new League(zeroConfig) : undefined;
    if (zeroConfig?.populationPlan && zeroConfig.populationPlan.pairs.length * 2 !== rounds)
        throw Error('Population plan length mismatch');
    if (league && (!schedule || !schedule.every(m=>m.zero?.train))) throw Error('Invalid Zero schedule');
    const saves = new Map<string, Buffer>();
    function loadSave(side: number, kit?: Kit) {
        const path = schedule && kit ? out + '/' + saveName(side, kit) : `data/players/${profile}/${names[side]}.sav`;
        if (!saves.has(path)) saves.set(path, readFileSync(path));
        return new Packet(saves.get(path)!.slice());
    }
    // Referee-only positive combat hitmarks. Read both slots before masks
    // clear. Poison (type 2) and splashes/blocks do not count as hits.
    let subjects: Player[] = [];
    let ring: Pair | undefined;
    const combatMark = [false, false];
    let landed: number[][][] | undefined;
    // Count poison separately from direct DPS for each attacking seat.
    let poison: number[] | undefined;
    let frame = -1;
    let skipPublication = false;
    let observers: ReturnType<typeof observe>[] = [];
    let views: View[] = [];
    let facing: number[] | undefined;
    let seed = spec.seed;
    const deep = !!spec.gear?.[0]?.deep || !!schedule?.some(m => m.gear?.[0].deep);
    const release = !!schedule?.some(m => m.mixed?.arenaRelease || m.mixed?.v15 || m.mixed?.rivalV15 || m.mixed?.rivalWeights);
    const west = release || !!schedule?.some(m => m.mixed?.verifyEscape || m.assistant?.verifyEscape && m.assistant.wideMap);
    const east = release || !!schedule?.some(m => m.mixed?.verifyEscape && [UNIFIED_PARAMETERS, STRIDE_PARAMETERS, DISTILL_PARAMETERS].includes(m.mixed.weights?.length ?? 0));
    World.benchClock = {
        arena: { ...arenaMap(!!spec.mobile, deep), west, east },
        begin() {},
        directFrame() {
            if (frame >= 0) {
                if (ring && subjects.every(p => p.levels[3] > 0)) containDeathmatch(subjects, ring);
                views = observers.map(read => read(frame + 1));
                if (facing) for (const [i,p] of subjects.entries()) {
                    if (p.masks & PlayerInfoProt.FACE_ENTITY) facing[i] = p.faceEntity;
                }
                landed?.forEach((events, i) => {
                    const victim = subjects[1 - i];
                    if (poison) {
                        if (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType === 2) poison[i] += victim.hitmarkDamage;
                        if (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type === 2) poison[i] += victim.hitmark2Damage;
                    }
                    combatMark[1 - i] = !!(
                        (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType <= 1) ||
                        (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type <= 1)
                    );
                    if (victim.masks & PlayerInfoProt.DAMAGE && victim.hitmarkType === 1 && victim.hitmarkDamage > 0)
                        events.push([frame + 1, victim.hitmarkDamage]);
                    if (victim.masks & PlayerInfoProt.DAMAGE2 && victim.hitmark2Type === 1 && victim.hitmark2Damage > 0)
                        events.push([frame + 1, victim.hitmark2Damage]);
                });
            }
            return skipPublication;
        },
        beforePlayers() {
            if (frame >= 0) seedPlayers(seed, frame);
        },
        holdInput: () => false,
        refuseLogin: () => false,
        schedule() {} // driven synchronously below
    };
    await World.start(false, false);
    if (deep) {
        const { x: left, z } = DEEP;
        for (const x of [left, left + 3]) {
            const other = 2 * left + 3 - x;
            if (
                !isLineOfWalk(0, x, z, x, z + 2) ||
                !isLineOfWalk(0, x, z, other, z) ||
                !isLineOfSight(0, x, z, other, z) ||
                isLineOfSight(0, x, z + 2, other, z) ||
                isLineOfSight(0, other, z, x, z + 2)
            )
                throw Error('Deep cover geometry changed');
        }
        if (schedule?.some(m => m.assistant?.verifyEscape || m.mixed?.verifyEscape)) {
            for (const [name, path] of Object.entries(ESCAPE_ROUTES)) {
                if (name === 'wideWest' && !west) continue;
                for (let i = 1; i < path.length; i++) {
                    const [a, b] = path[i - 1]!;
                    const [x, z] = path[i]!;
                    if (!isLineOfWalk(0, a, b, x, z)) throw Error(`Blocked detour from ${a},${b} to ${x},${z}`);
                }
            }
        }
        let fromX = left,
            fromZ = z;
        for (const [x, turn] of SOUTH_ROUTE) {
            if (!isLineOfWalk(0, fromX, fromZ, x, fromZ) || !isLineOfWalk(0, x, fromZ, x, turn))
                throw Error(`Blocked retreat at ${x},${fromZ} to ${turn}`);
            fromX = x;
            fromZ = turn;
        }
    }
    if (schedule?.some(m => m.encounter?.panel === 'stairs')) {
        if (schedule.some(m => m.encounter?.panel !== 'stairs' || m.gear?.[0].deep !== deep))
            throw Error('Use a dedicated stair worker');
        const mid = schedule[0].gear?.[0].studyLevel === 22;
        if (schedule.some(m => (m.gear?.[0].studyLevel === 22) !== mid)) throw Error('Mixed staircase locations');
        installStairs(deep, mid);
    }
    // Like Lite, complete an empty cycle before the first login. GETTIMER
    // returns the start tick. A poison timer started at zero is treated as
    // missing by set_poison_timer and gets reset on an early dagger hit.
    if (World.currentTick === 0) World.cycle();
    World.invs.clear();
    if (World.getTotalNpcs() || Environment.GE_ENABLED) throw Error('Expected a trimmed arena');
    // Only the local instance discards results at the end of a fight. Always reload fresh player objects.
    World.flushPlayer = () => {};
    const fd = schedule ? null : openSync(out + '/frames.jsonl', 'wx', 0o600);
    let ticks = 0;
    const cpu = process.cpuUsage();
    const start = performance.now();
    const results = [];

    for (let round = 0; round < rounds; round++) {
        const match = schedule?.[round];
        const gear = match?.gear ?? spec.gear;
        seed = match?.seed ?? spec.seed + round;
        if (!Number.isSafeInteger(seed) || seed < 0 || (schedule && (!match || ![0, 1].includes(match.side))))
            throw Error('Invalid match');
        frame = -1;
        skipPublication = false;
        const studyLevel = gear?.[0].studyLevel;
        if (studyLevel) {
            const a = spawn(gear?.[0], 0);
            if (gear?.[1].studyLevel !== studyLevel || Math.floor((a.z - 3520) / 8) + 1 !== studyLevel ||
                !isLineOfWalk(0, a.x, a.z, a.x + 3, a.z) || !isLineOfSight(0, a.x, a.z, a.x + 3, a.z))
                throw Error('Bad study spawn');
        }
        const fixture = match?.assistant;
        const mixed = match?.mixed;
        const verifyEscape = fixture?.verifyEscape || mixed?.verifyEscape;
        if (mixed?.pursuing && (!mixed.verifyEscape || mixed.hunter || !match || match.gear?.[0].deathmatch))
            throw Error('Pursuit requires one runner in Escape');
        if (mixed?.autonomous && (!mixed.verifyEscape || mixed.hunter || mixed.pursuing || mixed.southProbe || fixture || gear?.[0].deathmatch))
            throw Error('Autonomous Wilderness cannot assign roles');
        let runnerSeat = match && (mixed?.pursuing || mixed?.southProbe) ? 1 - match.side : match?.side ?? 0;
        // Development-only starting distribution. Check both directions before
        // admitting a lane. No coordinates or route are passed as action targets.
        let lane: { x: number; z: number } | undefined;
        if (mixed?.curriculumDepth !== undefined) {
            const depth = mixed.curriculumDepth;
            if (!mixed.development || !mixed.verifyEscape || !mixed.v15 || !Number.isInteger(depth) || depth < 0 || depth > DEEP.z - EDGE_Z)
                throw Error('Invalid curriculum start');
            const z = EDGE_Z + depth;
            for (let k = 0; k < 48; k++) {
                const x = 3080 + ((seed + k) % 48);
                if (isLineOfWalk(0, x, z, x + 3, z) && isLineOfWalk(0, x + 3, z, x, z) && isLineOfSight(0, x, z, x + 3, z)) {
                    lane = { x, z };
                    break;
                }
            }
            if (!lane) throw Error('No clear curriculum lane');
        }
        const outfitted = (i: number) => i===match?.side ? mixed?.defender : mixed?.attacker;
        facing = fixture || mixed ? [-1,-1] : undefined;
        const ancient = match?.encounter?.successor?.pressure?.ice;
        const rivalIce = match?.encounter?.rivalPolicy?.pressure?.ice;
        const usesIce = (i: number) => !outfitted(i) && (i === match?.side ? ancient : rivalIce);
        const clients = names.map(() => new MemoryClient());
        const players = names.map((name, i) => {
            const p = PlayerLoading.load(name, loadSave(i, gear?.[i]), clients[i]);
            if (lane) {
                p.x = lane.x + i * 3;
                p.z = lane.z;
            }
            p.members = true;
            if (usesIce(i)) {
                if (!gear?.[i].goondelf || !studyLevel) throw Error('Ancient study requires Goondelf kit');
                equipAncients(p);
            }
            if (fixture && i === match!.side) prepare(p,fixture);
            if (outfitted(i)) outfit(p,outfitted(i)!);
            clients[i].state = 1;
            World.newPlayers.add(p);
            if (i === 0) World.cycle();
            return p;
        });
        // Second login, then the twelve warmup replies from the paired Lite clients.
        for (let t = 0; t < 13; t++) {
            World.cycle();
            if (t === 1) skipPublication = true;
        }
        for (const [i, p] of players.entries()) {
            if (
                p.slot !== i + 1 ||
                p.x !== (lane ? lane.x + 3 * i : spec.mobile ? spawn(gear?.[i], i).x : 3100 + i) ||
                p.z !== (lane ? lane.z : spec.mobile ? spawn(gear?.[i], i).z : 3540)
            ) throw Error('Bad spawn');
            if (outfitted(i)) {
                confirm(p,outfitted(i)!,i===match!.side && !mixed?.simultaneous);
                continue;
            }
            if (fixture && i === match!.side) {
                initial(p,fixture);
                continue;
            }
            if (
                (spec.mobile && (p.levels[5] !== 70 || p.invGetSlot(93, 2)?.id !== (gear?.[i].spare ?? 1319))) ||
                p.levels[3] !== 99 ||
                !p.baseLevels.slice(0, 4).every(n => n === 99) ||
                p.invGetSlot(94, 3)?.id !== (gear?.[i].worn[3] ?? 1333) ||
                (gear &&
                    Array.from({ length: 14 }, (_, slot) => slot).some(
                        slot => p.invGetSlot(94, slot)?.id !== gear[i].worn[slot]
                    ))
            )
                throw Error('Bad reset');
        }
        for (const [i, p] of players.entries()) {
            if (!usesIce(i)) continue;
            verifyAncients(p);
        }
        observers = players.map((p, i) => observe(p, players[1 - i], !!spec.mobile, gear?.[i], !!outfitted(i)));
        views = observers.map(read => read(0));
        if (!mixed && views.some((v,i) => v.food.length !== (fixture && i === match!.side ? fixture.food : spec.food))) throw Error('Wrong food');
        const mobile = match?.mobile ?? spec.mobile;
        subjects = players;
        ring = mixed?.arenaRelease && gear?.[0].deathmatch ? gear : undefined;
        combatMark.fill(false);
        // A tournament can pair an Entangle kit with a melee kit in either seat.
        const field = gear?.some(kit => kit.field);
        const measure = field || match?.recordDamage;
        landed = measure ? [[], []] : undefined;
        poison = measure ? [0, 0] : undefined;
        const trial: Trial | undefined =
            match?.epsilon === undefined
                ? undefined
                : { choices: [], history: [], seed: mix(seed, 871), epsilon: match.epsilon };
        const health: number[][] = [];
        const freezeLog: FreezeLog | undefined = match && mobile?.[match.side].freeze ? { offered: 0 } : undefined;
        const snapshot = match?.recordOpponent ? opponentProfile() : undefined;
        const observations: number[][] = [];
        const referee: number[][] = [];
        const step =
            snapshot || mobile?.some(p => p.walkUnder || p.reacquire !== undefined)
                ? [stepLog(), stepLog()]
                : undefined;
        const decide = mobile
            ? mobile.map((plan, i) => {
                  const name = match?.agents?.[i];
                  // Replay the original stationary meal controller unchanged in a mobile match.
                  if (match?.legacyMeal !== undefined && i === match.side) return fighter(match.safety, match.legacyMeal ?? undefined);
                  const log = i === match?.side ? freezeLog : undefined;
                  if (!name) return tactics(plan, i, log, step?.[i]);
                  if (!networks[name] || !plan.tri) throw Error('Unknown tribrid agent');
                  return tactics(
                      { ...plan, network: networks[name], trial: i === match?.side ? trial : undefined },
                      i,
                      log,
                      step?.[i]
                  );
              })
            : match
              ? players.map((_, i) => (i === match.side ? controller(match) : fighter(match.opponent)))
              : spec.safety.map((safety, i) => fighter(safety, i === 0 ? spec.policy : undefined));
        // A scheduled local race leaves every ordinary duel unchanged.
        const race = match?.breakaway;
        const raceFrames: number[][] | undefined = race ? [] : undefined;
        if (race && match) {
            const i = match.side;
            decide[i] = hunter(race.strategy, decide[i]);
            decide[1 - i] = runner(race.runner, race.prayer);
        }
        const study = match?.encounter;
        const demoOrders: MobileAction[] = [];
        const decisionsV9 = study?.successor ? decisionLog() : undefined;
        const oracle: MobileAction[] = [];
        const sample = study ? { changes: 0, frames: [] as number[][] } : undefined;
        if (study && match && sample) {
            const i = match.side;
            const mode = study.technique;
            const send = (a: MobileAction) => {
                const action = gear?.[i].goondelf ? kitAction(a, gear[i].spare) : a;
                if (league?.teacher) demoOrders.push(action);
                if (match.compareReversal || match.zero?.contrast) oracle.push(action);
                else bufferAction(clients[i],action);
            };
            if (study.successor && decisionsV9) {
                const chase = study.successor.pressure?.intercept;
                if (chase && (chase.localStep || study.successor.pressure?.recover)) chase.walkable = isLineOfWalk;
                if (study.successor.pressure?.recover) study.successor.pressure.sight = isLineOfSight;
                decide[i] = successor(study.successor, !!gear?.[i].deathmatch, decide[i], sample, decisionsV9, send);
            } else decide[i] = mode === 'peek' || mode === 'conceal' || mode === 'adapt' || mode === 'route' || mode === 'spear' ||
                mode === 'recover' || mode === 'commit' || mode === 'earlyKit' || mode === 'lateKit' || mode === 'rapid'
                ? counterplay(mode, decide[i], sample, send) : variant(mode, decide[i], sample);
            if (study.panel === 'recovery')
                decide[1-i] = counterplay('spear', decide[1-i], { changes: 0 }, () => {});

        }
        // Allow an independently stateful, frozen Adaptive opponent in either seat.
        if (match && study?.rivalPolicy) {
            const rival = 1 - match.side;
            if (!gear?.[rival].goondelf || race) throw Error('Invalid Adaptive opponent');
            const pressure = study.rivalPolicy.pressure;
            if (pressure?.intercept && (pressure.intercept.localStep || pressure.recover))
                pressure.intercept.walkable = isLineOfWalk;
            if (pressure?.recover) pressure.sight = isLineOfSight;
            decide[rival] = successor(study.rivalPolicy, !!gear[rival].deathmatch, decide[rival],
                { changes: 0 }, decisionLog(), a => bufferAction(clients[rival], kitAction(a, gear[rival].spare)));
        }
        if (match && study?.feint) {
            const rival = 1 - match.side;
            decide[rival] = redFeint(study.feint, decide[rival], isLineOfWalk);
        }
        if (match && study?.turnAt !== undefined) {
            const turn = turnFighter(study.turnAt, !!gear?.[0].deathmatch, isLineOfWalk);
            decide[1-match.side] = (t, v) => turn(t, v as MobileView);
        }
        const extras: MobileAction[][] = [[],[]];
        if (gear) for (const i of [0,1]) {
            if (gear[i].goondelf) decide[i] = match ? onKit(decide[i], gear[i].spare) :
                arenaOpponent(mobile![i],i,gear[i],a=>{ extras[i].push(a);bufferAction(clients[i],a); });
        }
        if (match?.compareReversal) {
            if (!study?.successor || !gear?.[match.side].goondelf || !sample) throw Error('Invalid parity start');
            const i = match.side;
            const pair = parity(gear[i].deathmatch ? 'deathmatch' : 'escape',i,
                { walk: isLineOfWalk, sight: isLineOfSight },decide[i],oracle,a=>bufferAction(clients[i],a));
            Object.assign(sample,{ parity: pair.counts });
            decide[i] = pair.step;
        }
        if (mixed && match && sample) {
            const mode = gear![0].deathmatch ? 'deathmatch' : 'escape';
            for (const i of [0,1] as const) {
                if (!outfitted(i)) continue;
                const key = i !== match.side && mixed.rivalBackbone ? mixed.rivalBackbone : mixed.backbone;
                const f = mixedFighter(mode,i,players[i],players[1-i],
                    { walk:isLineOfWalk, sight:isLineOfSight },clients[i],mixed,i===match.side,
                    key ? networks[key] as unknown as import('./full-combat.js').Backbone : undefined);
                decide[i] = (t,v) => f.act(t,v as MobileView,facing![1-i]===32768+players[i].slot,facing![i]);
                Object.assign(sample,i===match.side ? { full:f.counts } : { rivalFull:f.counts });
            }
        }
        if (mixed?.southProbe) {
            if (!verifyEscape || mixed.development || !match) throw Error('South probe is evaluation only');
            decide[runnerSeat] = runner(mixed.southProbe);
        }
        if (!match && spec.replayRunner) decide[0] = runner(spec.replayRunner);
        if (study?.panel === 'retreat' && match) {
            const i = 1 - match.side;
            const duel = decide[i];
            const flee = runner('immediate', 'reactive');
            // A real Pursuit opening, followed by a forced break for the edge.
            // Walk twice so the last opening meal or prayer still gets its three-tick interval.
            const start = study.departure!;
            decide[i] = (t,v) => t < start ? duel(t,v) : flee(Math.max(1, t - start), deep ? { ...v, breakContact: true } as MobileView : v);
        }
        if (study?.panel === 'reactive' && match) decide[1 - match.side] = reactiveMage();
        const follow = study?.alwaysFollow && !study.successor?.reacquire ? true : study?.successor && decisionsV9
            ? stairDecision(study.successor, decisionsV9, study.alwaysFollow)
            : study?.technique === 'follow' || study?.technique === 'route';
        const stairs = study?.panel === 'stairs' && match
            ? staircase(deep, follow, study.departure!, decide[match.side], studyLevel === 22, study.successor?.reentry)
            : undefined;
        if (stairs && match) {
            // Rebuild the network visibility set and map origin across each stair transition.
            skipPublication = false;
            const i = match.side;
            decide[i] = (t, v) => stairs.hunter(t, v, clients[i]);
            decide[1-i] = (t, v) => stairs.runner(t, v, clients[1-i]);
        }
        if (study?.panel === 'south' && match && deep) {
            const i = 1 - match.side;
            const scripted = decide[i];
            decide[i] = (t, v) => scripted(t, { ...v, breakContact: true } as MobileView);
        }
        // A counterfactual controller has its own history. Once its first
        // input differs it must be replayed from the seed in its own round.
        const alternatives = match?.alternatives?.map(interventions => {
            const side = match.side;
            const name = match.agents?.[side];
            const network = name && networks[name];
            if (!network || !network.opponent || !mobile?.[side].tri || trial)
                throw Error('Invalid forecast comparison');
            return tactics({ ...mobile[side], network, interventions }, side);
        });
        const differentAt = alternatives?.map(() => -1);
        const records = match ? players.map(() => recorder(isLineOfWalk)) : undefined;
        const stats = field
            ? players.map(() => ({
                  casts: 0,
                  impacts: 0,
                  under: 0,
                  covered: 0,
                  peeks: 0,
                  kite: 0
              }))
            : undefined;
        const lastImpact = [-100, -100],
            hidden = [false, false];
        const audit = match && (match.measureCombat || league?.spec.prayer) ? combatAudit(players, match.side, !!study) : undefined;
        const helper = fixture ? session(fixture,clients[match!.side]) : undefined;
        if (helper) decide[match!.side] = () => null;
        let zero: ZeroActor | undefined;
        if (match?.zero) {
            const standardRival = !league && !rivalIce && match.rival === 'interceptor' &&
                gear?.[1-match.side].spare === 2415 && !!study?.rivalPolicy;
            if (!gear || !studyLevel || !ancient || !sample || !mobile || gear[match.side].spare !== 4675 ||
                (!standardRival && (!rivalIce || gear[1-match.side].spare !== 4675)) ||
                !!match.zero.train!==!!league || helper || mixed || stairs || race || match.compareReversal)
                throw Error('Invalid Zero matchup');
            const i=match.side;
            const entry=league?.start(round);
            const actor=(side:number, net:Checkpoint, train=false)=>new ZeroActor(net,!!gear[side].deathmatch,
                studyLevel,randomStream(mix(seed,0x5a45524f+side)),isLineOfWalk,isLineOfSight,train,train ? league!.temperature : 1);
            const candidate=zero=actor(i,entry?.own??networks[match.zero.actor] as unknown as Checkpoint,!!league);
            const teacher=decide[i];
            const exchange = match.zero.contrast && new Exchange(match.zero.contrast);
            if (exchange && league) throw Error('Cannot exchange packets during training');
            let lastSelectedMeal = -100;
            decide[i]=(t,v)=>{
                if (exchange) {
                    oracle.length = 0;
                    const view = { ...v, lastSelectedMeal } as MobileView;
                    const before = { main: teacher(t,view), extras: oracle.slice() };
                    const extras: MobileAction[] = [];
                    const after = { main: candidate.step(t,view,a=>extras.push(a)), extras };
                    const chosen = exchange.decide(t,candidate.observation,before,after);
                    if (chosen.main && 'eat' in chosen.main) lastSelectedMeal = t;
                    Object.assign(sample,{contrast:exchange.log});
                    for (const extra of chosen.extras) bufferAction(clients[i],extra);
                    return chosen.main;
                }
                demoOrders.length=0;
                const label=league?.teacher ? {action:teacher(t,v),extra:demoOrders}:undefined;
                return candidate.step(t,v as MobileView,a=>bufferAction(clients[i],a),label);
            };
            if(entry?.rival) {
                const rival=actor(1-i,entry.rival);
                decide[1-i]=(t,v)=>rival.step(t,v as MobileView,a=>bufferAction(clients[1-i],a));
            }
        }
        let escapeWindow = new EscapeWindow();
        const windows = mixed?.autonomous ? [escapeWindow, new EscapeWindow()] : undefined;
        const logoutTrace = mixed?.logoutAudit && verifyEscape ? [] as number[] : undefined;
        const first = performance.now();
        let trace = '';
        for (frame = 0; ; frame++) {
            const logged = stairs && match && players[1-match.side].slot === -1;
            if (logged) {
                const foe = players[1-match.side];
                if (!foe.loggingOut || !stairs.log.requests.length || World.getTotalPlayers() !== 1 ||
                    foe.preventLogoutUntil > World.currentTick-1) throw Error('Unexpected disconnect');
                stairs.log.accepted = frame;
            }
            if (
                players.some(
                    (p, i) =>
                        (!(logged && i !== match!.side) && (p.slot !== i + 1 || clients[i].state !== 1)) || (!mobile && (p.x !== 3100 + i || p.z !== 3540))
                )
            )
                throw Error('Lost fighter');
            // Both actors stay within the same initialized visibility set.
            if (
                mobile && !stairs &&
                players.some(
                    p =>
                        p.level !== 0 ||
                        p.z < 3518 ||
                        (gear?.[0]?.deep
                            ? p.x < (mixed?.arenaRelease || mixed?.v15 || mixed?.rivalV15 || mixed?.rivalWeights || mixed?.verifyEscape ? (p.z >= 3712 ? 3058 : 3072) : west && p.z >= 3713 ? 3059 : 3073) ||
                              p.x > (mixed?.arenaRelease || mixed?.v15 || mixed?.rivalV15 || mixed?.rivalWeights || mixed?.verifyEscape ? (east ? 3199 : 3135) : 3134) ||
                              p.z > DEEP.z + 6
                            : p.x < 3084 || p.x > 3099 || p.z > 3531)
                )
            )
                throw Error('Left verified mobile arena ' + JSON.stringify({seed, frame, positions: players.map(p => [p.x,p.z])}));
            const hp = players.map(p => p.levels[3]);
            if (trial) health.push(hp);
            stats?.forEach((s, i) => {
                if (!gear?.[i].field) return;
                const v = views[i] as MobileView;
                s.casts = (200 - (v.pack!.find(item => item[1] === 561)?.[2] ?? 0)) / 4;
                if (v.impact) {
                    s.impacts++;
                    lastImpact[i] = frame;
                }
                if (frame - lastImpact[i] >= 12) return;
                const under = v.foe.distance === 0;
                const covered = !under && !isLineOfSight(0, v.foeX!, v.foeZ!, v.x, v.z);
                if (under) s.under++;
                if (covered) s.covered++;
                if (hidden[i] && !under && !covered) s.peeks++;
                hidden[i] = under || covered;
                if (v.foe.distance >= 2 && !covered) s.kite++;
            });
            let normal = result(views);
            if (mixed?.arenaRelease && normal !== 'ko') {
                if (ring) normal = null;
                else if (!verifyEscape && views[0].foe.distance >= 12) normal = 'draw';
            }
            // Optional assistant follow-up. Keep the hunter active past a fleeting
            // gap. Only the Referee sees the server's actual combat logout timer.
            if (verifyEscape && match) {
                // Audit only. Seat lock bits and the same separation predicate observed by EscapeWindow.
                logoutTrace?.push(Number(players[0].preventLogoutUntil > World.currentTick) |
                    (Number(players[1].preventLogoutUntil > World.currentTick) << 1) | (Number(normal === 'draw') << 2));
                if (windows) {
                    windows.forEach((w, i) => w.observe(players[i].preventLogoutUntil > World.currentTick, normal === 'draw'));
                    const clearSeats = [0, 1].filter(i => windows[i]!.clearTicks === ESCAPE_CLEAR_TICKS);
                    if (clearSeats.length) {
                        // One actual server disconnect suffices. Preserve both eligible
                        // seats so simultaneous separation is never a seat-zero win.
                        runnerSeat = clearSeats[0]!;
                        escapeWindow = windows[runnerSeat]!;
                        Object.assign(sample!, { clearSeats });
                    }
                } else {
                    const locked = players[runnerSeat].preventLogoutUntil > World.currentTick;
                    escapeWindow.observe(locked, normal === 'draw');
                }
                // The reaction-time replay attempts once at the original
                // confirmation tick + 8. A KO or an actual exit takes priority.
                if (normal === 'draw') normal = null;
                // Mixed sessions must retain separation for three clear ticks
                // plus the full eight-tick manual reaction interval.
                const delay = mixed?.verifyEscape ? ESCAPE_CLEAR_TICKS : 3;
                if (!normal && (fixture?.probeAt === undefined ? escapeWindow.clearTicks === delay : frame === fixture.probeAt))
                    normal = 'draw';
            }
            const stress = study?.panel === 'south' && deep && views[0].foe.distance >= 12;
            const outcome = (logged ? 'logout' : stairs && normal === 'draw' ? null : normal)
                ?? (stress ? 'draw' : stairs && frame >= 400 ? 'timeout' : null) ?? (match?.recordTimeout && gear && frame >= (league ? 256 : mixed?.v15 && mixed.development ? 320 : 3000) ? 'timeout' : null);
            const done = outcome !== null;
            extras[0].length=extras[1].length=0;
            const decisions: MobileAction[] = views.map((v, i) => (done ? null : decide[i](frame, v)));
            if (helper && match) {
                const i = match.side;
                helper.record(frame, views[i] as MobileView, facing![1-i] === 32768 + players[i].slot,
                    done, players[i], players[1-i]);
            }
            if (sample && match && !league) {
                const i = match.side;
                const v = views[i] as MobileView;
                const foe = players[1-i];
                const intent = decisions[i];
                sample.frames.push([v.x, v.z, foe.x, foe.z, Number(foe.getVar(42)) - World.currentTick,
                    Number(players[i].getVar(58)) - World.currentTick, v.weapon ?? -1, v.overhead!,
                    +(!!v.impact), stats![i].casts, +(v.worn![4] === 2503 && v.worn![7] === (gear?.[i].goondelf ? 2497 : 4087)),
                    ...(studyLevel ? [+(!!v.shoved), +(!!(views[1-i] as MobileView).shoved),
                        +(v.worn![4] === (gear?.[i].goondelf ? 3387 : 4091) && v.worn![7] === 4093), v.energy ?? 0, +(!!v.armed)] : []),
                    // Evaluation only. Both policies have already submitted their decisions.
                    ...(study?.recordResources ? [v.hp, v.food.length, views[1-i].hp, views[1-i].food.length,
                        v.points, (views[1-i] as MobileView).points] : []),
                    ...(ancient ? [v.iceImpact ?? 0, v.pack!.find(a=>a[1]===560)?.[2] ?? 0,
                        v.pack!.find(a=>a[1]===565)?.[2] ?? 0, v.pack!.find(a=>a[1]===555)?.[2] ?? 0,
                        intent && 'cast' in intent ? intent.component : 0] : []),
                    ...(rivalIce ? [Number(players[i].getVar(42)) - World.currentTick,
                        ...[560, 565, 555].map(id => foe.invTotal(93, id))] : []),
                    ...(study?.recoveryProbe ? [
                        +isLineOfSight(0, v.x, v.z, foe.x, foe.z), +isLineOfWalk(0, v.x, v.z, foe.x, foe.z),
                        intent && 'cast' in intent ? intent.component : 0, +(!!intent && 'walk' in intent),
                        v.foe.hp ?? -1, v.targetDamage ?? -1
                    ] : [])]);
            }
            if (raceFrames && match) {
                const i = match.side;
                const a = decisions[i], b = decisions[1 - i];
                const foe = players[1 - i], p = players[i];
                // Private observations for scoring only. Record cooldown and freeze relative to the next cycle.
                raceFrames.push([p.x, p.z, foe.x, foe.z, Number(foe.getVar(42)) - World.currentTick,
                    Number(p.getVar(58)) - World.currentTick, +(!!b && 'walk' in b),
                    a && 'cast' in a && a.component === 1592 ? 1 : a && 'walk' in a ? 2 : a && 'attack' in a ? 3 : 0,
                    +(!!(views[i] as MobileView).impact), stats![i].casts]);
            }
            if (audit && match) {
                const intent = mobile?.[match.side].freeze?.queue
                    ? freezeLog?.tick
                    : step?.[match.side].intercept?.tick;
                audit.record(frame, views as MobileView[], decisions, intent);
            }
            if (!done && match && alternatives && differentAt) {
                const side = match.side;
                const actual = JSON.stringify(decisions[side]);
                alternatives.forEach((decideOther, j) => {
                    if (differentAt[j] < 0 && JSON.stringify(decideOther(frame, views[side])) !== actual)
                        differentAt[j] = frame;
                });
            }
            if (snapshot && match) {
                const i = match.side;
                const enemy = views[1 - i] as MobileView;
                const hit = combatMark[i];
                observations.push(snapshot(frame, views[i] as MobileView));
                // Referee-only state. Never pass these columns into profile or inference.
                referee.push([enemy.food.length, enemy.energy!, +hit, +(step![1 - i].retreatTick === frame)]);
            }
            const actions = decisions.map(a => (a && 'attack' in a ? a.attack : null));
            // Referee evidence only. Keep freeze timers out of policy observations.
            const frozen = (i: number) => !!field && Number(players[i].getVar(42)) >= World.currentTick - 1;
            // The server drops actions while delayed by a spear. Still send the policies’ actual inputs.
            if (records) records.forEach((r, i) => {
                // Assistant sessions audit their own variable inventory and multi-input frames above.
                if (outfitted(i) || helper && i === match!.side) return;
                // Recorder only. The player_death script sets %death (219) before
                // the animation. The opposing KO may end the duel during that delay.
                const dyingAtKO = done && views[1 - i].dead && players[i].delayed && players[i].getVar(219) === 1;
                r.check(frame, views[i], studyLevel && players[i].delayed ? null : decisions[i], done, frozen(i), dyingAtKO);
            });
            else {
                const rooted = field ? players.map((_, i) => frozen(i)) : undefined;
                trace += JSON.stringify({ seed, tick: frame, hp, actions, views, decisions, rooted, ...(gear?.[1].goondelf ? {extras}:{}) }) + '\n';
            }
            if (done) {
                if (fd !== null) writeSync(fd, trace);
                ticks += frame;
                if (zero && match) {
                    if(zero.steps!==frame) throw Error('Zero missed a decision');
                    Object.assign(sample!,{zeroActor:match.zero!.actor,zeroSteps:zero.steps});
                    if(league) {
                        const alive=!views[match.side].dead;
                        const training=league.finish(round,zero,!!gear![0].deathmatch,alive,
                            alive && views[1-match.side].dead,outcome==='timeout',
                            league.spec.prayer ? audit!.finish().rolls.filter(r => r.side !== match.side) : undefined);
                        results.push({seed,ticks:frame,outcome,training});
                        break;
                    }
                }
                if (logoutTrace) Object.assign(sample!, { logoutTrace });
                const record = {
                    seed,
                    hp,
                    records,
                    stats,
                    freezeLog,
                    landed,
                    poison,
                    step,
                    differentAt,
                    raceFrames,
                    sample,
                    decisionsV9,
                    stairs: stairs?.log,
                    audit: audit?.finish(),
                    assistant: helper?.data,
                    ...(snapshot ? { observations, referee } : {}),
                    ...(trial ? { trial, health } : {}),
                    gear,
                    outcome: mobile ? outcome : undefined,
                    dead: views.map(v => v.dead),
                    ticks: frame,
                    ms: performance.now() - first
                };
                // An isolated Referee check after the final observation. Never
                // pass server clocks or logout actions to the helper.
                if (verifyEscape && match && outcome === 'draw') {
                    const defender = players[runnerSeat];
                    clients[runnerSeat].buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, 2458 >> 8, 2458 & 255]));
                    frame = -1; // Close the combat log before the Referee's extra cycle.
                    World.cycle();
                    if (defender.slot === -1) {
                        if (!defender.loggingOut || World.getTotalPlayers() !== 1 ||
                            defender.preventLogoutUntil > World.currentTick - 1)
                            throw Error(`Unexpected disconnect for seed ${seed}`);
                        if (helper) helper.data.logoutAccepted = true;
                        record.outcome = 'logout';
                        if (mixed?.arenaRelease || mixed?.v15 || mixed?.rivalV15 || mixed?.rivalWeights) {
                            const logoutProof = { seat: runnerSeat, ...escapeWindow, accepted: true };
                            Object.assign(record, { logoutProof });
                            Object.assign(sample!, { logoutProof });
                        }
                    } else if (fixture?.probeAt === undefined || World.getTotalPlayers() !== 2) {
                        throw Error(`Unconfirmed assistant logout for seed ${seed}`);
                    }
                }
                results.push(record);
                break;
            }
            if (frame >= (gear ? 3000 : 600)) {
                writeFileSync(out + '/failed.jsonl', trace || JSON.stringify({ match, frame, views, records }) + '\n', {
                    flag: 'wx'
                });
                throw Error(`No terminal outcome for seed ${seed}`);
            }
            for (const [i, c] of clients.entries()) {
                const action = decisions[i];
                if (verifyEscape && (mixed?.v15 || mixed?.rivalV15 || mixed?.rivalWeights) && action && 'walk' in action) {
                    const stats = sample as unknown as {full: object; rivalFull: object};
                    routedWalk(c, players[i], action.walk, action.via, () => blockedPath(i === match!.side ? stats.full : stats.rivalFull));
                } else if (mixed?.arenaRelease && action && 'walk' in action && action.via) routedWalk(c, players[i], action.walk, action.via);
                else if (verifyEscape && action && 'walk' in action) routedWalk(c, players[i], action.walk);
                else bufferAction(c, action, !!studyLevel && views[i].weapon === 1249);
            }
            if (audit) audit.cycle();
            else World.cycle();
        }
        for (const p of players) if (p.slot !== -1) World.removePlayer(p);
        if (World.getTotalPlayers() || World.newPlayers.size) throw Error('Incomplete reset');
    }
    if (fd !== null) closeSync(fd);
    const ms = performance.now() - start;
    writeFileSync(
        out + '/result.json',
        JSON.stringify({
            mode: 'direct',
            food: spec.food,
            safety: spec.mobile ? undefined : spec.safety,
            gear: schedule ? undefined : spec.gear,
            mobile: spec.mobile,
            policy: spec.policy,
            rounds,
            ticks,
            ms,
            tps: (ticks * 1000) / ms,
            cpu: process.cpuUsage(cpu),
            rss: process.memoryUsage.rss(),
            ...(league ? {zero:league.export()} : {}),
            results
        }),
        { flag: 'wx' }
    );
}
