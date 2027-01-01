import { chooseTeleport, teleportMenu } from './teleport-dialog';
import { crossObstacle, singleObjectOperation } from '../obstacle';
import { auditEvent } from '../audit-trace';
import { abortable, executionContext, gameplayNow, throwIfExecutionAborted } from '../execution-context';
import type { BotSDK } from '../index';
import { sameWalkingRegion } from '../travel-route';
import type { ActionResult, BotWorldState, NearbyLoc, NearbyNpc } from '../types';
import type { Coord, Leg, Portal, PortalAction, TeleportLeg } from './levels';
import { requestToolkitRoute, type TransportCheck } from './planner-client';
import { TELEPORT_REFUSALS, teleportById, teleportUsable, type TeleportDef } from './teleports';
import { travelCapabilities } from './travel-capabilities';
import rawDoorStates from './door-states.json';
import scriptedDoors from './scripted-door-ids.json';
import { objTables, transportUsable, coinsForTransportRoute, transportCoinCharge } from './requirements';

// Compare a freshly observed dialogue page, not an old receipt from a prior admission.
function dialogText(state: BotWorldState): string {
    return [state.dialog.text ?? '', ...(state.dialog.allComponents ?? []).filter(c => c.type === 4).map(c => c.text)]
        .join(' ').replace(/@\w{3}@/g, '').replace(/\s+/g, ' ').trim();
}
function dialogPageKey(state: BotWorldState | null | undefined): string | undefined {
    const dialog = state?.dialog;
    return dialog?.isOpen ? dialog.pageId ?? JSON.stringify([dialog.text, dialog.options.map(o => o.text)]) : undefined;
}
function freshDialogue(before: BotWorldState, after: BotWorldState, fragments: readonly string[]): boolean {
    const matchesText = (text: string) => fragments.some(f => text.toLowerCase().includes(f.toLowerCase()));
    const display = dialogText(after);
    if (after.dialog.isOpen && !after.dialog.isWaiting && display &&
        (after.dialog.pageId !== before.dialog.pageId || !before.dialog.isOpen || display !== dialogText(before)) &&
        matchesText(display)) return true;
    return (after.recentDialogs ?? []).some(d => d.observationId !== undefined && before.revision !== undefined &&
        d.observationId > before.revision && matchesText(d.text.join(' ').replace(/\s+/g, ' ')));
}
function teleportBlocked(s: BotWorldState) {
    return s.bank?.isOpen || s.shop?.isOpen || s.dialog.isOpen || s.interface.isOpen ||
        s.modalOpen || s.trade?.isOpen || s.ge?.isOpen;
}
function teleportRefusal(s: BotWorldState, tick: number, revision?: number) {
    return s.gameMessages.find(m => m.type === 0 &&
        (revision !== undefined && m.observationId !== undefined ? m.observationId > revision : m.tick > tick) &&
        TELEPORT_REFUSALS.some(fragment => m.text.toLowerCase().includes(fragment.toLowerCase())))?.text;
}
function atAdmissionProbe(portal: Portal, at: Coord): boolean {
    return portal.action?.kind === 'npc' && portal.action.probeAdmission === true && portal.level === at.level &&
        distance(portal, at) <= 8;
}
type Position = { lifeId?: number };
type Walk = (tile: Coord, tolerance: number) => Promise<ActionResult>;
type Report = (message: string) => void;
type VerifyTransport = (id: string, version: string) => Promise<TransportCheck>;
type Dispatch = (send: () => Promise<ActionResult>, stand?: Coord) => Promise<ActionResult>;
type DoorState = { state: 'closed' | 'open'; pair?: number | null; op?: number };
const doorStates: Partial<Record<number, DoorState>> = rawDoorStates as Partial<Record<number, DoorState>>;
const scripted = new Set(scriptedDoors);
const slashWeapons = objTables().slash;

const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const matches = (from: Coord, to: Coord, radius = 0) => from.level === to.level && distance(from, to) <= radius;
const tile = (state?: BotWorldState | null): Coord | undefined => state?.player
    ? { x: state.player.worldX, z: state.player.worldZ, level: state.player.level } : undefined;
const place = ({ x, z, level }: Coord) => `(${x}, ${z}) on floor ${level}`;
const fail = (message: string, reason = 'unconfirmed_transition'): ActionResult => ({ success: false, reason, message });
const done: ActionResult = { success: true, message: 'Transition confirmed.' };

class ToolkitRouteExecution {
    constructor(private sdk: BotSDK, private initial: Position, private walk: Walk, private report?: Report,
        private verifyTransport?: VerifyTransport) {}

    private driveFailure?: ActionResult;

    private failedPortal(portal: Portal, from: Coord, result: ActionResult) {
        const state = this.sdk.getState();
        const actual = tile(state);
        auditEvent('setback', 'travel-portal-outcome', {
            id: portal.id, label: portal.label, reason: result.reason, message: result.message,
            from, expected: portal.dest, actual, coins: state && travelCapabilities(state).transports.coins,
            dialog: state?.dialog.isOpen ? state.dialog.options.map(o => ({ index: o.index, text: o.text })) : undefined,
            interfaceId: state?.interface.isOpen ? state.interface.interfaceId : undefined,
        });
    }

