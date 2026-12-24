import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import { dashboardFleetStats } from './dashboard-fleet-stats';

test('records Slayer levels and preserves XP comparisons with pre-Slayer samples', () => {
    const path = mkdtempSync(join(tmpdir(), 'fleet-slayer-'));
    try {
        const observe = dashboardFleetStats(path);
        const attack = { name: 'Attack', level: 12, baseLevel: 12, experience: 1_500 };
        const slayer = { name: 'Slayer', level: 2, baseLevel: 3, experience: 200 };
        const sample = (skills: BotWorldState['skills']) => ({ player: { combatLevel: 12 }, skills }) as BotWorldState;
        const minute = 60_000;
        observe('Scout', sample([attack]), 1_000);
        expect(observe('Scout').skills?.levels).toEqual({ Attack: 12 });

        const nextAttack = { ...attack, experience: 1_620 };
        const state = sample([nextAttack, slayer]);
        state.inventory = [
            { slot: 1, name: 'Shark', id: 385, count: 1 },
            { slot: 2, name: 'Yew longbow', id: 855, count: 1 },
            { slot: 3, name: 'Yew longbow', id: 855, count: 1 },
            { slot: 4, name: 'Nature rune', id: 561, count: 60 },
            { slot: 5, name: 'Yew longbow (u)', id: 66, count: 1 },
        ] as BotWorldState['inventory'];
        const current = observe('Scout', state, minute + 1_000);
        expect(current.skills?.experience).toEqual({ Attack: 1_620, Slayer: 200 });
        expect(current.skills?.carried).toEqual({ 385: 1, 1436: 0, 855: 2, 561: 60 });
        expect(current.skills?.levels).toEqual({ Attack: 12, Slayer: 3 });
        expect(current.xpGained).toBe(120);
        expect(observe('Scout').skills).toEqual(current.skills);

        const later = observe('Scout', sample([{ ...nextAttack, experience: 1_650 }, { ...slayer, experience: 210 }]), 61 * minute + 1_000);
        expect(later.xpGained).toBe(40);
    } finally {
        rmSync(path, { recursive: true, force: true });
    }
});

test('bank snapshots preserve game slots and survive closing the bank', () => {
    const path = mkdtempSync(join(tmpdir(), 'fleet-bank-'));
    try {
        const observe = dashboardFleetStats(path);
        const items = [
            { slot: 0, id: 995, name: 'Coins', count: 276083 },
            { slot: 8, id: 560, name: 'Death rune', count: 12 },
            { slot: 575, id: 1277, name: 'Bronze sword', count: 1 },
        ];
        const sample = { player: { combatLevel: 59 }, skills: [], bank: { isOpen: true, items } } as unknown as BotWorldState;
        const expected = { at: 8000, stacks: 3, coins: 276083, items };
        expect(observe('Scout', sample, 8000).bank).toEqual(expected);
        expect(observe('Scout', { ...sample, bank: { isOpen: false, items: [], noteMode: false } }, 9000).bank).toEqual(expected);
        expect(observe('Scout', { ...sample, bank: { ...sample.bank, items: [] } }, 7000).bank).toEqual(expected);
        expect(observe('Scout').bank).toEqual(expected);
        expect(observe('Scout', { ...sample, bank: { ...sample.bank, items: [] } }, 10000).bank).toEqual({
            at: 10000, stacks: 0, coins: 0, items: [],
        });
    } finally {
        rmSync(path, { recursive: true, force: true });
    }
});

test('older balance-only snapshots remain readable', () => {
    const path = mkdtempSync(join(tmpdir(), 'fleet-bank-legacy-'));
    try {
        const observe = dashboardFleetStats(path);
        expect(observe('Scout').bank).toBeNull();
        const legacy = { at: 1000, coins: 42, stacks: 3 };
        const db = new Database(join(path, 'fleet-stats.sqlite'));
        try {
            db.query('INSERT INTO fleet_stats (bot, bank) VALUES (?, ?)').run('Scout', JSON.stringify(legacy));
        } finally {
            db.close();
        }
        expect(observe('Scout').bank).toEqual(legacy);
    } finally {
        rmSync(path, { recursive: true, force: true });
    }
});
