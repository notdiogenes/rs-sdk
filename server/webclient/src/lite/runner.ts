// Headless bot runner: a LiteClient session wired to the SDK gateway.
//
// This is BotOverlay minus the browser - same StateCollector, ActionExecutor
// and BotActionQueue, but the gateway socket is a plain Bun WebSocket instead
// of the in-page GatewayConnection (which needs window.location). Controlling
// SDKs (sdk/runner.ts scripts, sdk/cli.ts, MCP execute_code) pair with it
// exactly as they would with a browser tab.
//
//   bun src/lite/runner.ts <botname>          # reads bots/<botname>/bot.env
//
// Run from server/webclient so the '#/*' import map resolves.

import { StatePublisher } from '../../../gateway/state-patches.js';
import { fileURLToPath } from 'node:url';

import { canRetryNpcAppearance, npcAppearanceDecision, prepareNpcAppearanceAttack, type NpcAppearanceGuard } from './npc-appearance.js';
import type { AdjacentNpcAppearance, NpcAppearanceAttack } from '../../../../sdk/types';
import { OutdatedClientError } from './net/login-config.js';
import type { SessionEnd, SessionOptions } from './session.js';
import type { ActionResult } from '#/bot/ActionExecutor.js';
import { BotActionQueue, type QueuedBotAction } from '#/bot/ActionQueue.js';
import type { BotAction, BotWorldState } from '#/bot/types.js';
import { dispatchWoodcuttingSwing } from '#/bot/woodcutting-swing.js';
import type { LiteClient, ClientActionResult } from './LiteClient.js';
import type { FleetBankFrame, FleetStateFrame, FleetTransportFrame } from '../../../../sdk/fleet-telemetry';
import { parseInventoryCommand, prepareInventoryCommand,
    type InventoryReply, type InventoryRequest, type InventoryResult } from '../../../../sdk/inventory-command';
import {
    FAST_KBD_RUNTIME_MODE,
    findFastKbdAttackTarget,
    findFastKbdPrayerOffIndices,
    findFastKbdPrayerOnIndices,
    isFastKbdPolicyState,
} from './fast-kbd.js';

const TICK_MS = 20; // matches the browser draw loop that drives BotOverlay.tick()
const RECONNECT_MS = 3000;
const NPC_APPEARANCE_WINDOW_MS = 1000;
const NPC_APPEARANCE_MAX_TICKS = 32;
const NPC_APPEARANCE_STALE_MS = 1200;
const MAX_ADJACENT_NPC_APPEARANCES = 32;
const INVENTORY_TIMEOUT_MS = 4500;

export type LiteRunnerMessage = import('./NativeWorker.js').NativeProfile | { type: 'lite-stream'; mode: 'pending' | 'patch' | 'full'; patches?: number; resyncs?: number } | FleetBankFrame | FleetStateFrame | FleetTransportFrame | InventoryReply | { type: 'inventory-ready' };

function sendToParent(message: LiteRunnerMessage): void {
    if (!process.connected) return;
    try { process.send?.(message); }
    catch { /* The parent may have closed IPC while the game is still connected. */ }
}

type RunnerClient = Pick<LiteClient, 'getCredentials' | 'getMaxMessageLength' | 'executeBotAction' |
    'findNpcIndexByExactName' | 'setOnBankUpdateCallback'> & {
    setOnGameTickCallback(cb: ((tick?: number) => void) | null): void;
    collectBotState(tick: number): BotWorldState | null;
    setOnNpcUpdateCallback?: LiteClient['setOnNpcUpdateCallback'];
    setAfterPacketDrainCallback?: LiteClient['setAfterPacketDrainCallback'];
    collectNpcAppearanceFrame?: LiteClient['collectNpcAppearanceFrame'];
    collectNpcAppearanceGuard?: LiteClient['collectNpcAppearanceGuard'];
    collectAdjacentNpcAppearances?: LiteClient['collectAdjacentNpcAppearances'];
    readonly npcPacketReceivedAt?: number;
    readonly collisionDirty?: boolean;
    flush?: LiteClient['flush'];
    interactNpc(index: number, option: number): ClientActionResult | Promise<ClientActionResult>;
};

export interface RunnerSession {
    client: RunnerClient;
    asynchronousActions?: boolean;
    stopped: Promise<SessionEnd>;
    stop(): void;
}