    private fundsFailure(label: string, required: number, available: number): ActionResult {
        return fail(`Insufficient coins for ${label}: need ${required}, have ${available}.`, 'insufficient_transport_funds');
    }

    private active(state?: BotWorldState | null): state is BotWorldState {
        return !!state?.player && state.inGame !== false && !state.player.isDead &&
            (this.initial.lifeId === undefined || state.player.lifeId === this.initial.lifeId);
    }

    private async observe(ready: (state: BotWorldState) => boolean, timeout: number): Promise<BotWorldState | undefined> {
        try {
            const state = await this.sdk.waitForCondition(s => !this.active(s) || ready(s), timeout, { expectedTimeout: true });
            return this.active(state) ? state : undefined;
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
        }
    }

    async execute(legs: readonly Leg[], destination: Coord, tolerance: number): Promise<ActionResult> {
        const initial = this.sdk.getState();
        const at = tile(initial);
        if (this.active(initial) && at) {
            const coins = travelCapabilities(initial).transports.coins ?? 0;
            const probes = legs.flatMap(leg => leg.portal?.id && atAdmissionProbe(leg.portal, at) &&
                coins < (leg.portal.req?.coins ?? 0) ? [leg.portal.id] : []);
            const required = coinsForTransportRoute(legs, probes);
            if (required > coins) {
                const result = this.fundsFailure('the complete travel route', required, coins);
                this.report?.(`Toolkit route preflight failed: ${result.message}`);
                auditEvent('setback', 'travel-route-funds', { required, coins, destination, from: at });
                return result;
            }
        }
        const descriptions = legs.map(leg => leg.portal ? leg.portal.label ?? leg.portal.id ??
            `transition object ${leg.portal.locId ?? 'unknown'} at ${place(leg.portal)}` : leg.teleport?.label ?? 'walk');
        this.report?.(`Toolkit route: ${descriptions.join(' → ')}.`);
        for (const [index, leg] of legs.entries()) {
            const step = `Toolkit leg ${index + 1}/${legs.length}: ${descriptions[index]}`;
            const failed = (stage: string, result: ActionResult): ActionResult => {
                const status = result.reason === 'replan_transport' ? 'replanning' :
                    result.reason === 'replan_teleport' ? 'no teleport' : 'failed';
                this.report?.(`${step} — ${status} during ${stage}: ${result.message}`);
                auditEvent('setback', 'travel-toolkit-leg', { index: index + 1, total: legs.length, label: descriptions[index],
                    portal: leg.portal?.id, teleport: leg.teleport?.id, stage, reason: result.reason, message: result.message,
                    actual: tile(this.sdk.getState()) });
                return result;
            };
            // The walker can open nearby doors during an approach.
            const preflight = this.checkTransport(leg.portal);
            if (preflight) {
                this.report?.(`${step} — verifying transport data.`);
                const rejected = await preflight;
                if (rejected) return failed('transport verification', rejected);
            }
            const before = this.sdk.getState();
            const start = tile(before);
            if (!this.active(before) || !start) return failed('player-state check', fail('Player state changed during toolkit travel.'));
            const intended = leg.waypoints.at(-1);
            this.report?.(`${step} — walking approach from ${place(start)}${intended ? ` to ${place({ ...intended, level: start.level })}` : ''}.`);
            const walked = await this.walkApproach(leg, start);
            if (!walked.success) return failed('walking approach', walked);
            if (walked.reason === 'replan_landing') return walked;
            if (!leg.portal && !leg.teleport) {
                this.report?.(`${step} — walking approach completed.`);
                continue;
            }
            const current = this.sdk.getState();
            const earlyLanding = this.approachLanding(leg.portal, start, current);
            if (earlyLanding) return this.resumeFromApproachLanding(earlyLanding);
            const approach = tile(current);
            if (!this.active(current) || !approach || !intended || !matches(approach, { ...intended, level: start.level })) {
                return failed('approach confirmation', fail('Player moved away from the planned transition approach.'));
            }
            this.report?.(`${step} — executing transition and confirming landing at ${place((leg.portal ?? leg.teleport!).dest)}.`);
            const result = leg.portal ? await this.portal(leg.portal, current, approach)
                : await this.teleport(leg.teleport!, current, approach);
            if (!result.success) {
                const landed = this.approachLanding(leg.portal, start, this.sdk.getState());
                if (landed) return this.resumeFromApproachLanding(landed);
                if (leg.portal) this.failedPortal(leg.portal, approach, result);
                return failed('transition execution or landing confirmation', result);
            }
            const landed = tile(this.sdk.getState());
            if (landed) this.report?.(`Landed at ${place(landed)}.`);
            if (!landed || leg.teleport && !matches(landed, leg.teleport.dest) ||
                leg.portal && !matches(landed, leg.portal.dest)) {
                this.report?.(`${step} — landing differed from the exact planned tile; replanning.`);
                return { success: true, reason: 'replan_landing', message: 'Continue from the observed landing.' };
            }
            this.report?.(`${step} — transition completed.`);
        }
        this.report?.(`Final walk: approaching ${place(destination)} (tolerance ${tolerance}).`);
        const final = await this.walk(destination, tolerance);
        this.report?.(`Final walk ${final.success ? 'completed' : 'failed'}: ${final.message}`);
        return final;
    }

