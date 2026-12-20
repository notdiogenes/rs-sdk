import { Database } from 'bun:sqlite';

export type ControlMode = 'managed' | 'manual' | 'agent' | 'browser';

export function isControlMode(value: unknown): value is ControlMode {
    return value === 'managed' || value === 'manual' || value === 'agent' || value === 'browser';
}

export function dashboardControlModes(path: string) {
    const db = new Database(path, { create: true });
    db.transaction(() => {
        // SQLite cannot extend the old CHECK constraint with ALTER COLUMN.
        const table = db.query<{ sql: string }, []>("SELECT sql FROM sqlite_master WHERE type='table' AND name='manual_control'").get();
        if (table?.sql.includes("'browser'")) return;
        if (table) db.run('ALTER TABLE manual_control RENAME TO old_manual_control');
        db.run(`CREATE TABLE manual_control (bot TEXT PRIMARY KEY COLLATE NOCASE,
            mode TEXT NOT NULL DEFAULT 'manual' CHECK (mode IN ('manual', 'agent', 'browser')))`);
        if (table) {
            const columns = db.query<{ name: string }, []>('PRAGMA table_info(old_manual_control)').all();
            const mode = columns.some(column => column.name === 'mode') ? 'mode' : "'manual'";
            db.run(`INSERT INTO manual_control SELECT bot, ${mode} FROM old_manual_control`);
            db.run('DROP TABLE old_manual_control');
        }
    }).immediate();
    const read = db.query<{ mode: ControlMode }, [string]>('SELECT mode FROM manual_control WHERE bot = ?');
    const write = db.query('INSERT INTO manual_control (bot, mode) VALUES (?, ?) ON CONFLICT(bot) DO UPDATE SET mode = excluded.mode');
    const remove = db.query('DELETE FROM manual_control WHERE bot = ?');
    return {
        current: (bot: string): ControlMode => read.get(bot)?.mode ?? 'managed',
        set(bot: string, mode: ControlMode) {
            if (mode === 'managed') remove.run(bot);
            else write.run(bot, mode);
        },
        close: () => db.close(),
    };
}