export class LiteGatewayRunner {
    private client: RunnerClient;
    private actionQueue = new BotActionQueue();
    private waitTicks = 0;
    private serverTick = 0;
    private lastGameTickAt = -Infinity;
    private gameTickMs = 400;
    private lastState: BotWorldState | null = null;
    private pendingGameState?: NpcAppearanceGuard;
    private adjacentNpcAppearances: AdjacentNpcAppearance[] = [];
    private npcAppearance?: {
        action: NpcAppearanceAttack;
        entry: QueuedBotAction;
        armed: NonNullable<ReturnType<typeof prepareNpcAppearanceAttack>>;
        timing: { startsAt: number; expiresAt: number } | { throughTick: number };
        checks: number;
        sending: boolean;
        visibleAt?: number;
    };
    private lastScriptDispatchTick = -1;
    private inventoryCommand?: {
        request: InventoryRequest;
        deadline: number;
        sending?: boolean;
        dispatched?: { tick: number; name: string; observed: (state: BotWorldState) => boolean };
    };
    private lastFastKbdAttackTick = -1;
    private fastKbdPolicyEligible = false;
    private fastKbdWasVisible = false;
    private fastKbdRawWasVisible = false;
    private nativeFastState?: BotWorldState;
    private nativeFastRunning = false;
    private nativeFastPublished = -1;
    private fastKbdLastState: BotWorldState | null = null;
    private lastFastKbdPrayerOnTick = -1;
    private lastFastKbdPrayerOnIndices: number[] = [];
    private fastKbdPrayerOffPending = false;
    private lastFastKbdPrayerOffDispatchTick = -1;

    private ws: WebSocket | null = null;
    private wsConnected = false;
    private publisher?: StatePublisher;
    private connectionId = '';
    private sentPatches = 0;
    private resyncs = 0;
    private delivery: 'pending' | 'patch' | 'full' = 'pending';
    private preventReconnect = false;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private resolvingGateway = false;
    private tickTimer: ReturnType<typeof setInterval> | null = null;

    constructor(
        private session: RunnerSession,
        private gatewayUrl: string,
        private fastKbdAttackEnabled = false,
        private publish?: (message: LiteRunnerMessage) => void,
        private gatewayDirect = true,
        private gatewayPassword?: string,
        private stage?: LiteRunnerOptions['stage'],
    ) {
        this.client = session.client;
        if (this.publish) this.client.setOnBankUpdateCallback(items => {
            this.publish?.({ type: 'fleet-bank', at: Date.now(), items });
        });
        // State collection and action execution go through the client, which
        // activates this bot's interface table first - see LiteClient.activate.
        this.client.setOnGameTickCallback(tick => {
            this.publishPendingGameState();
            const now = performance.now();
            const nextTick = tick ?? this.serverTick + 1;
            const elapsed = now - this.lastGameTickAt;
            if (nextTick === this.serverTick + 1 && elapsed >= 15 && elapsed <= 1200) {
                this.gameTickMs = this.gameTickMs * 0.8 + elapsed * 0.2;
            }
            this.serverTick = nextTick;
            this.lastGameTickAt = now;
            // Reuse the previous authoritative one-item policy snapshot and
            // probe the newly decoded raw NPC table before full state
            // collection. This puts KBD op2 ahead of reachability, nearby
            // player/loc/item scans, and UI serialization.
            if (this.fastKbdAttackEnabled && !this.session.asynchronousActions) {
                const targetIndex = this.fastKbdPolicyEligible
                    ? this.client.findNpcIndexByExactName('King black dragon')
                    : undefined;
                if (targetIndex !== undefined
                    && this.lastFastKbdAttackTick !== this.serverTick) {
                    if (!this.fastKbdRawWasVisible && this.fastKbdLastState) {
                        this.dispatchFastKbdPrayerOn(this.fastKbdLastState);
                    }
                    this.dispatchFastKbdAttack(targetIndex);
                }
                this.fastKbdRawWasVisible = targetIndex !== undefined;
            }
            if (!this.session.asynchronousActions && !this.fastKbdPolicyEligible &&
                this.npcAppearance?.action.window && this.lastState &&
                this.client.setAfterPacketDrainCallback && this.client.collectNpcAppearanceGuard) {
                this.pendingGameState = this.client.collectNpcAppearanceGuard(this.serverTick);
                return;
            }
            this.sendState(true);
        });

        this.client.setAfterPacketDrainCallback?.(() => this.publishPendingGameState());
        this.client.setOnNpcUpdateCallback?.(firstNewNpc => this.onNpcUpdate(firstNewNpc));
        if (!this.session.asynchronousActions) this.ensureActionTimer();
    }

    private onNpcUpdate(firstNewNpc: number): void {
        const watch = this.npcAppearance;
        const stateDeferred = this.pendingGameState !== undefined;
        const collisionDirty = this.client.collisionDirty === true;
        this.tickNpcAppearance('npc-update', this.client.npcPacketReceivedAt);
        if (this.wsConnected) {
            for (const appearance of this.client.collectAdjacentNpcAppearances?.(firstNewNpc) ?? []) {
                this.adjacentNpcAppearances.push({
                    ...appearance, tick: this.serverTick,
                    armedAtAppearance: watch?.action.npcIndex === appearance.index && watch.action.npcId === appearance.id,
                    collisionDirty, stateDeferred,
                });
            }
            if (this.adjacentNpcAppearances.length > MAX_ADJACENT_NPC_APPEARANCES) {
                this.adjacentNpcAppearances = this.adjacentNpcAppearances.slice(-MAX_ADJACENT_NPC_APPEARANCES);
            }
        }
        this.publishPendingGameState();
    }

    private publishPendingGameState(): void {
        if (!this.pendingGameState) return;
        this.pendingGameState = undefined;
        this.sendState(true);
    }

