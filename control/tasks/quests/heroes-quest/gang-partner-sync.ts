import { taskEnv } from '../../../fleet-task';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { hostedBotName } from '../../../hosted-bot';
import { questPhase, type QuestContext } from '../shared';
import { inGripRange } from './grip-window';
import { observeHeroesTick } from './quest-credit';
import { freshHeroesState } from './state';

export type Gang = 'phoenix' | 'black-arm';
export type Rendezvous = 'side-key' | 'give-key' | 'receive-candle' | 'share-candle';
type Signal = 'phoenix-ready' | 'cupboard-ready' | 'grip-defeated' | 'keyring-ready' | 'retry-lure';
export type PartnerState = Awaited<ReturnType<typeof freshHeroesState>>;
export type PartnerRead = () => Promise<PartnerState>;
type Settings = { RS_ACTIVITY_HEROES_PARTNER?: string; RS_ACTIVITY_HEROES_RUN?: string;
    SERVER?: string; GATEWAY_URL?: string; BOT_USERNAME?: string };
export const canonicalPlayer = (name: string) => name.replaceAll('_', ' ').toLowerCase();

function snapshot(s: PartnerState) {
    return { x: s.player.worldX, z: s.player.worldZ, level: s.player.level, tick: s.tick, lifeId: s.player.lifeId,
        key: countItems(s.inventory, 1586), ring: countItems(s.inventory, 1588), candles: countItems(s.inventory, 1577),
        freeSlots: 28 - s.inventory.length };
}

type SignalName = Signal | Rendezvous | `trading-${Rendezvous}` | `stock-checked-${Rendezvous}`;
type Receipt = ReturnType<typeof snapshot> & { name: string; partner: string; role: Gang; signal: SignalName;
    at: number; nonce: string; ack?: string };

// Only the two quest partners share these observations. Never pass
// credentials, an inventory dump or an actionable command between accounts.
// A new world run gets a new namespace. A process restart in the same world
// still needs a reply to its new challenge before crossing a handoff.
export function openHeroesPartner(ctx: QuestContext, role: Gang, settings: Settings | NodeJS.ProcessEnv = taskEnv()) {
    const own = ctx.sdk.getState()?.player?.name;
    const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_ACTIVITY_HEROES_PARTNER: other, RS_ACTIVITY_HEROES_RUN: run } = settings;
    if (!own || !other || !hostedBotName.test(other) || other !== other.trim() || canonicalPlayer(own) === canonicalPlayer(other))
        throw new Error('Set RS_ACTIVITY_HEROES_PARTNER to the other gang’s distinct account.');
    if (BOT_USERNAME && canonicalPlayer(BOT_USERNAME) !== canonicalPlayer(own))
        throw new Error('Heroes’ partner account does not match the active player.');
    if (!run?.trim() || !SERVER?.trim()) throw new Error('Both Heroes’ partners need the same SERVER and fresh RS_ACTIVITY_HEROES_RUN.');
    const name = canonicalPlayer(own), partner = canonicalPlayer(other);
    // Separate worker pools can have different local gateway URLs while
    // playing on the same server. Fleet Desk supplies a common process ID.
    const gateway = run.startsWith('fleet:') ? undefined : GATEWAY_URL;
    const scope = createHash('sha256').update(JSON.stringify([SERVER, gateway, run, [name, partner].sort()])).digest('hex');
    const directory = join(tmpdir(), 'rs-heroes-' + scope);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const path = (account: string, ack: boolean) => {
        const side = account === [name, partner].sort()[0] ? 'a' : 'b';
        return join(directory, side + (ack ? '-reply' : '') + '.json');
    };
    function write(dest: string, data: string) {
        const staging = dest + '.' + randomUUID();
        writeFileSync(staging, data, { mode: 0o600, flag: 'wx' });
        renameSync(staging, dest);
    }
    function publish(s: PartnerState, signal: SignalName, nonce: string, ack?: string) {
        throwIfExecutionAborted();
        if (canonicalPlayer(s.player.name) !== name) throw new Error('Heroes’ Quest account changed.');
        const message: Receipt = { name, partner, role, signal, nonce, ack, ...snapshot(s), at: Date.now() };
        write(path(name, !!ack), JSON.stringify(message));
        return message;
    }
    function read(ack?: string) {
        let message: Receipt;
        try {
            message = JSON.parse(readFileSync(path(partner, !!ack), 'utf8'));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
            throw error;
        }
        const age = Date.now() - message.at;
        if (!Number.isFinite(age) || age < 0 || age >= 2000 || message.ack !== ack) return;
        if (message.name !== partner || message.partner !== name ||
            message.role !== (role === 'phoenix' ? 'black-arm' : 'phoenix'))
            throw new Error('Heroes’ Quest needs a named partner from the opposite gang.');
        return message;
    }
    // Only the exact two challenges can mark a completed balance check.
    // Never use this marker as a source of inventory or meeting position.
    function bothObserved(nonce: string, otherNonce: string) {
        write(path(name, false) + '.observed', JSON.stringify([nonce, otherNonce]));
        try {
            return readFileSync(path(partner, false) + '.observed', 'utf8') === JSON.stringify([otherNonce, nonce]);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
            throw error;
        }
    }
    const link = { name, partner, role, publish, read, bothObserved };
    links.set(ctx.sdk, link);
    return link;
}

