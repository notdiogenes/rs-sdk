import { Database } from 'bun:sqlite';
import { inBounds } from '../sdk/navgrid/format';
import { travelTileProblem } from './dashboard-travel-route';

export function mapBookmarks(path: string) {
    let db: Database | undefined;
    function store() {
        if (!db) {
            const connection = new Database(path);
            connection.run(`CREATE TABLE IF NOT EXISTS bookmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                x INTEGER NOT NULL, z INTEGER NOT NULL, level INTEGER NOT NULL,
                UNIQUE(x, z, level)
            )`);
            db = connection;
        }
        return db;
    }

    return async (request: Request, session: string, directory: string) => {
        const headers = { 'Cache-Control': 'no-store', 'Set-Cookie': session };
        const error = (error: string, status = 400) => Response.json({ error }, { headers, status });
        if (request.method === 'POST') {
            if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
                return error('Send bookmark changes as JSON.', 415);
            }
            const data = await request.json().catch(() => null);
            if (!data || !['add', 'rename', 'remove'].includes(data.action)) return error('Invalid bookmark action.');
            const { action, id, previous, x, z, level } = data;
            const name = typeof data.name === 'string' ? data.name.trim() : '';
            if (action !== 'remove' && (!name || name.length > 64 || /[\u0000-\u001f\u007f]/.test(name))) {
                return error('Use a bookmark name of 1–64 characters.');
            }
            if (action === 'add') {
                if (![x, z, level].every(Number.isSafeInteger) || !inBounds(x, z, level)) return error('Invalid map coordinates or floor.');
                const problem = await travelTileProblem({ x, z, level }, directory, request.signal);
                if (problem) return error(problem);
                const added = store().query('INSERT OR IGNORE INTO bookmarks(name, x, z, level) VALUES (?, ?, ?, ?)')
                    .run(name, x, z, level);
                if (!added.changes) return error('That name or location is already bookmarked.', 409);
            } else {
                if (!Number.isSafeInteger(id) || typeof previous !== 'string') return error('Choose a bookmark.');
                // Another tab may have edited the same entry since the list was opened.
                const changed = action === 'remove'
                    ? store().query('DELETE FROM bookmarks WHERE id = ? AND name = ? COLLATE BINARY').run(id, previous)
                    : store().query('UPDATE OR IGNORE bookmarks SET name = ? WHERE id = ? AND name = ? COLLATE BINARY')
                        .run(name, id, previous);
                if (!changed.changes) return error('The bookmark changed or that name is taken. Reopen Bookmarks to refresh.', 409);
            }
        } else if (request.method !== 'GET') {
            return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
        }
        const bookmarks = store().query('SELECT id, name, x, z, level FROM bookmarks ORDER BY name').all();
        return Response.json({ bookmarks }, { headers });
    };
}
