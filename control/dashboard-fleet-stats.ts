import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import type { FleetViewState } from '../sdk/fleet-telemetry';
import type { BankItem, BotWorldState, QuestJournal } from '../sdk/types';
import { supplyFinishItems, supplyFinishRules, type SupplyFinishType } from './dashboard-supply-finish';

export const fleetSkills = [
    ['Attack', 'Atk'], ['Strength', 'Str'], ['Defence', 'Def'], ['Hitpoints', 'HP'], ['Ranged', 'Rng'],
    ['Prayer', 'Pray'], ['Magic', 'Mag'], ['Cooking', 'Cook'], ['Woodcutting', 'WC'], ['Fletching', 'Fletch'],
    ['Fishing', 'Fish'], ['Firemaking', 'FM'], ['Crafting', 'Craft'], ['Smithing', 'Smith'], ['Mining', 'Mine'],
    ['Herblore', 'Herb'], ['Agility', 'Agi'], ['Thieving', 'Thief'], ['Runecraft', 'RC'], ['Slayer', 'Slay'],
] as const;

const minute = 60_000;
const carriedSupplyItems = [...new Set((Object.keys(supplyFinishRules) as SupplyFinishType[]).flatMap(supplyFinishItems))];
type SkillSnapshot = { at: number; combat: number | null; levels: Record<string, number>;
    experience?: Record<string, number>; carried?: Record<number, number> };
export type BankSnapshot = { at: number; stacks: number; coins: number; items?: BankItem[] };
export type GameQuestScore = { points: number; checkedAt: number; source: 'game' };
type JournalSnapshot = { at: number; progress: QuestJournal; score?: GameQuestScore };
type FleetStats = {
    skills: SkillSnapshot | null;
    bank: BankSnapshot | null;
    journal: JournalSnapshot | null;
    xpGained: number | null;
};