type Link = ReturnType<typeof openHeroesPartner>;
const links = new WeakMap<QuestContext['sdk'], Link>();
export function partnerLink(ctx: QuestContext, role: Gang) {
    const link = links.get(ctx.sdk) ?? openHeroesPartner(ctx, role);
    if (link.role !== role) throw new Error('Heroes’ Quest partner role changed.');
    return link;
}

export function heroesPartner(ctx: QuestContext, role: Gang) {
    return partnerLink(ctx, role).partner;
}

export async function heroesPartnerStatus(ctx: QuestContext, role: Gang) {
    await freshHeroesState(ctx);
    return partnerLink(ctx, role).read();
}

export async function heroesPartnerHasKey(ctx: QuestContext) {
    return !!(await heroesPartnerStatus(ctx, 'black-arm'))?.key;
}

export async function partnerReader(ctx: QuestContext, link: Link) {
    const entry = await freshHeroesState(ctx);
    return async () => {
        const s = await freshHeroesState(ctx);
        if (s.player.lifeId !== entry.player.lifeId || s.questPoints !== entry.questPoints ||
            canonicalPlayer(s.player.name) !== link.name || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Life, account or quest changed during partner coordination.');
        return s;
    };
}

export function inView(s: PartnerState, partner: string) {
    return s.nearbyPlayers.find(p => canonicalPlayer(p.name) === partner);
}

// A restarted client at the window may be one handoff behind its partner.
// Only a reply to this invocation can redirect it to the candle meeting.
function atCandleMeeting(signal: SignalName, earlier: SignalName, position: ReturnType<typeof snapshot>) {
    if (position.level !== 0 || position.z !== 3185) return false;
    return (signal === 'share-candle' && earlier === 'grip-defeated' && position.x === 2784) ||
        (signal === 'receive-candle' && earlier === 'keyring-ready' && position.x === 2785);
}

export async function exchange(ctx: QuestContext, current: PartnerRead, link: Link, signal: SignalName,
    match: (peer: Receipt) => boolean, validate: (s: PartnerState) => void, nearby = true,
    settled?: (peer: Receipt) => boolean) {
    // A peer that already left the key meeting can renew the final balance
    // reply while waiting at Grip. This never authorizes an offer or a lure.
    function keyTransferred(waiting: Receipt, ahead: Receipt) {
        if (waiting.level !== 0 || ahead.level !== 0 || waiting.z !== 3185 ||
            waiting.ring || ahead.ring || waiting.candles || ahead.candles) return false;
        if (waiting.signal === 'side-key' || waiting.signal === 'stock-checked-side-key')
            return waiting.x === 2785 && waiting.key === 1 && ahead.key === 0 &&
                ahead.signal === 'cupboard-ready' && ahead.x === 2775 && ahead.z === 3197;
        if (waiting.signal === 'give-key' || waiting.signal === 'stock-checked-give-key')
            return waiting.x === 2784 && waiting.key === 0 && ahead.key === 1 &&
                ahead.signal === 'phoenix-ready' && ahead.x === 2780 && ahead.z === 3198;
        return false;
    }
    const nonce = randomUUID();
    const start = await current();
    validate(start);
    questPhase('heroes-partner-wait', { partner: link.partner, signal, ...snapshot(start) },
        'Waiting for ' + link.partner + ' at ' + signal);
    rendezvous: for (;;) {
        const s = await current();
        validate(s);
        const local = link.publish(s, signal, nonce);
        const peer = link.read();
        const reply = link.read(nonce);
        // Answer a lagging partner without accepting its old step as a
        // trade. Both players still need to meet and reconcile balances.
        if (peer && (atCandleMeeting(signal, peer.signal, local) || keyTransferred(peer, local)))
            link.publish(s, signal, nonce, peer.nonce);
        if (reply && atCandleMeeting(reply.signal, signal, reply)) return reply;
        if (reply && keyTransferred(local, reply)) {
            auditEvent('decision', 'heroes-resume-key-meeting', { partner: reply.name, signal, peer: reply.signal,
                local: snapshot(s), remote: snapshotFromPeer(reply) });
            return reply;
        }
        if (!nearby || inView(s, link.partner)) {
            if (peer && match(peer)) link.publish(s, signal, nonce, peer.nonce);
            if (reply && match(reply)) {
                // The other side can already be moving to its next stage.
                // Answer the exact request that acknowledged this invocation.
                link.publish(s, signal, nonce, reply.nonce);
                if (settled?.(reply)) {
                    // Keep the final reply fresh until the peer has actually
                    // read it. A slow client can miss the entire two-second
                    // lifetime of a single reply after the other walks away.
                    let frame = s;
                    while (!link.bothObserved(nonce, reply.nonce)) {
                        const pending = link.read();
                        if (pending && pending.nonce !== reply.nonce) continue rendezvous;
                        await observeHeroesTick(ctx, frame.tick);
                        frame = await current();
                        validate(frame);
                        link.publish(frame, signal, nonce, reply.nonce);
                    }
                }
                auditEvent('check', 'heroes-partner-verified', { partner: link.partner, signal, peer: reply.signal,
                    local: snapshot(s), remote: snapshotFromPeer(reply) });
                return reply;
            }
        }
        await observeHeroesTick(ctx, s.tick);
    }
}

function snapshotFromPeer({ name, partner, nonce, ack, at, role, signal, ...state }: Receipt) {
    return state;
}

export async function syncHeroesPartner(ctx: QuestContext, signal: Signal): Promise<'ready' | 'retry'> {
    const phoenix = signal === 'phoenix-ready' || signal === 'grip-defeated';
    const link = partnerLink(ctx, phoenix ? 'phoenix' : 'black-arm');
    const current = await partnerReader(ctx, link);
    const validate = (s: PartnerState) => {
        const { x, z, level, ring } = snapshot(s);
        const valid = phoenix ? x >= 2780 && x <= 2782 && z >= 3197 && z <= 3199 :
            signal === 'keyring-ready' ? inGripRange(x, z) || (Math.abs(x - 2777) <= 2 && Math.abs(z - 3198) <= 2) :
            Math.abs(x - 2775) <= 2 && Math.abs(z - 3196) <= 2;
        if (level !== 0 || !valid || signal === 'keyring-ready' && !ring)
            throw new Error('Invalid Heroes’ Quest partner position or keyring.');
    };
    const expected: Record<Signal, Signal[]> = {
        'phoenix-ready': ['cupboard-ready'], 'cupboard-ready': ['phoenix-ready', 'grip-defeated'],
        'grip-defeated': ['keyring-ready', 'retry-lure', 'cupboard-ready'], 'keyring-ready': ['grip-defeated'],
        'retry-lure': ['grip-defeated'],
    };
    const peer = await exchange(ctx, current, link, signal, p => expected[signal].some(v => v === p.signal), validate);
    const s = await current();
    validate(s);
    if (atCandleMeeting(peer.signal, signal, peer)) {
        auditEvent('decision', 'heroes-resume-candle-meeting', { partner: peer.name, signal, peer: peer.signal,
            ...snapshot(s), state: auditState(s) });
        return 'ready';
    }
    // A restarted Black Arm can find a respawn before Phoenix returns.
    // Neither player can act until the new lure has a fresh ready pair.
    if ((signal === 'cupboard-ready' && peer.signal === 'grip-defeated') ||
        (signal === 'grip-defeated' && peer.signal === 'cupboard-ready')) {
        auditEvent('setback', 'heroes-resume-lure', { partner: peer.name, signal, peer: peer.signal,
            ...snapshot(s), state: auditState(s) });
        return 'retry';
    }
    auditEvent('milestone', 'heroes-sync-' + signal, { partner: peer.name, peer: peer.signal,
        ...snapshot(s), state: auditState(s) });
    return peer.signal === 'retry-lure' ? 'retry' : 'ready';
}
