import { spells } from '../server/engine/tools/lockstep/combat-items';
import { EDGE_Z } from '../server/engine/tools/lockstep/arena-map';
import type { Game, DuelFactory, Snapshot } from '../server/engine/tools/lockstep/duel-port';
import {
    Assistant,
    type Mode,
    type Model,
    type Reading,
    type Input
} from '../server/engine/tools/lockstep/assistant';
import { autocastProblem } from '../server/engine/tools/lockstep/combat-read';
import { iceEffect } from '../server/engine/tools/lockstep/ice-effects';
import { browserModel, versions, type BrowserModel } from './duel-capture';
import models from './bench/pvp/breakout/policies.json';

type AssistantMode = Mode | 'full';
function dispatch(game: Game, a: Input) {
    if ('pray' in a) return game.clickComponent(5609 + a.pray);
    if ('walk' in a) return game.walkTo(...a.walk, true).moved;
    // Resolve a specific slot again at the point of dispatch. Never click its replacement.
    const [slot, id, option] = 'eat' in a ? [a.eat, a.id, 1] : [a.slot, a.equip, 2];
    const current = game.pvpFrame();
    return (
        !!current &&
        !current.blocked &&
        current.pack.some(([s, item]) => s === slot && item === id) &&
        game.useInventoryItem(slot, option)
    );
}

