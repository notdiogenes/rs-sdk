// Local simulation utilities. RNG mixing adapted from rs-stun-toolkit simseed.ts (see LICENSE).
export function mix(seed: number, tick: number) {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ tick;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
}

export function randomStream(seed: number) {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Capture unconsumed bytes AFTER sending the tick. A delayed input is already
// buffered, so only a new frame (the next Lite flush) releases that participant.
export function barrier(clients: Iterable<{ available: number; state: number }>) {
    const waiting = Array.from(clients, socket => ({ socket, bytes: socket.available }));
    return () => waiting.every(({ socket, bytes }) => socket.state !== 1 || socket.available > bytes);
}
