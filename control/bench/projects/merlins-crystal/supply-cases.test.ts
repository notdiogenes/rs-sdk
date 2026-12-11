import { expect, test } from 'bun:test';
import { batBoneSources } from '../../../tasks/merlin-bones';
import { merlinGearSources } from '../../../tasks/merlin-gear';
import { merlinToolSources } from '../../../tasks/merlin-tools';
import { questCoinSourceIds } from '../../../tasks/quests/quest-coins';
import spec from './supply-cases.json';

test('the Merlin I02 fixtures cover every ranked provider in resolver order', () => {
    expect(spec.priority).toEqual({
        mace: merlinGearSources(), bones: [...batBoneSources], coins: [...questCoinSourceIds],
        tinderbox: merlinToolSources(590), bucket: merlinToolSources(1925),
        repellent: merlinToolSources(28), wax: merlinToolSources(30),
    });
    const cases = new Set<string>();
    for (const [family, rank] of Object.entries(spec.priority)) {
        const rows = spec.itemFallbacks.filter(row => row.family === family);
        const ids = rows.flatMap(row => row.sources.map(s => s.id));
        expect(ids.toSorted()).toEqual(rank.toSorted());
        for (const row of rows) {
            expect(row.sources.map(s => s.id)).toEqual(rank.filter(id => row.sources.some(s => s.id === id)));
            for (const source of row.sources) {
                expect(cases.has(source.case)).toBeFalse();
                cases.add(source.case);
            }
        }
    }
});