    private ensureActionTimer(): void {
        if (!this.preventReconnect && !this.tickTimer) this.tickTimer = setInterval(() => this.tick(), TICK_MS);
    }

    connect(): void {
        if (this.preventReconnect || this.ws || this.resolvingGateway) return;
        // Re-checked on every (re)connect, so the direct port is picked up again
        // after a server restart and abandoned if it ever stops answering.
        this.resolvingGateway = true;
        void preferDirectGateway(this.gatewayUrl, this.gatewayDirect).then(url => {
            this.resolvingGateway = false;
            if (!this.ws && !this.preventReconnect) this.open(url);
        });
    }

    private open(url: string): void {
        let socket: WebSocket;
        try {
            console.log(`[lite-runner] Connecting to gateway ${new URL(url).origin}`);
            socket = new WebSocket(url);
        }
        catch { this.scheduleReconnect(); return; }
        this.ws = socket;

        socket.onopen = () => {
            if (this.preventReconnect || this.ws !== socket) return;
            this.publisher = undefined;
            this.wsConnected = true;
            const { username, password } = this.client.getCredentials();
            console.log(`[lite-runner] Gateway connected, registering as '${username}'`);
            this.send({
                type: 'connected',
                username,
                password: this.gatewayPassword ?? password,
                clientId: this.connectionId = `${username}-lite-${Date.now()}`,
                maxMessageLength: this.client.getMaxMessageLength()
            });
            // Drop queued work from the previous connection (BotOverlay.onConnected)
            const active = this.actionQueue.active;
            this.actionQueue.beginGeneration();
            if (active && this.waitTicks > 0) {
                this.actionQueue.complete(active);
            }
            this.waitTicks = 0;
        };

        socket.onmessage = event => {
            if (this.preventReconnect || this.ws !== socket) return;
            try {
                this.handleMessage(JSON.parse(String(event.data)));
            } catch {
                console.error('[lite-runner] Bad gateway message');
            }
        };

        socket.onclose = () => {
            if (this.ws !== socket) return;
            this.publisher = undefined;
            this.delivery = 'pending';
            this.publish?.({ type: 'lite-stream', mode: 'pending' });
            this.wsConnected = false;
            this.ws = null;
            if (this.npcAppearance) {
                this.actionQueue.complete(this.npcAppearance.entry);
                this.npcAppearance = undefined;
            }
            this.lastState = null;
            this.adjacentNpcAppearances = [];
            this.scheduleReconnect();
        };
        socket.onerror = () => { /* onclose follows */ };
    }

