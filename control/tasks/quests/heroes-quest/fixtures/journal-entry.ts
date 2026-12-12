// Loaded only by journal-entry.test.ts. Keep the executable's top-level
// await active while each west-side checkpoint reads the journal.
import { mock } from 'bun:test';
import { resolve } from 'node:path';
import type { QuestContext } from '../../shared';

const runner = resolve(import.meta.dir, '../../../../../sdk/runner.ts');
mock.module(runner, () => ({
    async runScript() {
        const { continueHeroesIceGloves } = await import('../../heroes-quest-gloves');
        const { prepareHeroesIceKit } = await import('../ice-kit');
        let tick = 772;
        const requests: number[] = [];
        const state = () => ({
            tick, revision: tick, inGame: true, questPoints: 55, questJournal: { 7363: 'in-progress' },
            player: { worldX: 2837, worldZ: 3518, level: 0, lifeId: 1, hp: 99 },
            dialog: { isOpen: false }, modalInterface: -1,
            inventory: [{ id: 1580, slot: 0, count: 1, name: 'Ice gloves' }], equipment: [], skills: [],
            prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: [] },
            openQuestJournal: { title: "Heroes' Quest", text: 'An Entranan firebird feather. I obtained ice gloves from the Ice Queen.' },
        });
        const ctx = {
            sdk: {
                getState: state, getStateAge: () => 0, isBankOpen: () => false,
                async sendClickComponent(component: number) {
                    requests.push(component);
                    tick++;
                    return { success: true };
                },
                async waitForCondition(matches: (s: ReturnType<typeof state>) => boolean) {
                    if (!matches(state())) throw new Error('Journal did not advance');
                    return state();
                },
            },
            bot: { closeInterface: async () => {} },
        } as unknown as QuestContext;
        const kit = await prepareHeroesIceKit(ctx);
        const gloves = await continueHeroesIceGloves(ctx);
        console.log(JSON.stringify({ requests, kit: kit.next, gloves: gloves.next }));
        return { success: true };
    },
}));
