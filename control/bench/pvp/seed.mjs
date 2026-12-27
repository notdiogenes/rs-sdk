import { writeFileSync } from 'node:fs';
import { createSaveData } from '../../../sdk/test/utils/save-generator.ts';
const spec = await Bun.file(process.env.RS_PVP_SPEC).json();
if (!/^sp[\da-f]{16}$/.test(spec.profile)) throw Error('Expected local profile');
for (const [i, name] of spec.names.entries()) {
    if (!/^sp[\da-f]{9}$/.test(name)) throw Error('Expected disposable fighter');
    const data = createSaveData({
        position: spec.mobile ? { x: 3090 + i * 3, z: 3525 } : { x: 3100 + i, z: 3540 },
        skills: { Attack: 99, Strength: 99, Defence: 99, Hitpoints: 99, ...(spec.mobile ? { Prayer: 70 } : {}) },
        inventory: [
            ...Array.from({ length: spec.food }, () => ({ id: 385, count: 1 })),
            ...(spec.mobile ? [{ id: 1319, count: 1 }] : [])
        ],
        equipment: [{ id: 1333, count: 1, slot: 3 }]
    });
    writeFileSync(`server/engine/data/players/${spec.profile}/${name}.sav`, data, { flag: 'wx' });
}