    private scheduleReconnect(): void {
        if (this.preventReconnect) return;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), RECONNECT_MS);
        console.warn(`[lite-runner] Gateway closed, reconnecting in ${RECONNECT_MS}ms`);
    }

    stop(): void {
        if (this.preventReconnect) return;
        this.preventReconnect = true;
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        if (this.tickTimer) clearInterval(this.tickTimer);
        this.ws?.close();
        if (this.inventoryCommand) {
            this.replyInventory(this.inventoryCommand.request.requestId, { status: 409, message: 'The game session ended.' });
            this.inventoryCommand = undefined;
        }
        this.session.stop();
    }

    get stopped() {
        return this.session.stopped;
    }

    private send(msg: unknown): void {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(msg));
        }
    }

    private publishState(state: BotWorldState): void {
        if (this.ws?.readyState !== WebSocket.OPEN) return;
        const mode = this.publisher ? 'patch' : 'full';
        const frame = this.publisher?.next(state) ?? { type: 'state', state };
        // Native fields are immutable between ticks, but the runner annotates
        // the top level in place. Detach it for the initial full snapshot.
        const id = this.publisher && this.stage?.(this.connectionId,
            frame.type === 'state' ? { ...frame, state: { ...state } } : frame);
        this.send(id === undefined ? frame : { type: 'local_frame', id });
        const patch = frame.type === 'state_patch';
        if (patch) this.sentPatches++;
        if (this.delivery !== mode || (patch && (this.sentPatches === 1 || this.sentPatches % 20 === 0))) {
            this.delivery = mode;
            this.publish?.({ type: 'lite-stream', mode, patches: this.sentPatches, resyncs: this.resyncs });
        }
    }

    private handleMessage(msg: any): void {
        if (this.session.asynchronousActions && ((msg.type === 'status' && msg.statePatches === true) ||
            msg.type === 'state_resync')) {
            if (msg.type === 'state_resync') {
                this.resyncs++;
                this.delivery = 'pending';
            }
            // The embedded gateway receives the actual array objects via stage.
            // Only serialize references on a negotiated remote connection.
            this.publisher = new StatePublisher(
                !this.stage && (msg.type === 'status' ? msg.rowPatches === true : this.publisher?.rowPatches === true),
                !this.stage && (msg.type === 'status' ? msg.partialRows === true : this.publisher?.partialRows === true),
                !this.stage && (msg.type === 'status' ? msg.compactV1 === true : this.publisher?.compactV1 === true));
            return;
        }
        if (msg.type === 'action') {
            this.onAction(msg.action, msg.actionId || null, msg.actionTimeoutMs);
        } else if (msg.type === 'screenshot_request') {
            // Headless: no canvas. Answer so the requester doesn't hang on a timeout.
            this.send({ type: 'screenshot_response', dataUrl: '', screenshotId: msg.screenshotId });
        } else if (msg.type === 'save_and_disconnect') {
            console.log('[lite-runner] Gateway requested save and disconnect');
            // Closing the game socket triggers the engine-side save, same as browser logout.
            this.stop();
        }
    }

    private onAction(action: BotAction, actionId: string | null, actionTimeoutMs?: number): void {
        const queueTtlMs = actionTimeoutMs === undefined ? undefined : Math.max(0, actionTimeoutMs - 1_000);
        const queued = this.actionQueue.enqueue({ action, actionId }, queueTtlMs);
        if (queued) this.ensureActionTimer();
        if (!queued) {
            const result: ActionResult = {
                success: false,
                message: 'Action queue is full',
                phase: 'validation',
                reason: 'busy'
            };
            if (actionId) this.sendActionResult(actionId, result);
        }
    }

    acceptInventoryCommand(message: unknown): void {
        const request = message as Partial<InventoryRequest> | null;
        if (request?.type !== 'inventory-command' || typeof request.requestId !== 'string') return;
        const command = parseInventoryCommand(request.command);
        if (!command || this.inventoryCommand) {
            this.replyInventory(request.requestId, { status: 409, message: 'The client could not queue this inventory action.' });
            return;
        }
        this.ensureActionTimer();
        this.inventoryCommand = {
            request: { type: request.type, requestId: request.requestId, command },
            deadline: performance.now() + INVENTORY_TIMEOUT_MS,
        };
    }

    private replyInventory(requestId: string, result: InventoryResult): void {
        const reply: InventoryReply = { type: 'inventory-result', requestId, result };
        this.publish?.(reply);
    }

    private tickInventory(): boolean {
        const pending = this.inventoryCommand;
        if (!pending) return false;
        const { request, deadline, dispatched } = pending;
        const finish = (result: InventoryResult) => {
            this.inventoryCommand = undefined;
            this.replyInventory(request.requestId, result);
            return true;
        };
        if (performance.now() >= deadline) {
            return finish(dispatched
                ? { status: 422, message: 'The game did not confirm the action. Check the refreshed inventory before retrying.' }
                : { status: 409, message: 'The game client is busy. Try again.' });
        }
        if (dispatched) {
            if (this.serverTick !== dispatched.tick) {
                dispatched.tick = this.serverTick;
                const state = this.client.collectBotState(this.serverTick);
                if (state && dispatched.observed(state)) {
                    const { action, count } = request.command;
                    const message = action === 'eat' ? `Ate ${dispatched.name}.`
                        : `Dropped ${count > 1 ? count.toLocaleString('en-US') + ' × ' : ''}${dispatched.name}.`;
                    return finish({ status: 200, message,
                        inventory: { capturedAt: Date.now(), items: state.inventory } });
                }
            }
            return true;
        }
        if (pending.sending) return true;
        if (this.actionQueue.active || this.waitTicks > 0) return false;
        if (performance.now() - this.lastGameTickAt > 3500) {
            return finish({ status: 409, message: 'The game client has no recent inventory state.' });
        }
        // Give the previous script packet a game tick before validating the slot.
        if (this.lastScriptDispatchTick === this.serverTick) return true;
        const prepared = prepareInventoryCommand(this.client.collectBotState(this.serverTick), request.command);
        if ('status' in prepared) return finish(prepared);
        const result = this.client.executeBotAction(prepared.action);
        const sentAt = this.serverTick;
        const sent = (ack: ActionResult) => {
            if (this.inventoryCommand !== pending) return;
            if (!ack.success) {
                finish({ status: 422, message: 'The game client could not send the inventory action.' });
            } else {
                pending.dispatched = { tick: sentAt, name: prepared.name, observed: prepared.observed };
                pending.sending = false;
            }
        };
        if (result instanceof Promise) {
            pending.sending = true;
            void result.then(sent, () => sent({ success: false, message: 'Inventory action failed' }));
        } else sent(result);
        return true;
    }

    private tick(): void {
        for (const expired of this.actionQueue.expirePending()) {
            const result: ActionResult = {
                success: false,
                message: `Action expired in queue: ${expired.action.type}`,
                phase: 'validation',
                reason: 'queue_expired'
            };
            if (expired.actionId) this.sendActionResult(expired.actionId, result);
        }

        const activeExpired = this.actionQueue.expireActive();
        if (activeExpired) {
            if (this.npcAppearance?.entry === activeExpired) this.npcAppearance = undefined;
            // `expireActive` releases the queue first, so bypass finishAction's
            // identity guard and report a bounded failure to the controller.
            if (this.actionQueue.isCurrentGeneration(activeExpired) && activeExpired.actionId) {
                this.sendActionResult(activeExpired.actionId, {
                    success: false,
                    message: `Action expired while active: ${activeExpired.action.type}`,
                    phase: 'completion',
                    reason: 'queue_expired'
                });
            }
            this.sendState();
        }

        if (this.tickInventory()) return;
        if (this.npcAppearance) {
            this.tickNpcAppearance();
            return;
        }

        if (this.waitTicks > 0) {
            this.waitTicks--;
            const active = this.actionQueue.active;
            if (this.waitTicks === 0 && active) {
                this.finishAction(active, { success: true, message: 'Wait complete', phase: 'completion' });
            }
            return;
        }

        if (this.actionQueue.active) return;

        const queued = this.actionQueue.startNext();
        if (!queued) {
            // The native worker owns the game loop. The IPC adapter only needs this
            // clock for active controller work, including wait and inventory deadlines.
            if (this.session.asynchronousActions && !this.inventoryCommand && this.tickTimer) {
                clearInterval(this.tickTimer);
                this.tickTimer = null;
            }
            return;
        }

        const action = queued.action;
        if (action.type === 'attackNpcOnAppearance') {
            this.armNpcAppearance(queued, action);
            return;
        }
        this.lastScriptDispatchTick = this.serverTick;
        const resultOrPromise = action.type === 'woodcuttingSwing'
            ? dispatchWoodcuttingSwing(action, this.client.collectBotState(this.serverTick), primitive => this.client.executeBotAction(primitive))
            : this.client.executeBotAction(action);

        const complete = (result: ActionResult) => {
            if (this.actionQueue.active !== queued) return;
            if (action.type === 'wait' && result.success && this.actionQueue.isCurrentGeneration(queued)) {
                this.waitTicks = action.ticks || 1;
                return;
            }
            this.finishAction(queued, result);
        };
        if (resultOrPromise instanceof Promise) {
            void resultOrPromise.then(complete, () => complete({
                success: false, message: 'Action execution failed', phase: 'completion', reason: 'execution_error'
            }));
        } else complete(resultOrPromise);
    }

    private armNpcAppearance(entry: QueuedBotAction, action: NpcAppearanceAttack): void {
        const now = performance.now();
        const ticksAway = action.expectedTick - this.serverTick;
        const window = action.window;
        const withinWindow = window ?
            Number.isSafeInteger(window.startTick) && Number.isSafeInteger(window.throughTick) &&
            window.startTick <= this.serverTick && this.serverTick <= window.throughTick &&
            window.startTick <= action.expectedTick && action.expectedTick <= window.throughTick &&
            window.throughTick - window.startTick <= NPC_APPEARANCE_MAX_TICKS : ticksAway >= 0 && ticksAway <= 3;
        const armed = prepareNpcAppearanceAttack(action, this.lastState);
        if (!armed || !Number.isSafeInteger(action.npcIndex) || action.npcIndex < 0 ||
            !Number.isSafeInteger(action.npcId) || action.npcId < 0 || !Number.isSafeInteger(ticksAway) ||
            !withinWindow || now - this.lastGameTickAt > NPC_APPEARANCE_STALE_MS) {
            this.finishAction(entry, { success: false, message: 'NPC attack window is no longer eligible.', reason: 'not_eligible' });
            return;
        }
        const predictedAt = this.lastGameTickAt + ticksAway * this.gameTickMs;
        const startsAt = Math.max(now, predictedAt - NPC_APPEARANCE_WINDOW_MS);
        const timing = window ? { throughTick: window.throughTick } :
            { startsAt, expiresAt: startsAt + NPC_APPEARANCE_WINDOW_MS + TICK_MS };
        this.npcAppearance = { action, entry, armed, timing, checks: 0, sending: false };
        this.tickNpcAppearance();
    }

    private tickNpcAppearance(trigger: 'npc-update' | 'game-frame' | 'client-timer' = 'client-timer', receivedAt?: number): void {
        const now = performance.now();
        const watch = this.npcAppearance;
        if (!watch || watch.sending || !this.wsConnected || this.preventReconnect) return;
        const finish = (result: ActionResult, tick = this.serverTick, visibilityToDispatchMs?: number, socketToDispatchMs?: number) => {
            if (this.npcAppearance !== watch) return;
            this.npcAppearance = undefined;
            this.finishAction(watch.entry, { ...result, data: { checks: watch.checks, tick, trigger, visibilityToDispatchMs, socketToDispatchMs } },
                trigger !== 'game-frame' && !this.pendingGameState);
        };
        const timing = watch.timing;
        if ('throughTick' in timing && now - this.lastGameTickAt > NPC_APPEARANCE_STALE_MS) {
            finish({ success: false, message: 'Game updates stopped during the attack window.', reason: 'scene_unavailable' });
            return;
        }
        if ('throughTick' in timing ? this.serverTick > timing.throughTick : now >= timing.expiresAt) {
            finish({ success: false, message: 'NPC did not become eligible during the attack window.', reason: 'window_elapsed' });
            return;
        }
        let frame;
        try {
            frame = this.client.collectNpcAppearanceFrame ?
                this.client.collectNpcAppearanceFrame(watch.action.npcId, this.lastState, this.pendingGameState) : this.lastState;
        } catch {
            finish({ success: false, message: 'Could not inspect the NPC scene.', reason: 'scene_unavailable' });
            return;
        }
        if (frame?.nearbyNpcs.some(npc => npc.index === watch.action.npcIndex && npc.id === watch.action.npcId)) {
            watch.visibleAt ??= now;
        } else {
            watch.visibleAt = undefined;
        }
        const decision = npcAppearanceDecision(watch.action, watch.armed, frame);
        if (decision.type === 'cancel') {
            finish({ success: false, message: 'NPC attack window was interrupted by a scene change or another target.', reason: 'interrupted' });
            return;
        }
        if ('startsAt' in timing && now < timing.startsAt) return;
        watch.checks++;
        if (decision.type === 'wait') return;

        watch.sending = true;
        const dispatchTick = this.serverTick;
        this.lastScriptDispatchTick = dispatchTick;
        let result: ReturnType<RunnerClient['interactNpc']>;
        try {
            result = this.client.interactNpc(watch.action.npcIndex, decision.option);
            if (!(result instanceof Promise) && result.success) this.client.flush?.();
        } catch {
            finish({ success: false, message: 'The client could not dispatch the attack.', reason: 'dispatch_failed' });
            return;
        }
        const dispatchedAt = performance.now();
        const visibilityToDispatchMs = dispatchedAt - (watch.visibleAt ?? now);
        const acknowledge = (ack: ClientActionResult) => {
            watch.sending = false;
            if (canRetryNpcAppearance(ack)) return;
            finish(ack.success ? { success: true, message: 'Attack dispatched on NPC appearance.', phase: 'dispatch' }
                : { success: false, message: 'The client rejected the attack.', reason: ack.reason }, dispatchTick,
                ack.success ? visibilityToDispatchMs : undefined,
                ack.success && receivedAt !== undefined ? dispatchedAt - receivedAt : undefined);
        };
        if (result instanceof Promise) {
            void result.then(acknowledge, () => finish({ success: false, message: 'The client could not dispatch the attack.', reason: 'dispatch_failed' }));
        } else acknowledge(result);
    }

    private finishAction(entry: QueuedBotAction, result: ActionResult, publishState = true): void {
        if (this.actionQueue.active !== entry) return;

        const publishResult = this.actionQueue.isCurrentGeneration(entry);
        this.actionQueue.complete(entry);
        if (!publishResult) return;

        if (entry.actionId) {
            this.sendActionResult(entry.actionId, result);
        }
        if (publishState) this.sendState();
    }

    private sendActionResult(actionId: string, result: ActionResult): void {
        this.send({ type: 'actionResult', actionId, result });
    }

    private dispatchFastKbdAttack(targetIndex: number): void {
        const result = this.client.interactNpc(targetIndex, 2);
        if (!(result instanceof Promise) && result.success) this.lastFastKbdAttackTick = this.serverTick;
    }

    private dispatchFastKbdPrayerOn(state: BotWorldState): void {
        const emitted: number[] = [];
        for (const prayerIndex of findFastKbdPrayerOnIndices(state)) {
            const result = this.client.executeBotAction({
                type: 'togglePrayer',
                prayerIndex,
                reason: 'runner-fast KBD publication',
            });
            if (!(result instanceof Promise) && result.success) emitted.push(prayerIndex);
        }
        if (emitted.length > 0) {
            this.lastFastKbdPrayerOnTick = this.serverTick;
            this.lastFastKbdPrayerOnIndices = emitted;
        }
    }

    // Native actions cross an IPC boundary. Publish the KBD markers only after
    // acknowledgment, so a script receiving this state does not repeat an attack.
    private async publishNativeFastState(state: BotWorldState): Promise<void> {
        this.nativeFastState = state;
        if (this.nativeFastRunning) return;
        this.nativeFastRunning = true;
        try {
            while (this.nativeFastState && this.wsConnected && !this.preventReconnect) {
                const frame = this.nativeFastState;
                this.nativeFastState = undefined;
                const tick = frame.tick;
                if (this.nativeFastPublished !== tick) {
                    const target = findFastKbdAttackTarget(frame);
                    const visible = target !== undefined;
                    const eligible = isFastKbdPolicyState(frame);
                    if (this.fastKbdWasVisible && !visible && eligible) this.fastKbdPrayerOffPending = true;
                    if (visible || !eligible) this.fastKbdPrayerOffPending = false;
                    const toggles = visible ? findFastKbdPrayerOnIndices(frame)
                        : findFastKbdPrayerOffIndices(frame, this.fastKbdPrayerOffPending);
                    const prayerResults = toggles.map(prayerIndex => this.client.executeBotAction({
                        type: 'togglePrayer', prayerIndex, reason: visible ? 'runner-fast KBD publication' : 'runner-fast KBD removal',
                    }));
                    const attack = target === undefined ? undefined : this.client.interactNpc(target, 2);
                    const emitted = (await Promise.all(prayerResults)).flatMap((r, i) => r.success ? [toggles[i]] : []);
                    if (emitted.length) {
                        if (visible) frame.fastKbdPrayerOn = { tick, prayerIndices: emitted };
                        else frame.fastKbdPrayerOff = { tick, prayerIndices: emitted };
                    }
                    if ((await attack)?.success) frame.fastKbdAttackTick = tick;
                    if (this.fastKbdPrayerOffPending && !frame.prayers.activePrayers.some(Boolean)) this.fastKbdPrayerOffPending = false;
                    this.fastKbdWasVisible = visible;
                    this.nativeFastPublished = tick;
                }
                if (tick === this.serverTick && !this.preventReconnect) this.publishState(frame);
            }
        } finally {
            this.nativeFastRunning = false;
        }
    }

    private sendState(gameTick = false): void {
        const publishLocally = gameTick && this.publish !== undefined;
        if (!this.wsConnected && !publishLocally) return;
        const state = this.client.collectBotState(this.serverTick);
        this.lastState = state;
        if (!state) return;
        if (gameTick && this.session.asynchronousActions) this.tickNpcAppearance('game-frame');
        if (publishLocally) {
            const { tick, inGame, player, skills, inventory, equipment, questPoints, questJournal } = state;
            this.publish?.({
                type: 'fleet-state', at: Date.now(),
                state: {
                    tick, inGame, skills, inventory, equipment, questPoints, questJournal,
                    player: player && {
                        worldX: player.worldX, worldZ: player.worldZ, level: player.level,
                        hp: player.hp, maxHp: player.maxHp, combatLevel: player.combatLevel,
                        ...(player.spellbook && { spellbook: player.spellbook }),
                        combat: { inCombat: player.combat.inCombat },
                    },
                },
            });
        }
        if (!this.wsConnected) return;
        if (this.fastKbdAttackEnabled && this.session.asynchronousActions) {
            void this.publishNativeFastState(state).catch(() => {
                if (state.tick === this.serverTick) this.publishState(state);
            });
            return;
        }
        if (this.fastKbdAttackEnabled) {
            const targetIndex = findFastKbdAttackTarget(state);
            if (targetIndex !== undefined && this.lastFastKbdAttackTick !== this.serverTick) {
                // This is intentionally in-process and before state publication:
                // the ordinary SDK path must traverse the gateway twice before
                // the same packet reaches this client.
                this.dispatchFastKbdPrayerOn(state);
                this.dispatchFastKbdAttack(targetIndex);
            }
            if (this.lastFastKbdAttackTick === this.serverTick) {
                state.fastKbdAttackTick = this.serverTick;
            }
            if (this.lastFastKbdPrayerOnTick === this.serverTick) {
                state.fastKbdPrayerOn = {
                    tick: this.serverTick,
                    prayerIndices: this.lastFastKbdPrayerOnIndices,
                };
            }

            const fastKbdVisible = targetIndex !== undefined;
            const policyEligible = isFastKbdPolicyState(state);
            if (this.fastKbdWasVisible && !fastKbdVisible && policyEligible) {
                this.fastKbdPrayerOffPending = true;
            }
            if (fastKbdVisible || !policyEligible) {
                this.fastKbdPrayerOffPending = false;
            }
            const prayerOffIndices = this.lastFastKbdPrayerOffDispatchTick === this.serverTick
                ? []
                : findFastKbdPrayerOffIndices(state, this.fastKbdPrayerOffPending);
            const emittedPrayerOffIndices: number[] = [];
            for (const prayerIndex of prayerOffIndices) {
                const result = this.client.executeBotAction({
                    type: 'togglePrayer',
                    prayerIndex,
                    reason: 'runner-fast KBD removal',
                });
                if (!(result instanceof Promise) && result.success) {
                    emittedPrayerOffIndices.push(prayerIndex);
                }
            }
            if (emittedPrayerOffIndices.length > 0) {
                this.lastFastKbdPrayerOffDispatchTick = this.serverTick;
                state.fastKbdPrayerOff = {
                    tick: this.serverTick,
                    prayerIndices: emittedPrayerOffIndices,
                };
            }
            if (this.fastKbdPrayerOffPending
                && !state.prayers.activePrayers.some(active => active)) {
                this.fastKbdPrayerOffPending = false;
            }
            this.fastKbdPolicyEligible = policyEligible;
            this.fastKbdWasVisible = fastKbdVisible;
            this.fastKbdRawWasVisible = fastKbdVisible;
            this.fastKbdLastState = state;
        }
        if (this.adjacentNpcAppearances.length > 0) {
            state.adjacentNpcAppearances = this.adjacentNpcAppearances;
            this.adjacentNpcAppearances = [];
        }
        this.publishState(state);
    }
}

