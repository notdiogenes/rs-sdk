// Keep the Fleet world and its sockets between fights. World resets nextTick
// on wake so elapsed idle time never becomes a burst of combat ticks.
export function arenaClock() {
    let resume: (() => void) | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;

    function wake() {
        if (!resume) return;
        clearInterval(timer);
        const next = resume;
        resume = undefined;
        // Finish the incoming request (including login) before running the world.
        setImmediate(next);
    }

    function park(next: () => void, heartbeat?: () => boolean, interval = 5000) {
        if (resume) throw Error('Arena clock already parked');
        resume = next;
        if (heartbeat) {
            timer = setInterval(() => {
                if (!heartbeat()) clearInterval(timer);
            }, interval);
        }
    }
    return { park, wake };
}
