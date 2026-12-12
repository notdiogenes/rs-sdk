// Shared offline fixture. No real client, bank, NPC or world is involved.
import { PRAYER_INDICES } from '../../../../sdk/types';
import type { QuestContext } from '../shared';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
const melee = PRAYER_INDICES.protect_from_melee;
const door = (id: number, x: number, z: number, text = 'Open') => ({ id, x, z, level: 0,
    reachable: true, optionsWithIndex: [{ opIndex: 1, text }] });
const locs = [door(1759, 2884, 3397, 'Climb-down'), door(1755, 2884, 9797, 'Climb-up'),
    door(2143, 2889, 9831), door(2144, 2889, 9830), door(2631, 2931, 9694), door(2631, 2931, 9690)];
const choices = ['So... do you know anywhere good to explore?', 'Yes please!'];

export function dungeonFixture(worldX: number, worldZ: number) {
    const pack = [1583, 1585, 313, ...Array<number>(8).fill(379)];
    const bank: number[] = [];
    const equipment = [row(1540, 5)];
    const player = { worldX, worldZ, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false,
        animId: -1, combat: { inCombat: false, targetType: 'none', targetIndex: -1 } };
    const journal = { 7363: 'in-progress', 7383: 'complete' };
    const jailer = { id: 201, index: 13, name: 'Jailer', distance: 1, hp: 47, reachable: true,
        x: 2933, z: 9693, inCombat: false, optionsWithIndex: [{ opIndex: 2, text: 'Attack' }] };
    const velrak = { id: 798, index: 9, name: 'Velrak the explorer', distance: 1, reachable: true,
        x: 2931, z: 9685, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] };
    const attacks: number[] = [], pickups: number[][] = [], clicks: number[][] = [], walks: number[][] = [];
    const selected: string[] = [], talks: number[] = [];
    const d = { tick: 1, qp: 55, age: 0, prayer: 43, active: true, open: false, ack: true, armour: 0,
        jailer: true, pile: 0, seq: 0, message: '', menu: -1, scans: 0, refusals: 0, miss: 0, delay: 0,
        scan: () => {}, advance: () => {}, attack: () => {}, exit: () => {}, use: () => {}, walk: () => {} };
    const dialog = () => ({ isOpen: d.menu >= 0, isWaiting: false, options: d.menu < 0 ? [] :
        [{ text: 'Do I get a reward?', index: 2 }, { text: choices[d.menu], index: 1 }] });
    const state = () => ({ inGame: true, tick: d.tick, player: { ...player }, questPoints: d.qp,
        inventory: pack.map(row), equipment, modalInterface: d.open ? 5292 : -1, dialog: dialog(), questJournal: journal,
        nearbyNpcs: d.jailer ? [jailer, velrak] : [velrak], combatEvents: [],
        gameMessages: d.message ? [{ type: 0, sender: '', text: d.message, tick: d.tick }] : [],
        prayers: { prayerLevel: 43, prayerPoints: d.prayer,
            activePrayers: Array.from({ length: 15 }, (_, i) => i === melee && d.active) } });
    function kill(index = jailer.index) {
        d.message = '[rs-sdk-combat-v1]' + JSON.stringify([++d.seq, d.tick, 'kill',
            'npc', index, 201, 'Jailer', 2933, 9693, 0, 47]);
        d.jailer = false;
        d.pile = 1591;
    }
    d.attack = () => kill();
    const listeners = new Set<(s: ReturnType<typeof state>) => void>();
    function advance() {
        if (++d.tick > 500) throw new Error('Unexpected observation loop');
        if (d.delay && --d.delay === 0) player.worldZ += 6400;
        d.advance();
        for (const notify of [...listeners]) notify(state());
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => d.age, getDialog: dialog, getInventory: () => pack.map(row),
            getBankItems: () => bank.map(row), isBankOpen: () => d.open,
            sendWalk: async (x: number, z: number) => {
                walks.push([x, z, 0]);
                Object.assign(player, { worldX: x, worldZ: z });
                d.walk();
                advance();
                return ok;
            },
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                listeners.add(notify);
                queueMicrotask(advance);
                return () => listeners.delete(notify);
            },
            waitForTicks: async (n: number) => { while (n-- > 0) advance(); return state(); },
            scanNearbyLocs: async () => { d.scans++; d.scan(); return locs; },
            sendInteractLoc: async (x: number, z: number, id: number, option: number) => {
                clicks.push([x, z, id, option]);
                if (id === 1759 && !d.delay) player.worldZ += 6400;
                if (id === 1755) player.worldZ -= 6400;
                if (id === 2143 && d.armour-- <= 0) player.worldX = player.worldX === 2888 ? 2889 : 2888;
                if (id === 2631) { player.worldZ = 9690; d.exit(); }
                advance();
                return { ...ok, success: d.ack };
            },
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                clicks.push([x, z, id, pack[slot]!]);
                d.use();
                if (pack[slot] === 1591 && d.refusals-- <= 0) player.worldZ = 9689;
                advance();
                return { ...ok, success: d.ack };
            },
            sendInteractNpc: async (index: number, option: number) => {
                if (index !== jailer.index || option !== 2) throw new Error('Unexpected Jailer interaction.');
                attacks.push(d.tick);
                d.attack();
                return { ...ok, success: d.ack };
            },
            scanGroundItems: async () => {
                d.scan();
                if (!d.pile) return [];
                const here = d.pile === 1591 ? { x: 2933, z: 9693 } : { x: 2900, z: 9766 };
                return [{ id: d.pile, count: 1, ...here, reachable: true }];
            },
            sendPickup: async (x: number, z: number, id: number) => {
                pickups.push([x, z, id]);
                if (d.miss-- <= 0) pack.push(id);
                d.pile = 0;
                return { ...ok, success: d.ack };
            },
            sendTalkToNpc: async (index: number) => { talks.push(index); d.menu = 0; return ok; },
            clickDialogByText: async (pattern: RegExp) => {
                const choice = choices[d.menu]!;
                if (!pattern.test(choice)) throw new Error('Unexpected Velrak choice.');
                selected.push(choice);
                if (++d.menu === 2) { pack.push(1590); d.menu = -1; }
                return ok;
            },
        },
        bot: {
            walkTo: async (x: number, z: number, tolerance: number) => {
                walks.push([x, z, tolerance]);
                Object.assign(player, { worldX: x, worldZ: z });
                d.walk();
                advance();
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                Object.assign(player, { worldX: x, worldZ: z }); advance(); return ok;
            },
            activatePrayer: async () => { d.active = true; return ok; },
            eatFood: async ({ slot }: { slot: number }) => { pack.splice(slot, 1); player.hp += 12; return ok; },
            closeInterface: async () => { d.menu = -1; return ok; },
            openBank: async () => { d.open = true; return ok; },
            closeBank: async () => { d.open = false; return ok; },
            withdrawItem: async ({ id }: { id: number }) => {
                pack.push(...bank.splice(bank.indexOf(id), 1));
                advance();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, player, pack, bank, equipment, journal, d, attacks, pickups, clicks, selected, talks, walks, listeners, kill };
}
