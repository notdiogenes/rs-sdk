// Produces reference bytes by executing unchanged SDK BotActions in the Lite client.
// Run with the CRC-matched native cache as argv[2] and redirect stdout to the oracle JSON.
import '../../webclient/src/lite/dom-shim';
import { resolve, join } from 'node:path';
import { LiteClient } from '../../webclient/src/lite/LiteClient';
import { LocIndex } from '../../webclient/src/lite/world/LocIndex';
import { loadCache } from '../../webclient/src/lite/cache';
import { dispatch } from '../../webclient/src/lite/protocol/incoming';
import IfType from '../../webclient/src/config/IfType';
import Packet from '../../webclient/src/io/Packet';
import type { BotAction } from '../../webclient/src/bot/types';
const cache = resolve(process.argv[2]);
const origin = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req) {
        if (new URL(req.url).pathname === '/crc') return new Response(Bun.file(join(cache, 'crc')));
        return new Response(null, { status: 404 });
    }
});
type Row = { action: Record<string, unknown>; before: [number, string][]; bytes: string; success: boolean; message: string; phase?: string; reason?: string };
const pending: [number, string][] = [];
const rows: Row[] = [];
try {
    const { checksums } = await loadCache({ cacheDir: cache, origin: origin.url.origin, quiet: true });
    const index = await LocIndex.load({ origin: origin.url.origin, cacheDir: cache, versionlistCrc: checksums[5], quiet: true });
    const client = new LiteClient({ connection: { out: Packet.alloc(2), isClosed: false } as never, locIndex: index, username: 'oracle', password: 'x', profanityFilter: false });
    const incoming = (op: number, p: Uint8Array) => {
        const bytes = Buffer.from(p);
        pending.push([op, bytes.toString('hex')]);
        client.activate();
        dispatch(client, op, new Packet(bytes), bytes.length);
    };
    const bits = (...fields: [number, number][]) => {
        let bitstring = fields.map(([n, v]) => v.toString(2).padStart(n, '0')).join('');
        bitstring = bitstring.padEnd(Math.ceil(bitstring.length / 8) * 8, '0');
        return Uint8Array.from(bitstring.match(/.{8}/g)!.map(b => parseInt(b, 2)));
    };
    const words = (...n: number[]) => Uint8Array.from(n.flatMap(v => [v >> 8, v & 255]));
    const inventory = (component: number, items: number[]) => {
        incoming(107, Uint8Array.from([...words(component, items.length), ...items.flatMap(id => [...words(id + 1), 1])]));
    };
    const action = async (type: string, fields: Record<string, unknown> = {}) => {
        const a = { type, ...fields };
        const start = client.out.pos;
        const result = await client.executeBotAction(a as BotAction);
        rows.push({ action: a, before: pending.splice(0), success: result.success, message: result.message, phase: result.phase, reason: result.reason, bytes: Buffer.from(client.out.data.subarray(start, client.out.pos)).toString('hex') });
    };
    incoming(120, Uint8Array.of(0, 50, 1));
    incoming(219, words(402, 402));
    incoming(188, bits([1, 1], [2, 3], [2, 0], [7, 48], [7, 48], [1, 1], [1, 0], [8, 0], [11, 3], [5, 0], [5, 3], [1, 1], [1, 0]));
    incoming(65, bits([8, 0], [14, 10], [11, 1], [5, 2], [5, 1], [1, 1], [1, 0]));
    inventory(3214, [995, 946]);
    inventory(1688, [995]);
    inventory(2006, [995]);
    inventory(5382, [995]);
    const npcIndex = 10,
        playerIndex = 3,
        spellComponent = 1162,
        x = 3216,
        z = 3212;
    await action('none');
    await action('wait', { ticks: 4 });
    await action('walkTo', { x, z, running: true });
    await action('walkTo', { x: -1, z, running: false });
    await action('walkTo', { x, z: 100000, running: false });
    await action('talkToNpc', { npcIndex });
    for (let optionIndex = 1; optionIndex <= 5; optionIndex++) {
        await action('interactNpc', { npcIndex, optionIndex });
        await action('interactPlayer', { playerIndex, optionIndex, approach: optionIndex % 2 === 0 });
        await action('interactGroundItem', { x, z, itemId: 995, optionIndex });
        await action('interactLoc', { x, z, locId: 1, optionIndex });
        await action('useInventoryItem', { slot: 1, optionIndex });
        await action('useEquipmentItem', { slot: 0, optionIndex });
        await action('clickComponentWithOption', { componentId: 3214, slot: 0, optionIndex });
    }
    await action('pickupItem', { x, z, itemId: 995 });
    await action('useItemOnNpc', { itemSlot: 1, npcIndex });
    await action('useItemOnLoc', { itemSlot: 1, x, z, locId: 1 });
    await action('useItemOnItem', { sourceSlot: 0, targetSlot: 1 });
    await action('spellOnNpc', { npcIndex, spellComponent });
    await action('spellOnPlayer', { playerIndex, spellComponent });
    await action('spellOnItem', { slot: 1, spellComponent });
    await action('spellOnLoc', { x, z, locId: 1, spellComponent });
    await action('spellOnGroundItem', { x, z, itemId: 995, spellComponent });
    await action('dropItem', { slot: 1 });
    await action('useInventoryItem', { slot: 0, optionIndex: 2, interfaceId: 2006 });
    await action('clickComponent', { componentId: 111 });
    await action('privateMessage', { targetName: 'Rune User', message: 'Hello, Rune!' });
    await action('say', { message: 'hello, world!' });
    await action('say', { message: 'z'.repeat(450) });
    await action('say', { message: '::coords' });
    await action('setTab', { tabIndex: 4 });
    await action('setTab', { tabIndex: 20 });
    await action('togglePrayer', { prayerIndex: 1 });
    await action('setSpecialAttack', { on: false });
    await action('acceptCharacterDesign');
    await action('closeModal');
    for (const amount of [1, 5, 10, -1]) {
        await action('bankWithdraw', { slot: 0, amount });
        await action('bankDeposit', { slot: 0, amount });
    }
    incoming(119, words(3824));
    inventory(3900, [995]);
    inventory(3823, [995]);
    for (const amount of [1, 5, 10]) {
        await action('shopBuy', { slot: 0, amount });
        await action('shopSell', { slot: 0, amount });
    }
    await action('closeShop');
    incoming(23, new Uint8Array());
    await action('closeShop');
    incoming(35, new Uint8Array());
    await action('submitCountDialog', { value: 7543 });
    await action('interactNpc', { npcIndex: 16000, optionIndex: 1 });
    await action('useInventoryItem', { slot: 18, optionIndex: 1 });
    await action('interactLoc', { x: 100, z: 100, locId: 1, optionIndex: 2 });
    await action('interactGroundItem', { x, z, itemId: 995, optionIndex: 7 });
    await action('clickDialogOption', { optionIndex: 1, guard: { pageId: 'old page', componentId: 900 } });
    // Select actual interfaces from this cache, preserving their stock button scripts and hierarchy.
    const dialogButton = IfType.list.find(w => w?.buttonType === 1 && w.buttonText && w.layerId >= 0 && w.type === 4)!;
    incoming(81, words(dialogButton.layerId));
    await action('clickDialogOption', { optionIndex: 1 });
    const resume = IfType.list.find(w => w?.buttonType === 6 && w.layerId >= 0 && w.type === 4)!;
    incoming(81, words(resume.layerId));
    await action('clickDialogOption', { optionIndex: 0 });
    await action('clickDialogOption', { optionIndex: 0 });
    const styleButton = IfType.list.find(w => w?.buttonType === 5 && w.scriptOperand?.[0] === 1 && w.layerId >= 0)!;
    incoming(63, Uint8Array.from([...words(styleButton.layerId), 0]));
    await action('setCombatStyle', { style: 1 });
    const ge = IfType.list.find(w => w?.clientCode === 30400)!;
    incoming(119, words(ge.layerId));
    await action('searchGE', { query: 'rune' }); // Panel is initially hidden.
    const gePanel = IfType.list.find(w => w?.children?.includes(ge.id))!;
    incoming(138, Uint8Array.from([...words(gePanel.id), 0]));
    await action('searchGE', { query: 'rune' });
    await action('searchGE', { query: 'unlisted?' });
    const geIcon = IfType.list.find(w => w?.clientCode === 30440)!;
    const geButton = IfType.list.find(w => w?.clientCode === 30410)!;
    const geAck = IfType.list.find(w => w?.clientCode === 30402)!;
    const reveal = (componentId: number) => {
        const seen = new Set<number>();
        for (let id = componentId; id !== ge.layerId && !seen.has(id); ) {
            seen.add(id);
            const parent = IfType.list.find(w => w?.children?.includes(id));
            if (!parent) break;
            if (parent.hide) incoming(138, Uint8Array.from([...words(parent.id), 0]));
            id = parent.id;
        }
    };
    reveal(geIcon.id);
    reveal(geAck.id);
    inventory(geIcon.id, [995]);
    incoming(59, Uint8Array.from([...words(geAck.id), ...Buffer.from('rune\n')]));
    await action('clickComponent', { componentId: geButton.id });
    incoming(35, new Uint8Array());
    await action('bankDeposit', { slot: 0, amount: 18 });
    incoming(35, new Uint8Array());
    await action('bankWithdraw', { slot: 0, amount: 37 });
    await action('scanNearbyLocs', { radius: 3 });
    await action('scanGroundItems', { radius: 3 });
    await action('randomizeCharacterDesign');
    console.log(JSON.stringify({ revision: 289, rows }, null, 2));
} finally {
    origin.stop(true);
}