// ------------------------------------------------------------------ CLI entry

function deriveGatewayUrl(server: string): string {
    if (!server) return 'ws://localhost:7780';
    if (server.startsWith('ws://') || server.startsWith('wss://')) return server;
    if (server.startsWith('localhost') || server.startsWith('127.')) {
        return `ws://${server.includes(':') ? server : server + ':7780'}`;
    }
    return `wss://${server}/gateway`;
}

// Same table as sdk/index.ts preferDirectGateway: publish straight to the
// gateway's own TLS port when it answers (compressed frames, no relay through
// the game server's tick thread), else keep the relayed /gateway URL.
const DIRECT_GATEWAYS: Record<string, string> = {
    'wss://rs-sdk.maxbittker.com/gateway': 'wss://rs-sdk.maxbittker.com:7443',
};
async function preferDirectGateway(url: string, enabled: boolean): Promise<string> {
    const direct = DIRECT_GATEWAYS[url];
    if (!direct || !enabled) return url;
    try {
        const res = await fetch(direct.replace(/^ws/, 'http') + '/', { signal: AbortSignal.timeout(3000) });
        return res.ok ? direct : url;
    } catch {
        return url;
    }
}

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
// Older bot.env files use the demo server's former host.
const LEGACY_SERVER_HOSTS: Record<string, string> = { 'rs-sdk-demo.fly.dev': 'rs-sdk.maxbittker.com' };