const nonnegativeInteger = (value: number | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function dashboardFleetStats(directory: string) {
    let database: Database | undefined;
    function store() {
        if (!database) {
            const db = new Database(join(directory, 'fleet-stats.sqlite'));
            db.run('PRAGMA busy_timeout = 1000');
            db.exec(`
                CREATE TABLE IF NOT EXISTS fleet_stats (bot TEXT PRIMARY KEY, skills TEXT, bank TEXT);
                CREATE TABLE IF NOT EXISTS fleet_journal (bot TEXT PRIMARY KEY, data TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS fleet_xp (
                    bot TEXT, minute INTEGER, at INTEGER, experience TEXT, PRIMARY KEY (bot, minute)
                );
            `);
            database = db;
        }
        return database;
    }

    function recordBank(bot: string, contents: BankItem[], at: number): void {
        const items = contents.filter(item => nonnegativeInteger(item.count) && item.count > 0)
            .map(({ slot, id, name, count }) => ({ slot, id, name, count }));
        const coins = items.filter(item => item.id === 995).reduce((sum, item) => sum + item.count, 0);
        const bank: BankSnapshot = { at, stacks: items.length, coins, items };
        store().query(`INSERT INTO fleet_stats (bot, bank) VALUES (?, ?)
            ON CONFLICT (bot) DO UPDATE SET bank = excluded.bank
            WHERE fleet_stats.bank IS NULL OR json_extract(fleet_stats.bank, '$.at') <= ?`)
            .run(bot, JSON.stringify(bank), at);
    }

    function bankOverview() {
        return store().query(`SELECT bot AS name, json_extract(bank, '$.at') AS at,
            json_extract(bank, '$.stacks') AS stacks, json_extract(bank, '$.coins') AS coins
            FROM fleet_stats WHERE bank IS NOT NULL`).all() as (Omit<BankSnapshot, 'items'> & { name: string })[];
    }

    function observe(bot: string, state?: FleetViewState & { bank?: BotWorldState['bank'] }, at = Date.now()): FleetStats {
        const db = store();
        // Legacy clients report the bank only in world state while it is open.
        if (state?.player && state.bank?.isOpen && Array.isArray(state.bank.items)) recordBank(bot, state.bank.items, at);
        const prior = db.query(`SELECT skills, bank, (SELECT data FROM fleet_journal WHERE bot = ?1) AS journal
            FROM (SELECT 1) LEFT JOIN fleet_stats ON bot = ?1`)
            .get(bot) as { skills: string | null; bank: string | null; journal: string | null };
        let skills: SkillSnapshot | null = prior.skills ? JSON.parse(prior.skills) : null;
        const bank: BankSnapshot | null = prior.bank ? JSON.parse(prior.bank) : null;
        let journal: JournalSnapshot | null = prior.journal ? JSON.parse(prior.journal) : null;
        let xpGained: number | null = null;
        const player = state?.player;
        if (!state || !player) return { skills, bank, journal, xpGained };

        const levels: Record<string, number> = {};
        const experience: Record<string, number> = {};
        for (const [name] of fleetSkills) {
            const skill = state.skills?.find(entry => entry.name.toLowerCase() === name.toLowerCase());
            if (!skill) continue;
            if (nonnegativeInteger(skill.baseLevel) && skill.baseLevel > 0) levels[name] = skill.baseLevel;
            if (nonnegativeInteger(skill.experience)) experience[name] = skill.experience;
        }
        const observedProgress = state.questJournal && Object.entries(state.questJournal)
            .filter(([id, status]) => /^\d{1,5}$/.test(id) &&
                (status === 'not-started' || status === 'in-progress' || status === 'complete'));
        db.transaction(() => {
            if (observedProgress?.length && (!journal || at >= journal.at)) {
                const score = nonnegativeInteger(state.questPoints)
                    ? { points: state.questPoints, checkedAt: at, source: 'game' as const }
                    : journal?.score;
                // A partial frame may omit completed quests. Explicit new entries always win.
                const completed = Object.entries(journal?.progress ?? {}).filter(([, status]) => status === 'complete');
                journal = { at, progress: Object.fromEntries([...completed, ...observedProgress]), score };
                db.query('INSERT OR REPLACE INTO fleet_journal (bot, data) VALUES (?, ?)').run(bot, JSON.stringify(journal));
            }
            if (Object.keys(levels).length) {
                const combat = nonnegativeInteger(player.combatLevel) ? player.combatLevel : null;
                const carried = Array.isArray(state.inventory) ? Object.fromEntries(carriedSupplyItems.map(id =>
                    [id, state.inventory.filter(item => item.id === id).reduce((n, item) => n + item.count, 0)])) : undefined;
                skills = { at, combat, levels, experience, carried };
                db.query(`INSERT INTO fleet_stats (bot, skills) VALUES (?, ?)
                    ON CONFLICT (bot) DO UPDATE SET skills = excluded.skills`).run(bot, JSON.stringify(skills));
            }
            if (!Object.keys(experience).length) return;
            const cutoff = at - 60 * minute;
            db.query('DELETE FROM fleet_xp WHERE bot = ? AND at < ?').run(bot, cutoff);
            const baseline = db.query('SELECT experience FROM fleet_xp WHERE bot = ? AND at <= ? ORDER BY minute LIMIT 1')
                .get(bot, at - minute) as { experience: string } | null;
            db.query('INSERT OR IGNORE INTO fleet_xp (bot, minute, at, experience) VALUES (?, ?, ?, ?)')
                .run(bot, Math.floor(at / minute), at, JSON.stringify(experience));
            if (!baseline) return;
            const previous: Record<string, number> = JSON.parse(baseline.experience);
            // Older samples have no Slayer XP. Compare the skills recorded at both ends of that window.
            const changes = Object.entries(experience)
                .filter(([name]) => name !== 'Slayer' || Object.hasOwn(previous, name))
                .map(([name, xp]) => xp - (previous[name] ?? NaN));
            if (changes.length === Object.keys(previous).length && changes.every(change => change >= 0)) {
                xpGained = changes.reduce((sum, change) => sum + change, 0);
            }
        })();
        return { skills, bank, journal, xpGained };
    };
    return Object.assign(observe, { recordBank, bankOverview });
}