    private checkTransport(portal?: Portal): Promise<ActionResult | undefined> | undefined {
        if (!this.verifyTransport || !portal?.id || !portal.transportVersion) return;
        const label = portal.label ?? portal.id;
        return this.verifyTransport(portal.id, portal.transportVersion).then(status => {
            throwIfExecutionAborted();
            if (status === 'changed') return fail(`Transport data changed for ${label}.`, 'replan_transport');
            if (status === 'unavailable') return fail(`Could not verify transport data for ${label}.`, 'transport_validation_unavailable');
        });
    }

    private transportDispatch(portal: Portal, from: Coord): Dispatch {
        if (!this.verifyTransport || !portal.id || !portal.transportVersion) return send => send();
        let started = false;
        return async (send, stand = from) => {
            if (!started) {
                const rejected = await this.checkTransport(portal);
                if (rejected) return rejected;
                const state = this.sdk.getState();
                const current = tile(state);
                if (!this.active(state) || !current || !matches(current, stand)) {
                    return fail('Player moved away from the planned transport approach.');
                }
                const caps = travelCapabilities(state).transports;
                if (portal.id && atAdmissionProbe(portal, current)) caps.admissionProbes = [portal.id];
                if (!transportUsable(portal, caps)) {
                    const cost = transportCoinCharge(portal, caps.coins ?? 0);
                    if (cost > (caps.coins ?? 0)) return this.fundsFailure(portal.label ?? portal.id ?? place(portal), cost, caps.coins ?? 0);
                    return fail('Requirements changed while verifying the transport.', 'portal_unavailable');
                }
                // Reacquiring a moving NPC before a send must still revalidate the transport.
                const result = await send();
                started = result.success;
                return result;
            }
            return send();
        };
    }

    private approachLanding(portal: Portal | undefined, start: Coord, state: BotWorldState | null): Coord | undefined {
        // Auto-opening an ordinary-looking door can trigger a portal before the
        // planned interaction. Only recognise cross-region landings here.
        if (!portal || sameWalkingRegion(start, portal.dest) || !this.active(state)) return;
        const current = tile(state);
        if (current && matches(current, portal.dest)) return current;
    }

    private resumeFromApproachLanding(landing: Coord): ActionResult {
        this.report?.(`Landed at ${place(landing)} while approaching the transition. Replanning from the landing.`);
        return { success: true, reason: 'replan_landing', message: 'Continue from the observed landing.' };
    }

    private async walkApproach(leg: Leg, start: Coord): Promise<ActionResult> {
        const walk = async () => {
            // Later waypoints keep the walker on the chosen side of closed gates.
            for (const point of leg.waypoints.slice(1)) {
                const result = await this.walk({ ...point, level: start.level }, 0);
                if (!result.success) return result;
            }
            return done;
        };
        if (!leg.portal || sameWalkingRegion(start, leg.portal.dest)) return walk();

        const parent = executionContext.getStore();
        const landingReached = new AbortController();
        const reason = new Error('Reached the portal landing during the approach.');
        let landing: Coord | undefined;
        const observe = (state: BotWorldState | null) => {
            const arrived = this.approachLanding(leg.portal, start, state);
            if (!arrived) return;
            landing = arrived;
            landingReached.abort(reason);
        };
        const unsubscribe = this.sdk.onStateUpdate(observe);
        const signal = parent ? AbortSignal.any([parent.signal, landingReached.signal]) : landingReached.signal;
        try {
            observe(this.sdk.getState());
            const result = await executionContext.run({ ...parent, signal }, () => {
                throwIfExecutionAborted();
                return abortable(walk());
            });
            throwIfExecutionAborted();
            const landed = landing ?? this.approachLanding(leg.portal, start, this.sdk.getState());
            return landed ? this.resumeFromApproachLanding(landed) : result;
        } catch (error) {
            throwIfExecutionAborted();
            if (error !== reason || !landing) throw error;
            return this.resumeFromApproachLanding(landing);
        } finally {
            unsubscribe();
        }
    }

    private async lookup(level: number, x: number, z: number, locIds: readonly number[]): Promise<NearbyLoc | undefined> {
        const state = this.sdk.getState();
        const at = tile(state);
        if (!this.active(state) || !at || level !== at.level) return;
        const radius = Math.min(36, Math.max(8, distance(at, { level, x, z }) + 2));
        const objects = await this.sdk.scanNearbyLocs(radius);
        const current = this.sdk.getState();
        const currentTile = tile(current);
        if (!this.active(current) || !currentTile || !matches(at, currentTile)) return;
        return objects.find(loc => loc.level === level && loc.x === x && loc.z === z &&
            loc.reachable !== false && (locIds.length ? locIds.includes(loc.id) : loc.optionsWithIndex.some(op => /climb/i.test(op.text))));
    }

