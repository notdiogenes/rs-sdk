// Keep the bot socket as the ordering boundary for state and action results.
// Only a registered, authenticated in-process bot socket gets a mailbox.
export function localFrames() {
    const pending = new WeakMap<object, Map<number, object>>();
    let next = 0;
    function stage(socket: object, frame: object) {
        let queue = pending.get(socket);
        if (!queue) pending.set(socket, queue = new Map());
        if (queue.size >= 8) return; // Use ordinary JSON under backpressure.
        const id = ++next;
        queue.set(id, frame);
        return id;
    }
    function take(socket: object, id: number) {
        const queue = pending.get(socket);
        const frame = queue?.get(id);
        queue?.delete(id);
        return frame;
    }
    return { stage, take };
}
