// Private isolated bench only. Suppress one valid withdrawal execution, or
// make its native component check reject, without changing inventory or flags.
await import('../../../dt_terminal.mjs');
const { RS_BENCH_TERMINAL_ACTOR: actor, RS_BENCH_PLATEAU_BANK: mode } = process.env;
if (!['withdraw-miss', 'withdraw-rejected'].includes(mode)) throw Error('Unknown bank diagnostic');
const src = process.cwd() + '/src';
const { default: world } = await import(src + '/engine/World');
const { default: protocol } = await import(src + '/network/game/client/ClientGameProt');
const { default: handlers } = await import(src + '/network/game/client/ClientGameProtRepository');
const handler = handlers.getHandler(protocol.INV_BUTTON1);
const native = handler.handle;
let injected = false;
function snapshot(p) {
    return { mode, tick: world.currentTick, stage:p.getVar(314), path:p.getVar(315), bits:p.getVar(316),
        held:p.invTotal(93,2309), stored:p.invTotal(95,2309), tile:[p.x,p.z,p.level] };
}
function record(phase, before, p, detail) {
    console.log('PLATEAU_BANK ' + JSON.stringify({ phase, before, after:snapshot(p), ...detail }));
}
handler.handle = function(message, p) {
    if (world.getTotalPlayers() !== 1 || world.getPlayerByUsername(actor) !== p ||
        message.op !== 1 || message.com !== 5382 || message.obj !== 2309 || message.slot !== 0 ||
        p.level !== 0 || p.getVar(314) !== 10 || p.getVar(315) !== 1 || p.getVar(316) !== 51200 ||
        p.invTotal(93,2309) !== 9 || p.invTotal(95,2309) !== 1 || p.delayed) return native.call(this,message,p);
    const before = snapshot(p);
    const target = [message.com,message.obj,message.slot,message.op];
    if (injected) {
        handler.handle = native;
        const accepted = native.call(this,message,p);
        record('retry',before,p,{accepted,target});
        return accepted;
    }
    injected = true;
    let suppressed = 0, accepted;
    if (mode === 'withdraw-miss') {
        // The native handler validates the actual visible bank and exact slot,
        // but one script execution is deliberately withheld.
        const original = p.executeScript;
        p.executeScript = function() { suppressed++; };
        try { accepted = native.call(this,message,p); }
        finally { p.executeScript = original; }
    } else {
        const original = p.isComponentVisible;
        p.isComponentVisible = function(com) { suppressed++; return false; };
        try { accepted = native.call(this,message,p); }
        finally { p.isComponentVisible = original; }
    }
    record('injected',before,p,{accepted,target,suppressed});
    return accepted;
};