    private async objectOp(portal: Portal, dispatch: Dispatch, item?: number, crossing = false): Promise<ActionResult> {
        const ids = [portal.locId, portal.altLocId].filter((id): id is number => id !== undefined);
        let loc = await this.lookup(portal.level, portal.x, portal.z, ids);
        if (!loc) return fail(`No usable transition object at ${place(portal)}.`, crossing ? 'obstacle_missing' : 'portal_unavailable');
        if (item !== undefined) {
            const target = loc;
            return dispatch(async () => {
                const pack = this.sdk.getInventory().find(i => i.id === item);
                return pack ? this.sdk.sendUseItemOnLoc(pack.slot, target.x, target.z, target.id)
                    : fail(`Required travel item ${item} is missing from the backpack.`, 'portal_unavailable');
            });
        }
        if (portal.altLocId && loc.id !== portal.altLocId) {
            const open = loc.optionsWithIndex.find(option => /^open$/i.test(option.text));
            const knownDoor = doorStates[loc.id];
            if (open && (!knownDoor || scripted.has(loc.id))) {
                const target = loc;
                const sent = await dispatch(() => this.sdk.sendInteractLoc(target.x, target.z, target.id, open.opIndex));
                if (!sent.success) return sent;
                const openId = portal.altLocId;
                const revealed = await this.observe(s => s.nearbyLocs.some(o =>
                    o.id === openId && o.x === portal.x && o.z === portal.z && o.level === portal.level), 6000);
                if (!revealed) return fail('Could not confirm the transition opened.');
                loc = await this.lookup(portal.level, portal.x, portal.z, [openId]);
            }
        }
        const op = portal.op ?? 1;
        if (!loc?.optionsWithIndex.some(entry => entry.opIndex === op)) {
            return fail(`Transition action unavailable at ${place(portal)}.`, 'portal_unavailable');
        }
        const target = loc;
        return dispatch(() => this.sdk.sendInteractLoc(target.x, target.z, target.id, op));
    }

    private async drive(ready: (state: BotWorldState) => boolean,
        options: { choices?: readonly string[]; defaultChoice?: boolean; modal?: number; button?: number; timeout?: number; beforePage?: string } = {}):
        Promise<BotWorldState | undefined> {
        this.driveFailure = undefined;
        const patterns = options.choices?.map(text => new RegExp(text, 'i')) ?? [];
        const deadline = gameplayNow(this.sdk) + (options.timeout ?? 12_000);
        const clicked = new Set<string>();
        // A transport only owns dialogue opened by its own action. In particular,
        // a ship landing may be observed before the previous conversation clears.
        if (options.beforePage !== undefined) clicked.add(options.beforePage);
        for (;;) {
            const action = (state: BotWorldState) => {
                if (options.modal !== undefined && options.button !== undefined &&
                    state.interface.isOpen && state.interface.interfaceId === options.modal && !clicked.has('interface')) {
                    return { key: 'interface', button: options.button };
                }
                const dialog = state.dialog;
                // A dispatched Continue changes the page ID immediately. The old button can
                // stay visible until the server sends the next page.
                if (!dialog.isOpen || dialog.isWaiting) return;
                const key = dialogPageKey(state)!;
                if (clicked.has(key)) return;
                const choices = dialog.options.filter(o => o.index > 0);
                const match = choices.find(o => patterns.some(p => p.test(o.text))) ??
                    (choices.length === 1 && /^click here to continue[.!]?$/i.test(choices[0]!.text.trim())
                        ? choices[0] : options.defaultChoice ? choices[0] : undefined);
                if (match) return { key, option: match.index };
            };
            const left = deadline - gameplayNow(this.sdk);
            const state = left > 0 ? await this.observe(s => ready(s) || !!action(s), left) : undefined;
            if (!state) {
                const last = this.sdk.getState();
                if (this.active(last) && ready(last)) return last;
                if (this.active(last) && last.dialog.isOpen && !last.dialog.isWaiting &&
                    last.dialog.options.some(o => o.index > 0) && !action(last) &&
                    !clicked.has(dialogPageKey(last)!)) {
                    this.driveFailure = fail(`No matching transport dialogue choice: ${last.dialog.options.map(o => o.text).join(' | ')}.`, 'transport_dialogue_unconfirmed');
                }
                return;
            }
            if (ready(state)) return state;
            const next = action(state);
            if (!next) return;
            clicked.add(next.key);
            const sent = next.button !== undefined ? await this.sdk.sendClickComponent(next.button)
                : await this.sdk.sendClickDialog(next.option);
            if (!sent.success) {
                const last = this.sdk.getState();
                if (this.active(last) && ready(last)) return last;
                this.driveFailure = fail(`Transport dialogue dispatch failed: ${sent.reason ?? sent.message ?? 'unknown refusal'}.`, 'transport_dialogue_unconfirmed');
                if (sent.reason === 'client_rejected' || sent.reason === 'stale_dialog' || sent.reason === 'no_dialog') {
                    // A rejected dialogue click does not cancel an already dispatched
                    // NPC/object operation. Observe its landing or a different page
                    // until the original deadline, without clicking the same page again.
                    this.report?.(`Transport dialogue click rejected (${sent.reason}); waiting for the landing or a fresh page.`);
                    continue;
                }
                return;
            }
        }
    }

