import { expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BotSDK } from '../sdk/index';
import { BotActions } from '../sdk/actions';
import * as planner from '../sdk/navgrid/planner-client';
import { executeFleetCommand } from './dashboard-command-actions';
import { dashboardFleetStats } from './dashboard-fleet-stats';
import { executionContext } from '../sdk/execution-context';
import { travelCapabilities } from '../sdk/navgrid/travel-capabilities';
import { solveToolkitRoute } from '../sdk/navgrid/planner-engine';
import { transportUsable } from '../sdk/navgrid/requirements';
import { nonJewelleryTeleports } from '../sdk/travel-supplies';
import type { BotWorldState } from '../sdk/types';

test('a partial journal retains completed entries only for the same account', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fleet-journal-'));
    try {
        const stats = dashboardFleetStats(dir);
        const frame = (questJournal: BotWorldState['questJournal']) => ({ player: {}, questJournal } as BotWorldState);
        stats('Scout', frame({ 8115: 'complete', 7333: 'in-progress' }), 100);
        stats('Scout', frame({ 7337: 'complete' }), 110);
        expect(stats('Scout').journal?.progress).toEqual({ 8115: 'complete', 7337: 'complete' });
        expect(stats('Other').journal).toBeNull();
        stats('Scout', frame({ 8115: 'not-started' }), 120);
        expect(stats('Scout').journal?.progress[8115]).toBe('not-started');
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Canifis from the two failed command origins uses saved completion only when absent', async () => {
    const to = { x: 3510, z: 3480, level: 0 };
    const state = { inventory: [], equipment: [], skills: [] } as unknown as BotWorldState;
    const caps = () => travelCapabilities(state, nonJewelleryTeleports);
    const route = (x: number, maxPortals: number) => solveToolkitRoute({
        id: 1, from: { x, z: 3478, level: 0 }, to,
        opts: { graph: 'v3', maxPortals, maxMs: 16000, ...caps() },
    }).plan;
    const signal = new AbortController().signal;
    for (const x of [3417, 3423]) for (const limit of [6, 12]) {
        expect(route(x, limit)).toBeNull();
        await executionContext.run({ signal, travelCompletions: new Set([8115]) }, async () => {
            await Promise.resolve();
            const plan = route(x, limit);
            const barrier = plan?.find(leg => leg.portal?.id === 'morytania-holy-barrier')?.portal;
            expect(barrier).toBeDefined();
            expect(plan?.at(-1)?.waypoints.at(-1)).toMatchObject({ x: to.x, z: to.z });
            expect(transportUsable(barrier!, caps().transports)).toBe(true);
            state.questJournal = { 8115: 'in-progress' };
            expect(transportUsable(barrier!, caps().transports)).toBe(false);
            expect(route(x, limit)).toBeNull();
            delete state.questJournal;
        });
        expect(caps().transports.quests).not.toContain('priestperil');
    }
}, 60000);

test('an external travel command uses the saved journal and explains an unreported prerequisite', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'travel-command-'));
    const state = { inGame: true, tick: 2, inventory: [], equipment: [], skills: [], nearbyLocs: [], nearbyNpcs: [],
        player: { worldX: 3423, worldZ: 3478, level: 0, hp: 99, maxHp: 99, isDead: false,
            combat: { inCombat: false, lastDamageTick: -1 } },
        modalOpen: false, interface: { isOpen: false }, dialog: { isOpen: false }, bank: { isOpen: false },
        shop: { isOpen: false }, trade: { isOpen: false } } as unknown as BotWorldState;
    const cancel = spyOn(BotSDK.prototype, 'clickDialogByText').mockImplementation(async pattern => {
        expect(pattern).toBeInstanceOf(RegExp);
        expect('Nowhere.').toMatch(pattern);
        expect('Castle Wars Arena.').not.toMatch(pattern);
        state.dialog.isOpen = false;
        state.tick++;
        return { success: true, message: 'Cancelled' };
    });
    const spies = [
        cancel,
        spyOn(BotSDK.prototype, 'connect').mockResolvedValue(undefined),
        spyOn(BotSDK.prototype, 'getState').mockReturnValue(state),
        spyOn(BotSDK.prototype, 'getStateAge').mockReturnValue(0),
        spyOn(BotSDK.prototype, 'waitForCondition').mockResolvedValue(state),
        spyOn(planner, 'requestToolkitRoute').mockImplementation(async (from, to, opts) =>
            solveToolkitRoute({ id: 1, from, to, opts })),
        spyOn(BotActions.prototype, 'travelTo').mockImplementation(async to => {
            const result = solveToolkitRoute({ id: 2, from: { x: 3423, z: 3478, level: 0 }, to,
                opts: { graph: 'v3', ...travelCapabilities(state, nonJewelleryTeleports) } });
            if (!result.plan) return { success: false, reason: 'no_path', message: 'no waypoints' };
            Object.assign(state.player!, { worldX: to.x, worldZ: to.z });
            return { success: true, message: 'Arrived' };
        }),
    ];
    try {
        await Bun.write(join(directory, 'bot.env'), 'BOT_USERNAME=Scout\nPASSWORD=fixture\nSERVER=rs-sdk.maxbittker.com\n');
        const run = (travelJournal?: BotWorldState['questJournal']) => executeFleetCommand(
            { action: 'travel', x: 3510, y: 3480, level: 0 }, [{ name: 'Scout', directory }],
            { immediate: false, report() {}, log() {} },
            { browserBots: new Set(['Scout']), toolkitPlannerSocket: null, travelJournal, travelStock: [] });
        const unavailable = await run();
        expect(unavailable.status).toBe('failed');
        expect(unavailable.message).toContain('Verify Priest in Peril completion');
        state.dialog = { isOpen: true, isWaiting: false, pageId: 'existing',
            options: ['Stay here.', 'Castle Wars Arena.', 'Nowhere.'].map((text, i) => ({ index: i + 1, text, componentId: i + 100 })) };
        expect((await run({ 8115: 'complete' })).message).toContain('no longer at a safe point');
        state.dialog.options[0]!.text = 'Al Kharid Duel Arena.';
        state.player!.combat!.inCombat = true;
        expect((await run({ 8115: 'complete' })).message).toContain('no longer at a safe point');
        expect(cancel).not.toHaveBeenCalled();
        state.player!.combat!.inCombat = false;
        expect((await run({ 8115: 'complete' })).status).toBe('succeeded');
        expect(cancel).toHaveBeenCalledTimes(1);
        expect(state.questJournal).toBeUndefined();
    } finally {
        for (const spy of spies) spy.mockRestore();
        rmSync(directory, { recursive: true, force: true });
    }
}, 60000);
