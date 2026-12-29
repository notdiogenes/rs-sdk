// Export the stock decoded, immutable definitions that the native runtime publishes.
import { join } from 'node:path';
import { writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { BotStateCollector } from '#/bot/StateCollector.js';
import SeqType from '#/config/SeqType.js';
import SpotType from '#/config/SpotType.js';
import VarBitType from '#/config/VarBitType.js';
import IfType from '#/config/IfType.js';
import LocType from '#/config/LocType.js';
import NpcType from '#/config/NpcType.js';
import ObjType from '#/config/ObjType.js';

export async function exportNativeCatalog(cacheDir: string, checksums: number[]): Promise<void> {
    const strings: string[] = [''];
    const ids = new Map<string, number>();
    function text(value: string | null | undefined) {
        if (value == null) return 0;
        const previous = ids.get(value);
        if (previous !== undefined) return previous;
        const id = strings.push(value) - 1;
        ids.set(value, id);
        return id;
    }
    const actions = (array: (string | null)[] | null) => Array.from({ length: 5 }, (_, i) => text(array?.[i]));
    const items = Array.from({ length: ObjType.numDefinitions }, (_, id) => {
        const o = ObjType.list(id);
        const variants = Array.from(o.countobj ?? [], (item, i) => [item, o.countco![i]]);
        return { name: text(o.name), desc: text(o.desc), ground: actions(o.op), inventory: actions(o.iop), stackable: o.stackable, members: o.members, cost: o.cost, team: o.team, certificate: [o.certlink, o.certtemplate], variants };
    });
    const npcs = Array.from({ length: NpcType.numDefinitions }, (_, id) => {
        const n = NpcType.list(id);
        return {
            name: text(n.name),
            desc: text(n.desc),
            actions: actions(n.op),
            level: n.vislevel,
            multivarbit: n.multivarbit,
            multivarp: n.multivarp,
            multinpc: Array.from(n.multinpc ?? []),
            size: n.size,
            minimap: n.minimap,
            headicon: n.headicon,
            turnspeed: n.turnspeed,
            animations: [n.readyanim, n.walkanim, n.walkanim_b, n.walkanim_r, n.walkanim_l]
        };
    });
    const locations = Array.from({ length: LocType.numDefinitions }, (_, id) => {
        const loc = LocType.list(id);
        return {
            name: text(loc.name),
            desc: text(loc.desc),
            actions: actions(loc.op),
            width: loc.width,
            length: loc.length,
            blockwalk: loc.blockwalk,
            blockrange: loc.blockrange,
            active: loc.active,
            breakroutefinding: loc.breakroutefinding,
            forceapproach: loc.forceapproach,
            wallwidth: loc.wallwidth,
            mapfunction: loc.mapfunction,
            mapscene: loc.mapscene,
            multivarbit: loc.multivarbit,
            multivarp: loc.multivarp,
            multiloc: Array.from(loc.multiloc ?? [])
        };
    });
    const interfaces = IfType.list.flatMap((c, id) => {
        if (!c) return [];
        const children = (c.children ?? []).map((id, i) => [id, c.childX![i], c.childY![i]]);
        const items = Array.from(c.linkObjType ?? [], (id, i) => [id, c.linkObjNumber![i]]);
        return [
            {
                id,
                parent: c.layerId,
                kind: c.type,
                model_id: c.model1Id,
                button_kind: c.buttonType,
                client_code: c.clientCode,
                width: c.width,
                height: c.height,
                scroll_height: c.scrollHeight,
                hidden: c.hide,
                xy: [c.x, c.y],
                margin: [c.marginX, c.marginY],
                text: text(c.text),
                text2: text(c.text2),
                button_text: text(c.buttonText),
                target_text: [text(c.targetVerb), text(c.targetBase)],
                target_mask: c.targetMask,
                actions: actions(c.iop),
                item_flags: [c.objSwap, c.objOps, c.objUse, c.objReplace],
                colour: c.colour >>> 0,
                scripts: (c.scripts ?? []).map(s => Array.from(s ?? [])),
                script_comparator: Array.from(c.scriptComparator ?? []),
                script_operand: Array.from(c.scriptOperand ?? []),
                children,
                items
            }
        ];
    });
    const animations = {
        spots: SpotType.list.map(s => s.anim),
        sequences: SeqType.list.map(s => ({
            delays: Array.from({ length: s.numFrames }, (_, i) => s.getDelay(i)),
            loops: s.loops,
            maxloops: s.maxloops,
            priority: s.priority,
            restart: s.duplicatebehaviour,
            abort_move: s.postanim_move === 1
        }))
    };
    const artifact = {
        animations,
        version: 3,
        checksums: checksums.map(x => x >>> 0),
        combat_styles: BotStateCollector.nativeCombatStyles(),
        varbits: VarBitType.list.map(v => [v.basevar, v.startbit, v.endbit]),
        strings,
        items,
        npcs,
        locations,
        interfaces,
        interface_slots: IfType.list.length
    };
    const path = join(cacheDir, 'bot-catalog.json');
    const tmp = path + '.' + randomUUID() + '.tmp';
    try {
        await writeFile(tmp, JSON.stringify(artifact));
        await rename(tmp, path);
    } finally {
        await rm(tmp, { force: true });
    }
}