    private landed(state: BotWorldState, from: Coord, dest: Coord, radius = 0): boolean {
        const current = tile(state);
        return !!current && !matches(current, from) && matches(current, dest, radius);
    }

    private async npcOp(action: Extract<PortalAction, { kind: 'npc' | 'admission' }>, dispatch: Dispatch): Promise<ActionResult> {
        const candidates = (state: BotWorldState) => state.nearbyNpcs
            .filter(n => n.id === action.npc && n.optionsWithIndex.some(o => o.opIndex === action.npcOp))
            .sort((a, b) => Number(a.reachable === false) - Number(b.reachable === false) || a.distance - b.distance);
        const position = (npc: NearbyNpc, level: number) =>
            ({ x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, level });
        for (;;) {
            throwIfExecutionAborted();
            const state = await this.observe(s => candidates(s).length > 0, 3000);
            const at = tile(state);
            if (!state || !at) return fail(`Required travel NPC ${action.npc} is unavailable.`, 'portal_unavailable');
            let moved = false;
            for (const npc of candidates(state)) {
                const target = position(npc, at.level);
                const size = npc.size ?? 1;
                const { npcStand, error } = await requestToolkitRoute(at, target, { npcSize: size }, executionContext.getStore()?.signal);
                throwIfExecutionAborted();
                if (error) return fail(error, 'route_search_unavailable');
                if (!npcStand) continue;
                const current = this.sdk.getState();
                if (!this.active(current) || !matches(tile(current)!, at)) return fail('Player changed during NPC approach.');
                if (!matches(at, npcStand)) {
                    this.report?.(`Approaching ${npc.name} at ${place(target)} via ${place(npcStand)}.`);
                    const walked = await this.walk(npcStand, 0);
                    if (!walked.success) return walked;
                }
                // Walking and checking a hot transport can both outlast an NPC step.
                const sent = await dispatch(async () => {
                    const latest = this.sdk.getState();
                    if (!this.active(latest) || !matches(tile(latest)!, npcStand)) return fail('NPC approach interrupted.');
                    const live = candidates(latest).find(n => n.index === npc.index);
                    if (!live || !matches(position(live, at.level), target) || (live.size ?? 1) !== size) {
                        return fail('Travel NPC moved.', 'npc_moved');
                    }
                    if (live.reachable === false) return fail('Travel NPC is unreachable.', 'cant_reach');
                    this.report?.(`Interacting with ${live.name} at ${place(target)} from ${place(npcStand)}.`);
                    return this.sdk.sendInteractNpc(live.index, action.npcOp);
                }, npcStand);
                if (sent.reason !== 'npc_moved') return sent;
                moved = true;
                break;
            }
            if (!moved) return fail(`No interaction tile for travel NPC ${action.npc} from ${place(at)}.`, 'portal_unavailable');
        }
    }

    private async cross(portal: Portal, from: Coord, landed: (s: BotWorldState) => boolean,
        choices?: string[], item?: number, cleared?: (s: BotWorldState) => boolean,
        refused?: (s: BotWorldState) => boolean): Promise<ActionResult> {
        const beforePage = dialogPageKey(this.sdk.getState());
        const result = await crossObstacle(this.sdk, {
            from, obstacle: portal, landed, report: this.report, handleDialogue: true,
            useItem: portal.action?.kind === 'useitem' ? portal.action.obj : undefined,
            usable: s => transportUsable(portal, travelCapabilities(s).transports),
            // Static collision still contains the cut obstacle. Let the live
            // client cross the opened tile and observe the exact landing.
            cleared, walkThrough: cleared ? ready => this.transportDispatch(portal, from)(() => ready() ?
                this.sdk.sendWalk(portal.dest.x, portal.dest.z) : Promise.resolve(fail('Opening changed.', 'busy'))) : undefined,
            send: ready => {
                const dispatch = this.transportDispatch(portal, from);
                return this.objectOp(portal, send => dispatch(() => ready() ? send() :
                    Promise.resolve(fail('Crossing state changed before dispatch.', 'busy'))), item, true);
            },
        });
        if (result.reason !== 'dialogue') return result;
        return await this.drive(s => landed(s) || !!refused?.(s), { choices, beforePage }) ? done :
            this.driveFailure ?? fail('Could not confirm landing after crossing dialogue.');
    }