export function helper(
    game: Game,
    render: (state: string, active: boolean, record?: string, decision?: string, inDuel?: boolean) => void,
    clock = () => performance.now(),
    createDuel?: DuelFactory
) {
    let policy: Assistant | undefined;
    let full: ReturnType<DuelFactory> | undefined;
    let encounter: ((v: Snapshot, manual?: boolean) => ReturnType<DuelFactory>) | undefined;
    let duel: Reading['duel'];
    let cycles: number[] = [];
    let previous = '';
    let last = 0;
    let tick = 0;
    let lostKey = '';
    let lostUntil = 0;
    let lastState = '';
    function stop(reason = 'Off', frame?: Snapshot, gapMs?: number) {
        if (full) game.duelCapture?.event?.('disarmed', reason === 'Off' ? 'Stop button' : reason.replace(/^Off · /, ''),
            frame, full.watchSlot, gapMs);
        lastState = '';
        full?.stop();
        full = undefined;
        encounter = undefined;
        policy?.stop();
        policy = undefined;
        duel = undefined;
        previous = '';
        render(reason, false);
    }
    function check() {
        if (!policy && !full) return;
        const gap = clock() - last;
        if (!game.ingame) stop('Off · disconnected');
        else if (gap > 2000) stop('Off · no player updates', undefined, Math.round(gap));
    }
    function arm(mode: AssistantMode, model: Model, policyMode: 'escape' | 'deathmatch' | 'pursuit' = 'escape', safety = 50) {
        if (policy || full) stop('Off · reconfigured');
        const start = game.pvpFrame();
        if (!game.ingame || !start || start.hp <= 0) return stop('Wait for your player to load');
        if (mode === 'full') {
            if (!createDuel || !game.pvpLine || !game.interactPlayer || !game.spellOnPlayer || !game.setSpecialAttack)
                return stop('Off · reopen Browser to load Full Combat');
            last = clock();
            if (!Number.isFinite(safety) || safety < 0 || safety > 100) throw Error('Invalid safety');
            encounter = (v, manual) => createDuel(game, model, v, policyMode, safety, manual);
            full = encounter(start);
            game.duelCapture?.event?.('armed', policyMode, start);
            render('Full Combat · watching for Wilderness or a duel', true);
            return;
        }
        if (mode === 'retaliate' && !start.native) return stop('Enable Auto Retaliate in game or choose Defend');
        const problem = mode === 'retaliate' && autocastProblem(start);
        if (problem) return stop('Off · ' + problem);
        previous = '';
        duel = start.duel;
        cycles = start.cycles.slice();
        lostKey = '';
        lostUntil = 0;
        last = clock();
        policy = new Assistant(mode, model);
        policy.arm();
        render('Armed · watching for PvP', true);
    }
    game.pvpAssistant = {
        stop: reason => stop(reason ?? 'Off · client stopped'),
        selectTarget(slot, component) {
            check();
            if (!full || !encounter || (component !== undefined && !spells.some(s => s.component === component))) return false;
            const v = game.pvpFrame(slot);
            const c = v?.combat;
            if (!v || !c || !v.wilderness || v.duel || v.wilderness.slot !== slot || slot === c.selfSlot ||
                !v.native || v.autoSpell || v.blocked || v.npc || v.hp <= 0 || c.foeHp === 0 ||
                c.z < EDGE_Z || c.foeZ < EDGE_Z || c.level !== 0 ||
                Math.max(Math.abs(c.x - c.foeX), Math.abs(c.z - c.foeZ)) > 15) return false;
            if (!full.pinTarget?.(v)) {
                full.stop();
                full = encounter(v, true);
            }
            lastState = '';
            game.duelCapture?.selectTarget?.(v, component);
            render('Full Combat · selected ' + v.wilderness.opponent.slice(String(slot).length + 1), true);
            return true;
        },
        draft(text) {
            if (full ? text.trim().toLowerCase() !== 'stop' : !policy?.draft(text)) return false;
            stop('Off · stopped locally');
            return true;
        },
        tick() {
            check();
            if (full) {
                last = clock();
                const session = full;
                const frame = game.pvpFrame(session.watchSlot);
                if (!frame) return stop('Off · player unavailable');
                const result = session.step(frame);
                if (full !== session) return;
                if (result.off !== undefined) {
                    if (!result.rearm || !encounter) return stop('Off · ' + result.off, frame);
                    game.duelCapture?.event?.('rearmed', result.off, frame, session.watchSlot);
                    lastState = '';
                    session.stop();
                    game.duelCapture?.releaseTarget?.();
                    // Keep our damage baseline but never compare a new opponent's hitmarks with the old one's.
                    full = encounter({ ...frame, combat: undefined, wilderness: undefined });
                    render('Armed · ' + result.off + ' · watching for PvP', true);
                    return;
                }
                if (!frame.duel && (frame.surface || frame.underground)) {
                    const slot = session.watchSlot;
                    const crowded = frame.threats.some(p => !p.key.startsWith(slot + '/'));
                    const state = session.confirmed ? (crowded ? 'retained' : 'locked') : 'waiting';
                    const reason = session.confirmed ? (crowded ? 'Kept engaged opponent' : 'Contact confirmed') :
                        session.rescue ? 'Disengaging' : result.status;
                    const key = [state, slot, reason, frame.threats.length].join('/');
                    if (lastState !== key) {
                        game.duelCapture?.event?.(state, reason, frame, slot);
                        lastState = key;
                    }
                }
                render(result.status, true, result.record, result.decision, !!frame.duel);
                return;
            }
            const current = policy;
            if (!current) return;
            last = clock();
            const v = game.pvpFrame();
            if (!v || v.hp <= 0) return stop();
            // A duel is one encounter. Keep the first visible identity through
            // gaps in visibility and require a new Arm for the next match.
            if (duel && (!v.duel || v.duel.slot !== duel.slot || (duel.started && !v.duel.started))) {
                return stop('Off · duel ended');
            }
            if (duel?.opponent && v.duel?.opponent && duel.opponent !== v.duel.opponent) {
                return stop('Off · duel opponent changed');
            }
            if (v.duel && (!duel?.opponent || v.duel.opponent)) duel = v.duel;
            if (current.mode === 'retaliate') {
                if (!v.native) return stop('Off · check Auto Retaliate');
                const problem = autocastProblem(v);
                if (problem) return stop('Off · ' + problem);
            }
            const hit = v.cycles.some((cycle, i) => cycle > (cycles[i] ?? 0) && v.types[i]! <= 1);
            cycles = v.cycles.slice();
            const lost = !!previous && !v.visible.has(previous);
            // A visibility change is not evidence that the combat timer expired.
            if (hit || v.threats.length || v.duel || v.blocked || v.npc || v.visible.has(lostKey)) lostUntil = 0;
            else if (lost && current.mode === 'retaliate' && current.responding && current.phase === 'disengaging') {
                lostKey = previous;
                lostUntil = tick + 20;
            }
            previous = v.threats[0]?.key ?? (lost ? '' : previous);
            const sent: string[] = [];
            let protectionBlocked = false;
            current.step(
                {
                    ...v,
                    hit,
                    iceCaught: iceEffect(v.effect ?? -1),
                    bound: v.effect === 179,
                    tick: ++tick,
                    blocked: v.blocked || lost
                },
                input => {
                    if (current !== policy) return;
                    const ok = dispatch(game, input);
                    game.duelCapture?.order(input, ok ? 'sent' : 'blocked');
                    if (!ok && 'pray' in input && input.pray >= 12) protectionBlocked = true;
                    sent.push(label(input) + (ok ? '' : ' (blocked)'));
                }
            );
            if (current !== policy) return;
            if (current.phase === 'disabled') return stop();
            if (current.mode === 'observe') for (const a of current.proposed) game.duelCapture?.order(a, 'proposed');
            const labels = current.mode === 'observe' ? current.proposed.map(label) : sent;
            const status = v.duel
                ? v.duel.started ? 'Duel · ' + current.reason : 'Armed · waiting for FIGHT!'
                : tick <= lostUntil ? 'Pursuer out of view · check logout manually'
                : v.blocked ? 'Armed · waiting for Wilderness or a duel' : current.reason;
            render(
                status,
                true,
                labels.length
                    ? tick + ' · ' + (current.mode === 'observe' ? 'Proposed ' : 'Requested ') + labels.join(', ')
                    : undefined,
                protectionBlocked ? current.decision.replace(/Selected$/, 'Request blocked') : current.decision
            );
        }
    };
    return { arm, stop, check };
}

