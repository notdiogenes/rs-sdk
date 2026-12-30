// This module runs in the Arena page and its map worker.
const endpoint = new URL(import.meta.url).pathname === '/pvp' ? '/pvp?arena=guest&op=' : '/bots/activity?view=pvp&op=';
const options = { cache: 'no-store', credentials: 'same-origin', redirect: 'error' };
const action = { 'X-Fleet-Action': 'pvp' };
export function arenaFetch(input, init) {
    const url = new URL(input, location.href);
    const part = url.pathname.slice(1);
    if (part === 'state') return fetch(endpoint + part, options);
    if (['fight', 'reset', 'restart'].includes(part))
        return fetch(endpoint + part + '&' + url.searchParams, { ...options, method: 'POST', headers: action });
    if (part.endsWith('tinymidipcm.wasm')) return fetch(endpoint + 'midi', options);
    return fetch(endpoint + 'asset&asset=' + encodeURIComponent(part), options);
}

export class ArenaSocket extends EventTarget {
    static OPEN = 1;
    readyState = 0;
    bufferedAmount = 0;
    pending = Promise.resolve();
    assets = [];
    constructor(url) {
        super();
        this.url = url;
        this.pageHide = () => this.close();
        if (typeof window !== 'undefined') window.addEventListener('pagehide', this.pageHide);
        this.connect().catch(() => {
            if (this.readyState === 0) this.dispatchEvent(new Event('error'));
            this.close();
        });
    }
    async request(op, body) {
        const headers = this.id ? { ...action, 'X-Pvp-Channel': this.id } : action;
        const result = await fetch(endpoint + op, { ...options, method: 'POST', headers, body, keepalive: op === 'close', signal: AbortSignal.timeout(14000) });
        if (!result.ok) throw Error('Arena disconnected');
        if (op !== 'read' && op !== 'open') await result.arrayBuffer();
        return result;
    }
    async connect() {
        this.id = (await (await this.request('open')).json()).id;
        if (this.readyState === 3) return this.request('close');
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
        while (this.readyState === 1) {
            const bytes = await (await this.request('read')).arrayBuffer();
            const frames = new DataView(bytes);
            for (let i = 0; i < bytes.byteLength;) {
                const length = frames.getUint32(i);
                i += 4;
                this.onmessage?.({ data: bytes.slice(i, i + length) });
                i += length;
            }
        }
    }
    send(data) {
        this.bufferedAmount += data.byteLength;
        // Only the dedicated asset worker emits fixed four-byte file requests.
        const batch = typeof window === 'undefined' && data.byteLength === 4;
        if (batch) {
            this.assets.push(data);
            if (this.assets.length > 1) return;
        }
        this.pending = this.pending.then(async () => {
            if (this.readyState !== 1) return;
            if (batch) {
                await new Promise(resolve => setTimeout(resolve, 2));
                const requests = this.assets.splice(0);
                const bytes = new Uint8Array(requests.length * 4);
                requests.forEach((part, i) => bytes.set(part, i * 4));
                await this.request('assets', bytes);
                this.bufferedAmount -= bytes.byteLength;
            } else {
                await this.request('send', data);
                this.bufferedAmount -= data.byteLength;
            }
        }).catch(() => this.close());
    }
    close() {
        if (this.readyState === 3) return;
        this.readyState = 3;
        if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.pageHide);
        if (this.id) this.request('close').catch(() => {});
        this.onclose?.(new Event('close'));
    }
}