    // A completed journal may precede permanent admission. Probe the object first.
    // Only a new, specific refusal authorizes approaching the NPC. Never select
    // a default menu option or infer an unlock from a dialogue dispatch.
    private async admission(portal: Portal, action: Extract<PortalAction, { kind: 'admission' }>,
        from: Coord, landed: (s: BotWorldState) => boolean): Promise<ActionResult> {
        const uncertain = (why: string) => fail(why, 'transport_dialogue_unconfirmed');
        let interrupted = false, replaced = false, warned = false;
        for (;;) {
            throwIfExecutionAborted();
            const start = this.sdk.getState();
            if (!this.active(start)) return fail('Player changed during admission.');
            if (landed(start)) return done;
            if (!matches(tile(start)!, from) || start.dialog.isOpen) return uncertain('Admission approach changed.');
            const refused = (s: BotWorldState) => !s.dialog.isOpen && freshDialogue(start, s, [action.refusal]);
            const crossing = await this.cross(portal, from, landed, undefined, undefined, undefined, refused);
            if (!crossing.success) return crossing;
            const before = this.sdk.getState();
            if (!this.active(before)) return fail('Player changed after admission check.');
            if (landed(before)) return done;
            if (!refused(before) || warned) return uncertain('Passage still unconfirmed after admission check.');

            this.report?.('Passage refused. Requesting admission from the travel NPC.');
            const sent = await this.npcOp(action, this.transportDispatch(portal, from));
            if (!sent.success) return sent;
            const recovery = action.replacement;
            const hasItem = (s: BotWorldState) => s.inventory.some(i => i.id === recovery?.item && i.count > 0);
            const recovered = (s: BotWorldState) => !!recovery && !hasItem(before) && hasItem(s) &&
                freshDialogue(before, s, [recovery.finish]);
            const finished = (s: BotWorldState) => freshDialogue(before, s, [action.finish]);
            const observed = await this.drive(s => landed(s) || (!s.dialog.isOpen && (finished(s) || recovered(s))),
                { timeout: 30_000 });
            const after = observed ?? this.sdk.getState();
            if (!this.active(after)) return fail('Player changed during admission dialogue.');
            if (landed(after)) return done;
            if (this.driveFailure || after.dialog.isOpen) return this.driveFailure ?? uncertain('Admission dialogue still open.');
            if (finished(after)) {
                warned = true;
                this.report?.('Admission dialogue finished. Checking passage.');
            } else if (!replaced && recovered(after)) {
                replaced = true;
                this.report?.('Replacement item received. Checking passage again.');
            } else if (!interrupted && freshDialogue(before, after, [action.warning])) {
                interrupted = true;
                this.report?.('Admission dialogue interrupted. Checking passage again.');
            } else {
                return uncertain('No new admission or replacement confirmed.');
            }
            const returned = await this.walk(from, 0);
            if (!returned.success) return returned;
        }
    }

