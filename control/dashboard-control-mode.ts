import { Database } from 'bun:sqlite';

export type ControlMode = 'managed' | 'manual' | 'agent';

export function isControlMode(value: unknown): value is ControlMode {
    return value === 'managed' || value === 'manual' || value === 'agent';
}

export function dashboardControlModes(path: string) {
    const db = new Database(path, { create: true });
    db.transaction(() => {
        db.run('CREATE TABLE IF NOT EXISTS manual_control (bot TEXT PRIMARY KEY COLLATE NOCASE)');
        const columns = db.query<{ name: string }, []>('PRAGMA table_info(manual_control)').all();
        if (!columns.some(column => column.name === 'mode')) {
            db.run("ALTER TABLE manual_control ADD COLUMN mode TEXT NOT NULL DEFAULT 'manual' CHECK (mode IN ('manual', 'agent'))");
        }
        // Browser commands now use the managed path's automatic session detection.
        db.run("DELETE FROM manual_control WHERE mode = 'browser'");
    }).immediate();
    const read = db.query<{ mode: 'manual' | 'agent' }, [string]>('SELECT mode FROM manual_control WHERE bot = ?');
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
