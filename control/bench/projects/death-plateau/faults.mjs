// Private script-project engine only. Keep native engine ticks separate from SDK audit ticks.
await import('../../dt_terminal.mjs');
const { RS_BENCH_TERMINAL_ACTOR: actor, RS_BENCH_PLATEAU_FAULT: fault } = process.env;
if (!['denulth-delay', 'stone-miss', 'stone-rejected'].includes(fault)) throw Error('Unknown Death Plateau fault');

const src = process.cwd() + '/src';
const { default: world } = await import(src + '/engine/World');
const { default: protocol } = await import(src + '/network/game/client/ClientGameProt');
const { default: handlers } = await import(src + '/network/game/client/ClientGameProtRepository');
const { default: ScriptState } = await import(src + '/engine/script/ScriptState');

function eligible(p, stage) {
    return world.getTotalPlayers() === 1 && world.getPlayerByUsername(actor) === p &&
        p.level === 0 && p.getVar(314) === stage && p.getVar(315) === 8 &&
        !(p.getVar(316) & (3 << 26)) && p.invTotal(93, 3104) === 1 && p.invTotal(93, 3102) === 1;
}

function snapshot(p, phase, detail) {
    return {
        fault, phase, tick: world.currentTick, stage: p.getVar(314), path: p.getVar(315), bits: p.getVar(316),
        tile: [p.x, p.z, p.level], map: p.invTotal(93, 3104), combination: p.invTotal(93, 3102),
        stone: p.invTotal(93, 3110), modal: p.modalChat, ...detail,
    };
}

function record(event, accepted) {
    console.log('PLATEAU_FAULT ' + JSON.stringify({ ...event, accepted }));
}

function delayReport() {
    const handler = handlers.getHandler(protocol.RESUME_PAUSEBUTTON);
    const resume = handler.handle;
    handler.handle = function (message, p) {
        const state = p.activeScript;
        // The first Denulth NPC page after the player's greeting. Never hold a choice.
        const ready = () => eligible(p, 70) && p.activeScript === state &&
            state?.execution === ScriptState.PAUSEBUTTON && state._activeNpc?.type === 1060 &&
            [4882, 4887].includes(p.modalChat) && p.resumeButtons.length === 0;
        if (!ready()) return resume.call(this, message, p);
        const { script, pc, opcount } = state;
        const modal = p.modalChat;
        const releaseAt = world.currentTick + 3;
        const detail = { npc: state._activeNpc.type, choices: p.resumeButtons.length };
        record(snapshot(p, 'held', detail));
        const input = world.processClientsIn;
        // Observe additional attempts, never conceal a duplicate click.
        handler.handle = function (next, player) {
            if (player === p) record(snapshot(p, 'duplicate', detail));
            return resume.call(this, next, player);
        };
        world.processClientsIn = function () {
            input.call(this);
            if (world.currentTick < releaseAt) return;
            world.processClientsIn = input;
            handler.handle = resume;
            if (!ready() || p.modalChat !== modal || state.script !== script || state.pc !== pc ||
                state.opcount !== opcount) {
                record(snapshot(p, 'cancelled', detail));
                return;
            }
            // Capture the trigger before the native continuation advances the page.
            record(snapshot(p, 'released', detail), resume.call(handler, message, p));
        };
        return true;
    };
}

function interceptStone() {
    const handler = handlers.getHandler(protocol.OPLOCU);
    const place = handler.handle;
    let injected = false;
    handler.handle = function (message, p) {
        const { x, z, loc, useObj: item, useSlot: slot, useCom } = message;
        if (item !== 3110 || x !== 2894 || z !== 3562 || loc !== 3676 || useCom !== 3214 ||
            !eligible(p, 60) || p.x !== 2893 || p.z !== 3562 || p.delayed ||
            p.invGetSlot(93, slot)?.id !== item || p.invTotal(93, item) !== 1 || !world.getLoc(x, z, p.level, loc)) {
            return place.call(this, message, p);
        }
        const detail = { item, slot, target: [x, z, loc] };
        if (!injected) {
            // Engine acceptance is local to NetworkPlayer.decodeIn. The lite
            // client has already written the packet in both variants.
            injected = true;
            const accepted = fault === 'stone-miss';
            record(snapshot(p, 'injected', detail), accepted);
            return accepted;
        }
        handler.handle = place;
        const before = snapshot(p, 'retry', detail);
        const accepted = place.call(this, message, p);
        record(before, accepted);
        return accepted;
    };
}

if (fault === 'denulth-delay') delayReport();
else interceptStone();