    private async portal(portal: Portal, state: BotWorldState, from: Coord): Promise<ActionResult> {
        const label = portal.label ?? `transition at ${place(portal)}`;
        const caps = travelCapabilities(state).transports;
        if (portal.id && atAdmissionProbe(portal, from)) caps.admissionProbes = [portal.id];
        if (!transportUsable(portal, caps)) {
            const cost = transportCoinCharge(portal, caps.coins ?? 0);
            if (cost > (caps.coins ?? 0)) return this.fundsFailure(label, cost, caps.coins ?? 0);
            return fail(`Requirements changed for ${label}.`, 'portal_unavailable');
        }
        this.report?.(`Using ${label} from ${place(from)}.`);
        const dispatch = this.transportDispatch(portal, from);
        const action = portal.action;
        const radius = portal.trust === 'estimate' && distance(from, portal.dest) > 2 ? 2 : 0;
        const landed = (s: BotWorldState) => this.landed(s, from, portal.dest, radius);
        const unconfirmed = () => this.driveFailure ?? fail(`Could not confirm ${label} landed at ${place(portal.dest)}; observed ${tile(this.sdk.getState()) ? place(tile(this.sdk.getState())!) : 'no active position'}.`);
        this.driveFailure = undefined;
        const messages = (s: BotWorldState, fragments: readonly string[], since = state) => s.gameMessages.some(message =>
            message.type === 0 && (message.observationId !== undefined && since.revision !== undefined
                ? message.observationId > since.revision : message.tick >= since.tick && !since.gameMessages.includes(message)) &&
            fragments.some(fragment => message.text.toLowerCase().includes(fragment.toLowerCase())));
        if (action?.kind === 'admission') return this.admission(portal, action, from, landed);
        if (action?.kind === 'chain') {
            for (const [index, step] of action.steps.entries()) {
                const stand = { ...step.from, level: portal.level };
                const current = tile(this.sdk.getState());
                if (!current || !matches(current, stand)) return unconfirmed();
                const next = action.steps[index + 1];
                const expect = next ? { ...next.from, level: portal.level } : portal.dest;
                const edge = { ...portal, x: step.x, z: step.z, locId: step.locId, op: step.op,
                    altLocId: undefined, dest: expect, stand: step.from };
                const result = await this.cross(edge, stand, s => this.landed(s, stand, expect), action.choose);
                if (!result.success) return result;
            }
            return done;
        }
        let beforePage = dialogPageKey(state);
        if (action?.kind === 'npc') {
            const probe = action.then === 'oploc' && action.probeAdmission;
            for (;;) {
                throwIfExecutionAborted();
                const start = this.sdk.getState();
                if (!this.active(start)) return fail('Player changed before transport interaction.');
                if (landed(start)) return done;
                if (probe) {
                    const checked = await singleObjectOperation(this.sdk, () => this.objectOp(portal, dispatch));
                    if (!checked.success) return checked;
                    const refused = (s: BotWorldState) => freshDialogue(start, s, action.admissionRefusal ?? []);
                    const observed = await this.observe(s => landed(s) || refused(s), 12_000);
                    const latest = observed ?? this.sdk.getState();
                    if (this.active(latest) && landed(latest)) return done;
                    if (!observed || !refused(observed)) return fail(`Could not confirm existing admission or an admission refusal for ${label}.`);
                    const available = travelCapabilities(observed).transports.coins ?? 0;
                    const cost = transportCoinCharge(portal, available);
                    if (available < cost) return this.fundsFailure(label, cost, available);
                    this.report?.(`Admission is required; paying ${cost} gp for ${label}.`);
                }
                const paymentStart = this.sdk.getState();
                if (!this.active(paymentStart)) return fail('Player changed before travel NPC interaction.');
                const options = { choices: action.choose, defaultChoice: !action.choose?.length,
                    modal: action.ifModal, button: action.ifButton, timeout: 30_000, beforePage: dialogPageKey(paymentStart) };
                const sent = await this.npcOp(action, dispatch);
                if (!sent.success && !(probe && sent.reason === 'cant_reach')) return sent;
                if (action.then === 'land') return await this.drive(landed, options) ? done : unconfirmed();
                const paid = (s: BotWorldState) => !!(action.doneItem && s.inventory.some(item => item.id === action.doneItem)) ||
                    messages(s, action.doneMsgs ?? [], paymentStart) || freshDialogue(paymentStart, s, action.doneDialogs ?? []);
                const blocked = (s: BotWorldState) => !!probe && messages(s, ["can't reach that"], paymentStart);
                const observed = sent.success ? await this.drive(s => landed(s) || paid(s) || blocked(s), options) : undefined;
                if (observed && landed(observed)) return done;
                if (observed && paid(observed)) break;
                // Never replay Pay on an uncertain result. Enter first, and only a
                // new explicit refusal can authorize another payment.
                const latest = this.sdk.getState();
                if (!probe || !this.active(latest) || this.driveFailure ||
                    (latest.dialog.isOpen && dialogPageKey(latest) !== options.beforePage)) {
                    return this.driveFailure ?? fail(`Could not confirm payment or access dialogue for ${label}.`, 'transport_dialogue_unconfirmed');
                }
                this.report?.(`NPC interaction interrupted for ${label}. Checking admission again.`);
            }
            beforePage = dialogPageKey(this.sdk.getState());
        }
        // Replay just the free object operation. Never replay a fare, NPC
        // admission, item consumption or a dialogue choice on a missing landing.
        if (!portal.req?.coins && !portal.req?.coinFare && action?.kind !== 'npc') {
            if (action?.kind === 'useitem') return this.cross(portal, from, landed, undefined, action.obj);
            if (action?.kind === 'walkafter') {
                const knife = !caps.worn?.some(id => slashWeapons.has(id)) ? action.knife : undefined;
                return this.cross(portal, from, landed, undefined, knife, s => messages(s, action.doneMsgs));
            }
            return this.cross(portal, from, landed, action?.kind === 'oploc' ? action.choose : undefined);
        }
        const sent = await singleObjectOperation(this.sdk, () =>
            this.objectOp(portal, dispatch, action?.kind === 'useitem' ? action.obj : undefined));
        if (!sent.success) return sent;
        return await this.drive(landed, { choices: action?.kind === 'oploc' ? action.choose : undefined, beforePage }) ? done : unconfirmed();
    }

    private rejectedTeleport(sent: ActionResult, from: Coord): ActionResult {
        throwIfExecutionAborted();
        const current = this.sdk.getState();
        if (sent.reason !== 'client_rejected' && sent.reason !== 'wrong_spellbook') return sent;
        if (!this.active(current) || this.sdk.getStateAge() > 2000 ||
            !matches(tile(current)!, from) || teleportBlocked(current)) return sent;
        return fail(sent.message, 'replan_teleport');
    }

