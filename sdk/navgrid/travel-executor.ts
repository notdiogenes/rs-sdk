import { auditEvent } from '../audit-trace';
import { abortable, executionContext, throwIfExecutionAborted } from '../execution-context';
import type { BotSDK } from '../index';
import { sameWalkingRegion } from '../travel-route';
import type { ActionResult, BotWorldState, NearbyLoc, NearbyNpc } from '../types';
import type { Coord, Leg, Portal, PortalAction, TeleportLeg } from './levels';
import { requestToolkitRoute, type TransportCheck } from './planner-client';
import { teleportById, teleportUsable } from './teleports';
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
                this.report?.(`${step} — ${result.reason === 'replan_transport' ? 'replanning' : 'failed'} during ${stage}: ${result.message}`);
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

    private async objectOp(portal: Portal, dispatch: Dispatch, item?: number): Promise<ActionResult> {
        const ids = [portal.locId, portal.altLocId].filter((id): id is number => id !== undefined);
        let loc = await this.lookup(portal.level, portal.x, portal.z, ids);
        if (!loc) return fail(`No usable transition object at ${place(portal)}.`, 'portal_unavailable');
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
        const deadline = Date.now() + (options.timeout ?? 12_000);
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
            const left = deadline - Date.now();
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

    private async npcOp(action: Extract<PortalAction, { kind: 'npc' }>, dispatch: Dispatch): Promise<ActionResult> {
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

    // Only reversible, exact-side crossings opt in. Another player can remove
    // the object while our action is queued, silently cancelling that action.
    private async crossRespawningObject(portal: Portal, from: Coord): Promise<ActionResult> {
        if (!portal.stand || !portal.locId || portal.action || !matches(from, { ...portal.stand, level: portal.level })) {
            return fail('Respawning crossing requires its exact starting tile.');
        }
        const label = portal.label ?? portal.id;
        const atStart = (s: BotWorldState) => this.active(s) && matches(tile(s)!, from);
        const present = (s: BotWorldState) => s.nearbyLocs.some(l => l.id === portal.locId &&
            l.x === portal.x && l.z === portal.z && l.level === portal.level);
        let attempts = 0;
        let lastDispatch: number | undefined;
        let missing = false;
        for (;;) {
            throwIfExecutionAborted();
            const state = this.sdk.getState();
            if (!this.active(state)) return fail('Player changed during crossing.');
            if (matches(tile(state)!, portal.dest)) return done;
            if (!atStart(state)) return fail(`Left the starting side of ${label} without reaching the landing.`);
            if (!transportUsable(portal, travelCapabilities(state).transports)) {
                return fail(`Requirements changed for ${label}.`, 'portal_unavailable');
            }
            const tick = state.tick;
            const visible = present(state);
            if (!visible && lastDispatch !== undefined) missing = true;
            // An unsuccessful swing already queues another in the server script.
            // Allow a full swing and its result to arrive if a despawn was missed.
            const idle = (state.player!.animId ?? -1) === -1;
            if (lastDispatch === undefined || (idle && ((missing && visible) || tick - lastDispatch >= 6))) {
                const dispatch = this.transportDispatch(portal, from);
                const sent = await this.objectOp(portal, send => dispatch(async () => {
                    const latest = this.sdk.getState();
                    if (!latest || !atStart(latest)) return fail('Crossing position changed.');
                    if (attempts && (latest.player!.animId ?? -1) !== -1) return fail('Crossing still active.', 'busy');
                    if (attempts) this.report?.(`Retrying ${label} from ${place(from)} on tick ${latest.tick}.`);
                    attempts++;
                    return send();
                }));
                const latest = this.sdk.getState();
                if (!this.active(latest)) return fail('Player changed during crossing.');
                if (matches(tile(latest)!, portal.dest)) return done;
                if (!atStart(latest)) return fail('Player moved off the crossing approach.');
                if (!sent.success && !['portal_unavailable', 'invalid_target', 'target_not_found', 'client_rejected', 'busy'].includes(sent.reason ?? '')) return sent;
                missing = !sent.success;
                lastDispatch = tick;
            }
            const next = await this.observe(s => s.tick > tick || !atStart(s), Infinity);
            if (!next) return fail('Player changed during crossing.');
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
        if (portal.retryOnRespawn) return this.crossRespawningObject(portal, from);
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
        if (action?.kind === 'chain') {
            for (const [index, step] of action.steps.entries()) {
                const stand = { ...step.from, level: portal.level };
                const current = tile(this.sdk.getState());
                if (!current || !matches(current, stand)) return unconfirmed();
                const next = action.steps[index + 1];
                const expect = next ? { ...next.from, level: portal.level } : portal.dest;
                const beforePage = dialogPageKey(this.sdk.getState());
                const sent = await this.objectOp({ ...portal, x: step.x, z: step.z, locId: step.locId, op: step.op,
                    altLocId: undefined }, dispatch);
                if (!sent.success) return sent;
                if (!await this.drive(s => this.landed(s, stand, expect), { choices: action.choose, beforePage })) return unconfirmed();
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
                    const checked = await this.objectOp(portal, dispatch);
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
        const sent = await this.objectOp(portal, dispatch, action?.kind === 'useitem' ? action.obj :
            action?.kind === 'walkafter' && !caps.worn?.some(id => slashWeapons.has(id)) ? action.knife : undefined);
        if (!sent.success) return sent;
        if (action?.kind === 'walkafter') {
            const cleared = await this.observe(s => landed(s) || messages(s, action.doneMsgs), 8000);
            if (!cleared) return unconfirmed();
            return landed(cleared) ? done : this.walk(portal.dest, 0);
        }
        return await this.drive(landed, { choices: action?.kind === 'oploc' ? action.choose : undefined, beforePage }) ? done : unconfirmed();
    }

    private async teleport(leg: TeleportLeg, state: BotWorldState, from: Coord): Promise<ActionResult> {
        const definition = teleportById(leg.id);
        if (!definition || !teleportUsable(definition, travelCapabilities(state).teleports, from).ok) {
            return fail(`Requirements changed for ${leg.label}.`, 'portal_unavailable');
        }
        this.report?.(`Using ${leg.label} toward ${place(leg.dest)}.`);
        const item = state.inventory.find(i => leg.items?.includes(i.id));
        const beforePage = dialogPageKey(this.sdk.getState());
        const sent = leg.kind === 'spell' && leg.spellCom !== undefined ? await this.sdk.sendClickComponent(leg.spellCom)
            : item ? await this.sdk.sendUseItem(item.slot, leg.itemOp ?? 4) : fail('Teleport action unavailable.', 'portal_unavailable');
        if (!sent.success) return sent;
        const landed = await this.drive(s => this.landed(s, from, leg.dest, leg.scatter + 2),
            { beforePage, choices: leg.choice ? [`^${leg.choice.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`] : undefined });
        return landed ? done : fail(`Could not confirm ${leg.label} landed near ${place(leg.dest)}.`);
    }
}

export function executeToolkitRoute(sdk: BotSDK, initial: Position, legs: readonly Leg[], destination: Coord,
    tolerance: number, walk: Walk, report?: Report, verifyTransport?: VerifyTransport): Promise<ActionResult> {
    return new ToolkitRouteExecution(sdk, initial, walk, report, verifyTransport).execute(legs, destination, tolerance);
}
