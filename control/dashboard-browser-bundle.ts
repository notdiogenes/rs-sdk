import { join } from 'node:path';
import { DEFAULT_RSA_EXPONENT, DEFAULT_RSA_MODULUS } from '../server/webclient/src/lite/net/login-config';

// Only bundle the checked-out client. Do not execute remotely supplied JS on the dashboard origin.
export function browserBundle(host = 'rs-sdk.maxbittker.com', secure = true) {
    const sources = new Map<string, Promise<string>>();
    async function build(file: string) {
        if (file === 'midi') return Buffer.from(await Bun.file(join(import.meta.dir,
            '../server/webclient/src/3rdparty/tinymidipcm/tinymidipcm.wasm')).arrayBuffer()).toString('base64');
        const worker = file === 'worker';
        if (!worker && file !== 'game') throw new Error('Unknown browser module.');
        const result = await Bun.build({
            entrypoints: [join(import.meta.dir, worker ? '../server/webclient/src/io/OnDemandWorker.ts' : 'fleet-browser-game.js')],
            target: 'browser', minify: true, drop: ['console'],
            define: {
                'process.env.ENABLE_BOT_SDK': '"true"', 'process.env.SECURE_ORIGIN': '"false"',
                'process.env.LOGIN_RSAE': JSON.stringify(DEFAULT_RSA_EXPONENT),
                'process.env.LOGIN_RSAN': JSON.stringify(DEFAULT_RSA_MODULUS),
                'process.env.BUILD_TIME': JSON.stringify('Fleet Desk'),
                'window.location.host': JSON.stringify(host),
                'window.location.protocol': JSON.stringify(secure ? 'https:' : 'http:'),
                'window.location.search': '""',
                'process.env.FLEET_WORKER_URL': JSON.stringify('/bots/activity?view=browser&file=worker'),
            },
        });
        if (!result.success) throw new Error('Cannot build the browser client.');
        return result.outputs[0]!.text();
    }
    return (file: string) => {
        if (!sources.has(file)) sources.set(file, build(file).catch(error => { sources.delete(file); throw error; }));
        return sources.get(file)!;
    };
}
