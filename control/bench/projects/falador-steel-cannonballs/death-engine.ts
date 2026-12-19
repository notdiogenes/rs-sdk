// Inject native damage on one local disposable server only. Never write saves,
// alter transaction responses, or restore items from outside the controller.
const { NODE_PROFILE, LOGIN_SERVER, RS_BENCH_ACTOR: actor, RS_BENCH_DEATH: fault } = process.env;
if (LOGIN_SERVER !== 'false' || !/^sp[0-9a-f]{16}$/.test(NODE_PROFILE ?? '') ||
    !actor || !/^sp[0-9a-f]{9}$/.test(actor) || !fault) throw Error('Expected a disposable local death case');
const { item, attempts, skull, armed, skip = 0, objectId } = JSON.parse(fault);
if (!Number.isSafeInteger(skip) || skip < 0 || ![453, 2353, 'bank-close', 'bank-withdraw', 'bank-deposit'].includes(item) || ![1, 2].includes(attempts) || typeof skull !== 'boolean') {
    throw Error('Unexpected furnace death settings');
}
const src = process.cwd() + '/src';
const { default: World } = await import(src + '/engine/World');
const { existsSync } = await import('node:fs');
const close = item === 'bank-close';
const bank = item === 'bank-withdraw' || item === 'bank-deposit';
const handler = close ? 'CloseModalHandler' : bank ? 'InvButtonHandler' : 'OpLocUHandler';
const { default: Handler } = await import(src + '/network/game/client/handler/' + handler);
const { default: ScriptProvider } = await import(src + '/engine/script/ScriptProvider');
const { default: ScriptRunner } = await import(src + '/engine/script/ScriptRunner');
const { default: VarPlayerType } = await import(src + '/cache/config/VarPlayerType');
const original = Handler.prototype.handle;
let fired = 0, matches = 0;
type Packet = Partial<Record<'com' | 'obj' | 'loc' | 'x' | 'z' | 'useObj' | 'useSlot' | 'slot', number>>;
type TestPlayer = {
    modalMain: number;
    requestModalClose: boolean;
    username: string;
    x: number;
    z: number;
    level: number;
    setVar(id: number, value: number): void;
    executeScript(script: unknown, protect: boolean, force: boolean): void;
};
Handler.prototype.handle = function (message: Packet, player: TestPlayer) {
    // Bank buttons commit synchronously. A native lethal hit closes the modal,
    // so the real handler must independently reject the resulting stale packet.
    // Furnace interactions and modal closes are queued, so hit after acceptance.
    if (fired >= attempts) return original.call(this, message, player);
    const send = () => original.call(this, message, player);
    if (bank || close) {
        if (!armed || !existsSync(armed) || player.modalMain !== 5292) return send();
        if (bank && (message.com !== (item === 'bank-deposit' ? 2006 : 5382) ||
            (objectId !== undefined && message.obj !== objectId))) return send();
    } else if (message.loc !== 2781 || message.x !== 2975 || message.z !== 3368 || message.useObj !== item) {
        return send();
    }
    if (matches++ < skip) return send();
    if (!bank && !send()) return false;
    if (close && !player.requestModalClose) throw Error('No pending bank close');
    const death = ScriptProvider.getByName('[debugproc,death]');
    if (!death || player.username !== actor || World.getTotalPlayers() !== 1 || player.level !== 0) {
        throw Error('Unexpected local fixture state');
    }
    if (skull) player.setVar(VarPlayerType.getId('pk_skull'), World.currentTick + 1000);
    console.log('FALADOR_DEATH ' + JSON.stringify({ tick: World.currentTick, attempt: ++fired, item, skull,
        tile: [player.x, player.z, player.level], modal: player.modalMain, furnace: message.loc, slot: message.useSlot ?? message.slot, objectId: message.obj }));
    player.executeScript(ScriptRunner.init(death, player), false, true);
    if (!bank) return true;
    const accepted = send();
    console.log('FALADOR_BANK_PACKET ' + JSON.stringify({ tick: World.currentTick, attempt: fired, accepted }));
    return accepted;
};