function label(a: Input) {
    if ('pray' in a) return ['strength', 'attack', 'protect magic', 'protect missiles', 'protect melee'][a.pray - 10]!;
    if ('eat' in a) return 'eat #' + a.id;
    if ('equip' in a) return 'equip #' + a.equip;
    return 'retreat to ' + a.walk.join(', ');
}

export function installAssistant(game: Game, combat: Record<BrowserModel, DuelFactory>) {
    const get = <T extends HTMLElement>(id: string) => document.getElementById('pvp-' + id) as T;
    const mode = get<HTMLSelectElement>('mode');
    const model = get<HTMLSelectElement>('model');
    const settings = get<HTMLSelectElement>('settings');
    const status = get('status');
    const history = get('history');
    const button = get<HTMLButtonElement>('arm');
    const saveTrace = get<HTMLButtonElement>('save-trace');
    const trace: string[] = [];
    let selected: BrowserModel = 'stride';
    saveTrace.onclick = () => {
        const link = document.createElement('a');
        link.download = versions[selected] + '-decisions.txt';
        link.href = URL.createObjectURL(new Blob([trace.join('\n') + '\n'], { type: 'text/plain' }));
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    const readout = get('decision');
    const fullHint = get('full-hint');
    const preference = get('preference');
    const safety = get<HTMLSelectElement>('safety');
    const pursuit = get<HTMLOptionElement>('pursuit');
    const syncMode = () => {
        const full = mode.value === 'full';
        if (model) {
            model.hidden = !full;
            model.disabled = mode.disabled || !full;
        }
        const canPursue = full && model?.value === 'v165';
        if (pursuit) pursuit.disabled = pursuit.hidden = !canPursue;
        if (!canPursue && settings.value === 'pursuit') settings.value = 'escape';
        settings.disabled = mode.disabled;
        if (fullHint) fullHint.hidden = !full;
        const showSafety = full && settings.value === 'escape';
        if (preference) preference.hidden = !showSafety;
        if (safety) safety.disabled = mode.disabled || !showSafety;
    };
    mode.onchange = settings.onchange = syncMode;
    if (model) model.onchange = syncMode;
    syncMode();
    const controller = helper(game, (text, active, record, decision, inDuel) => {
        if (!active) game.duelCapture?.settings('manual', '', 50);
        else game.duelCapture?.decision(record, decision);
        if (readout && readout.textContent !== (decision || '')) readout.textContent = decision || '';
        status.textContent = text;
        mode.disabled = active;
        syncMode();
        button.textContent = active ? 'Stop' : 'Arm';
        button.setAttribute('aria-pressed', String(active));
        if (record) {
            // Avoid labeling a v15 Wilderness trace with a newer Duel version.
            const frontierField = selected === 'v165' && (settings.value === 'deathmatch' || settings.value === 'pursuit');
            if (mode.value === 'full' && (inDuel || frontierField || selected !== 'v164' && selected !== 'v165')) {
                trace.push(record);
                saveTrace.hidden = false;
            }
            const item = document.createElement('li');
            item.textContent = record;
            history.prepend(item);
            if (history.childElementCount > 30) history.lastElementChild?.remove();
        }
    }, undefined, (...args) => combat[selected](...args));
    button.onclick = () => {
        if (mode.disabled) controller.stop();
        else {
            // Pin one identity for execution, downloaded traces and persisted frames.
            selected = browserModel(model?.value);
            trace.length = 0;
            saveTrace.hidden = true;
            history.replaceChildren();
            const hunter = mode.value === 'full' && selected === 'v165' && settings.value === 'pursuit';
            const config = hunter || settings.value === 'deathmatch' ? 'deathmatch' : 'escape';
            const value = safety && !safety.disabled ? Number(safety.value) : 50;
            game.duelCapture?.settings(mode.value, mode.value === 'full' ? selected : '', value, hunter ? 'pursuit' : config);
            controller.arm(mode.value as AssistantMode, models[config] as Model, hunter ? 'pursuit' : config, value);
        }
        document.querySelector('canvas')?.focus();
    };
    window.addEventListener('pagehide', () => controller.stop('Off · Browser closed or navigated'));
    window.setInterval(controller.check, 500);
    button.disabled = false;
    return controller;
}
