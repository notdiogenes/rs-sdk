import { saveName, daggerKit, supplies, spawn } from '../../../server/engine/tools/lockstep/gear.ts';
import { writeFileSync } from 'node:fs';
import { createSaveData } from '../../../sdk/test/utils/save-generator.ts';
const spec = await Bun.file(process.env.RS_PVP_SPEC).json();
if (!/^sp[\da-f]{16}$/.test(spec.profile)) throw Error('Expected local profile');
const variants = spec.gear && spec.schedule ? await Bun.file(spec.schedule).json() : [spec];
const seen = new Set();
for (const { gear } of variants)
    for (const [i, name] of spec.names.entries()) {
        if (!/^sp[\da-f]{9}$/.test(name)) throw Error('Expected disposable fighter');
        const kit = gear?.[i];
        const path =
            kit && spec.schedule
                ? spec.out + '/' + saveName(i, kit)
                : spec.round && spec.round !== spec.profile ? spec.out + '/' + name + '.sav'
                : `server/engine/data/players/${spec.profile}/${name}.sav`;
        if (seen.has(path)) continue;
        seen.add(path);
        const data = createSaveData({
            position: spec.mobile ? spawn(kit, i) : { x: 3100 + i, z: 3540 },
            skills: {
                Attack: 99,
                ...(kit?.tribrid ? { Magic: 99 } : {}),
                Strength: 99,
                Defence: 99,
                Hitpoints: 99,
                ...(spec.mobile ? { Prayer: 70, ...(daggerKit(kit) || kit?.goondelf ? { Ranged: 99 } : {}) } : {})
            },
            // Disposable members fixture, including Legends and Underground Pass gear.
            varps: kit ? { 139: 75, ...(kit.tribrid ? { 267: 8, [kit.goondelf ? 268 : 270]: 99 } : {}), 161: 10, ...(daggerKit(kit) ? { 147: 6, 300: 1000 } : {}) } : {},
            inventory: [
                ...Array.from({ length: spec.food }, () => ({ id: 385, count: 1 })),
                ...(spec.mobile ? [{ id: kit?.spare ?? 1319, count: 1 }] : []),
                ...(kit?.tribrid ? supplies(kit) : [])
            ],
            equipment: kit
                ? Object.entries(kit.worn).map(([slot, id]) => ({ id, slot: Number(slot), count: 1 }))
                : [{ id: 1333, count: 1, slot: 3 }]
        });
        writeFileSync(path, data, { flag: 'wx' });
    }