type LiteRunnerOptions = SessionOptions & { stage?(clientId: string, frame: object): number | undefined; gatewayUrl: string; gatewayDirect: boolean; gatewayPassword?: string };

export async function readLiteRunnerOptions(envPath: string, cacheDir?: string,
    gatewayDirect = process.env.GATEWAY_DIRECT !== 'false'): Promise<LiteRunnerOptions> {
    const env = Object.fromEntries((await Bun.file(envPath).text()).split('\n')
        .filter(line => line.includes('=') && !line.startsWith('#'))
        .map(line => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]));
    const host = LEGACY_SERVER_HOSTS[env.SERVER ?? ''] ?? (env.SERVER || 'localhost');
    const profanityRaw = (env.PROFANITY_FILTER ?? process.env.PROFANITY_FILTER ?? '').toLowerCase();
    if (!env.BOT_USERNAME || !env.PASSWORD) throw new Error('Lite bot configuration needs BOT_USERNAME and PASSWORD');
    return {
        host, cacheDir, username: env.BOT_USERNAME, password: env.PASSWORD,
        profanityFilter: !['false', '0', 'off', 'no'].includes(profanityRaw), quiet: true,
        socketWakeup: env.LITE_SOCKET_WAKEUP?.toLowerCase() === 'true',
        gatewayUrl: env.GATEWAY_URL || process.env.GATEWAY_URL || deriveGatewayUrl(host), gatewayDirect,
    };
}

