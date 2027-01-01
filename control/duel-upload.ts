import { duelCapture, maxParts, partBytes, type Duel } from './duel-capture';

export async function uploadDuel(fight: Duel, send: (url: string, init: RequestInit) => Promise<Response> = fetch) {
    const operation = fight.wilderness ? 'wilderness' : 'duel';
    const stream = new Blob([JSON.stringify(fight)]).stream().pipeThrough(new CompressionStream('gzip'));
    const data = await new Response(stream).arrayBuffer();
    const count = Math.ceil(data.byteLength / partBytes);
    if (count > maxParts) throw Error('Fight too large');
    for (let part = 0; part < count; part++) {
        const url = '/bots/activity?view=pvp&op=' + operation + '&id=' + fight.id + '&part=' + part + '&count=' + count;
        const response = await send(url, {
            method: 'POST', redirect: 'error', credentials: 'same-origin', cache: 'no-store',
            headers: { 'Content-Type': 'application/octet-stream', 'X-Fleet-Action': 'pvp' },
            signal: AbortSignal.timeout(15000), body: data.slice(part * partBytes, (part + 1) * partBytes)
        });
        if (response.status === 200 && (await response.json()).saved === true) return;
        if (response.status !== 202) throw Error('Fight upload failed');
    }
    throw Error('Missing archive receipt');
}

// Keep a durable outbox until Fleet Desk acknowledges the ID, including across reloads.
async function outbox() {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('fleet-duel-outbox', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('duels', { keyPath: 'id' });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
    return <T>(run: (store: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
        const tx = db.transaction('duels', 'readwrite');
        const request = run(tx.objectStore('duels'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
    });
}

export function browserDuels(player: string, revision: string) {
    const label = document.getElementById('duel-save');
    const status = (message: string) => { if (label) label.textContent = message; };
    const storage = outbox().catch(() => undefined);
    const pending = new Map<string, Duel>();
    let busy = false;
    async function flush() {
        if (busy) return;
        busy = true;
        try {
            const db = await storage;
            for (const [id, fight] of pending) {
                try {
                    await uploadDuel(fight);
                    await db?.(s => s.delete(id));
                    pending.delete(id);
                    status((fight.wilderness ? 'Wilderness fight saved · ' : 'In-game duel saved · ') + fight.opponent);
                } catch { /* Keep queued and retry independently of any new fight. */ }
            }
            if (pending.size) status(pending.size + ' fight(s) awaiting upload · Retrying');
        } finally { busy = false; }
    }
    void storage.then(async db => {
        if (!db) return;
        for (const fight of await db(s => s.getAll()) as Duel[]) {
            if (fight.player === player) pending.set(fight.id, fight);
        }
        void flush();
    }).catch(() => status('Could not read queued fights'));
    window.setInterval(() => { if (pending.size) void flush(); }, 15000);
    const recorder = duelCapture(player, revision, fight => {
        status(fight.wilderness ? 'Saving Wilderness fight…' : 'Saving in-game duel…');
        void storage.then(async db => {
            try { await db?.(s => s.put(fight)); }
            catch { status('Local storage unavailable · Uploading'); }
            pending.set(fight.id, fight);
            void flush();
        });
    }, status);
    window.addEventListener('pagehide', () => recorder.result('disconnect'));
    return recorder;
}
