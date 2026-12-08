import { writeSync } from 'node:fs';

const boundary = process.env.RS_MERLINS_BENCH_BOUNDARY;
const prefix = '[rs-activity-audit] ';

if (boundary) {
    const log = console.log.bind(console);
    console.log = (...args: unknown[]) => {
        const [line] = args;
        if (typeof line === 'string' && line.startsWith(prefix)) {
            const event = JSON.parse(line.slice(prefix.length));
            if (event.kind === 'check' && event.name === 'merlins-crystal-handoff' && event.step === boundary) {
                writeSync(1, line + '\n');
                process.exit(75);
            }
        }
        log(...args);
    };
}