export async function startLiteRunner(options: LiteRunnerOptions, publish?: (message: LiteRunnerMessage) => void) {
    const runtimeMode = await Bun.file(`${repoRoot}bots/logs/fleet-runtime.mode`).text()
        .then(value => value.trim()).catch(() => '');
    const backend = process.env.RS_LITE_BACKEND || 'bun';
    let session: RunnerSession;
    if (backend === 'rust') {
        const { startNativeSession } = await import('./native-session.js');
        session = await startNativeSession({ ...options, onTransport: publish, onProfile: publish });
    } else if (backend === 'bun') {
        const { startSession } = await import('./session.js');
        session = await startSession(options);
    } else {
        throw new Error('Invalid RS_LITE_BACKEND; expected bun or rust');
    }
    console.log(`[lite-runner] '${options.username}' logged into ${options.host}`);
    if (backend === 'bun' && options.socketWakeup) console.log(`[lite-runner] Socket wakeup enabled for '${options.username}'`);
    const fastKbdAttackEnabled = runtimeMode === FAST_KBD_RUNTIME_MODE;
    if (fastKbdAttackEnabled) console.log('[lite-runner] in-process KBD op2 enabled');
    const runner = new LiteGatewayRunner(session, options.gatewayUrl, fastKbdAttackEnabled, publish, options.gatewayDirect, options.gatewayPassword, options.stage);
    runner.connect();
    return runner;
}

if (import.meta.main) {
    const botName = process.argv[2];
    if (!botName) {
        console.error('Usage: bun src/lite/runner.ts <botname>');
        process.exit(1);
    }
    const envPath = process.env.RS_LITE_BOT_ENV || `${repoRoot}bots/${botName}/bot.env`;
    const options = await readLiteRunnerOptions(envPath, process.env.RS_LITE_CACHE_DIR);
    const runner = await startLiteRunner(options, process.connected ? sendToParent : undefined).catch((error: unknown) => {
        // A revision mismatch won't resolve on retry. Tell the supervisor.
        if (error instanceof OutdatedClientError) {
            console.error(`[lite-runner] ${error.message}`);
            process.exit(3);
        }
        throw error;
    });
    if (process.connected) {
        process.on('message', message => runner.acceptInventoryCommand(message));
        sendToParent({ type: 'inventory-ready' });
    }
    process.once('SIGINT', () => runner.stop());
    process.once('SIGTERM', () => runner.stop());
    const end = await runner.stopped;
    console.log(`[lite-runner] Game session ended (${end.reason})`, end.error ?? '');
    runner.stop();
    process.exit(end.reason === 'stopped' ? 0 : 1);
}
