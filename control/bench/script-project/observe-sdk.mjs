// Local bench preload, installed before fault injection and only for the controller.
// Keep a first-use journal so planned restarts retain calls made before termination.
// Never record arguments, return values, account identifiers or world state.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = process.env.RS_BENCH_SDK_TRACE;
if (!output) throw Error('Missing bench trace destination');
for (const [file, name] of [['sdk/index.ts', 'BotSDK'], ['sdk/actions.ts', 'BotActions']]) {
    const prototype = (await import(resolve(file)))[name].prototype;
    for (const method of Object.getOwnPropertyNames(prototype)) {
        const descriptor = Object.getOwnPropertyDescriptor(prototype, method);
        if (method === 'constructor' || typeof descriptor.value !== 'function') continue;
        const original = descriptor.value;
        let seen = false;
        Object.defineProperty(prototype, method, { ...descriptor, value: function (...args) {
            if (!seen) {
                appendFileSync(output, file + '#' + name + '.' + method + '\n');
                seen = true;
            }
            return Reflect.apply(original, this, args);
        } });
    }
}
appendFileSync(output, 'ready\n');