    private async castSpell(leg: TeleportLeg, state: BotWorldState, from: Coord, definition: TeleportDef): Promise<ActionResult> {
        const { tick, revision } = state;
        if (teleportBlocked(state)) return fail(`Close the open interface before using ${leg.label}.`);
        const runes = definition.runes ?? [];
        const counts = (s: BotWorldState) => runes.map(({ obj }) =>
            s.inventory.reduce((n, i) => i.id === obj ? n + i.count : n, 0));
        const magicXp = (s: BotWorldState) => s.skills.find(skill => skill.name.toLowerCase() === 'magic')?.experience;
        const before = counts(state);
        const xp = magicXp(state);
        throwIfExecutionAborted();
        const sent = await this.sdk.sendClickComponent(definition.spellCom!);
        if (!sent.success) return this.rejectedTeleport(sent, from);

        // IF_BUTTON acknowledgement only confirms dispatch. The game removes runes and grants
        // XP before the delayed jump. Remember transient evidence even if the animation ends.
        let started = false;
        let refusal: string | undefined;
        const observeCast = (s: BotWorldState) => {
            if (this.landed(s, from, leg.dest, leg.scatter + 2)) return true;
            started ||= s.player?.animId === 714 || s.player?.spotanimId === 111 ||
                magicXp(s) !== xp || counts(s).some((n, i) => n !== before[i]);
            refusal ??= teleportRefusal(s, tick, revision);
            return !!refusal && !started;
        };
        const after = await this.observe(observeCast, 12_000) ?? this.sdk.getState();
        throwIfExecutionAborted();
        if (!this.active(after)) return fail(`Player state changed during ${leg.label}.`);
        observeCast(after);
        if (this.landed(after, from, leg.dest, leg.scatter + 2)) return done;
        const remaining = counts(after);
        const inventory = runes.map(({ obj }, i) => {
            const name = state.inventory.find(item => item.id === obj)?.name ?? `rune ${obj}`;
            return `${name} ${before[i]} → ${remaining[i]}`;
        });
        const elapsed = after.tick - tick;
        const detail = refusal ?? (started ? 'Cast activity observed without a landing.' : 'No cast activity observed.');
        const message = `${leg.label} unconfirmed at ${place(tile(after)!)} after ${elapsed} ticks. ${detail} ${inventory.join(', ')}.`;
        // A refusal or a full timeout with fresh, unchanged state permits a non-teleport route.
        // Never use a frozen feed, an in-flight cast, or unexpected movement as permission to walk.
        const recover = !started && (refusal || elapsed >= 5) && this.sdk.getStateAge() <= 2000 &&
            !teleportBlocked(after) && matches(tile(after)!, from);
        return fail(message, recover ? 'replan_teleport' : 'unconfirmed_transition');
    }

    private async teleport(leg: TeleportLeg, state: BotWorldState, from: Coord): Promise<ActionResult> {
        const definition = teleportById(leg.id);
        // The magic tab can change while the route is being planned or walked.
        if (definition?.kind === 'spell' && state.player?.spellbook !== 'standard') {
            return this.rejectedTeleport(fail(`Skipping ${definition.label} without the standard spellbook.`, 'wrong_spellbook'), from);
        }
        if (!definition || !teleportUsable(definition, travelCapabilities(state).teleports, from).ok) {
            return fail(`Requirements changed for ${leg.label}.`, 'portal_unavailable');
        }
        this.report?.(`Using ${leg.label} toward ${place(leg.dest)}.`);
        if (definition.kind === 'spell') {
            if (definition.spellCom === undefined || definition.spellCom !== leg.spellCom || leg.kind !== 'spell') {
                return fail('Invalid teleport spell component.', 'portal_unavailable');
            }
            return this.castSpell(leg, state, from, definition);
        }
        const item = state.inventory.find(i => definition.items?.includes(i.id));
        if (!item || leg.kind !== 'item') return fail('Teleport action unavailable.', 'portal_unavailable');
        const { tick, revision } = state;
        const { slot, id, count } = item;
        let started = false;
        let refusal: string | undefined;
        const finished = (s: BotWorldState) => {
            started ||= s.player?.animId === 714 || s.player?.spotanimId === 111 ||
                !s.inventory.some(i => i.slot === slot && i.id === id && i.count === count) || !matches(tile(s)!, from);
            refusal ??= teleportRefusal(s, tick, revision);
            return this.landed(s, from, leg.dest, leg.scatter + 2) || (!!refusal && !started);
        };
        const choice = definition.choice;
        let page: BotWorldState | undefined = state;
        if (!state.dialog.isOpen) {
            const sent = await this.sdk.sendUseItem(slot, definition.itemOp ?? 4);
            if (!sent.success) return this.rejectedTeleport(sent, from);
            page = await this.observe(s => finished(s) || (!!choice && s.dialog.isOpen && !s.dialog.isWaiting), 12_000);
        }
        throwIfExecutionAborted();
        let attemptTick = tick;
        if (page && !finished(page) && page.dialog.isOpen) {
            if (!choice || started || this.sdk.getStateAge() > 2000 || teleportMenu(page)?.items !== definition.items) {
                return fail(`Cannot select ${leg.label} from the open dialogue.`, 'transport_dialogue_unconfirmed');
            }
            attemptTick = page.tick;
            const selected = await chooseTeleport(this.sdk, page, choice);
            if (!selected?.success) return selected ?? fail('Teleport dialogue changed before selection.');
            await this.observe(finished, 12_000);
        }
        throwIfExecutionAborted();
        const after = this.sdk.getState();
        if (!this.active(after)) return fail(`Player state changed during ${leg.label}.`);
        finished(after);
        if (this.landed(after, from, leg.dest, leg.scatter + 2)) return done;
        const recover = !started && (refusal || after.tick - attemptTick >= 5) && this.sdk.getStateAge() <= 2000 &&
            !teleportBlocked(after);
        return fail(`Could not confirm ${leg.label} landed near ${place(leg.dest)}.${refusal ? ' ' + refusal : ''}`,
            recover ? 'replan_teleport' : 'unconfirmed_transition');
    }
}

export function executeToolkitRoute(sdk: BotSDK, initial: Position, legs: readonly Leg[], destination: Coord,
    tolerance: number, walk: Walk, report?: Report, verifyTransport?: VerifyTransport): Promise<ActionResult> {
    return new ToolkitRouteExecution(sdk, initial, walk, report, verifyTransport).execute(legs, destination, tolerance);
}
