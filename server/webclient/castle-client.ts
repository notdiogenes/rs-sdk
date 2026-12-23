import type { BunPlugin } from 'bun';

// Restrict this transformation to the dedicated build. Fail on upstream
// boundary changes instead of silently shipping the full client.
export const castleClient: BunPlugin = {
    name: 'castle-client',
    setup(builder) {
        // Both the main game and the cache worker connect through the same
        // directory as the client page. Keep the existing root URL usable.
        builder.onLoad({ filter: /\/io\/OnDemand\.ts$/ }, async ({ path }) => {
            const code = await Bun.file(path).text();
            if (!code.includes('host: window.location.host,')) throw Error('Cache socket target changed');
            return { contents: code.replace('host: window.location.host,', "host: window.location.host + new URL('.', location.href).pathname,"), loader: 'ts' };
        });
        builder.onLoad({ filter: /\/client\/Client\.ts$/ }, async ({ path }) => {
            let code = await Bun.file(path).text();
            if (!code.includes('openSocket(window.location.host,') || !code.includes("downloadUrl('/crc')") || !code.includes('downloadUrl(`/${filename}')) {
                throw Error('Game socket or cache path changed');
            }
            code = code.replace('openSocket(window.location.host,', "openSocket(window.location.host + new URL('.', location.href).pathname,")
                .replace("downloadUrl('/crc')", "downloadUrl('./crc')")
                .replace('downloadUrl(`/${filename}', 'downloadUrl(`./${filename}');
            function cut(start: string, end: string, replacement = '') {
                const a = code.indexOf(start);
                const b = code.indexOf(end, a + start.length);
                if (a < 0 || b < 0) throw Error('Client boundary changed: ' + start);
                code = code.slice(0, a) + replacement + code.slice(b);
            }
            cut('import { stopMidi, setMidiVolume, playMidi }', '\n', 'const stopMidi = () => {}, setMidiVolume = () => {}, playMidi = () => {};');
            cut('import { MarketSearchInput', '\n');
            cut('private readonly marketSearchInput', 'private readonly searchParams');
            code = code.replace(/^.*(?:this\.marketSearchInput|this\.handleMarketComponent).*$/gm, '')
                .replace(/const searchResult = child\.clientCode >= RESULT_ICON.*;/, 'const searchResult = false;');
            cut('// === BOT SDK PUBLIC METHODS', 'static setLowMem()');
            cut('// Auto-login from URL params', 'await this.prepareTitle()');
            cut('// Initialize Bot SDK overlay', 'for (let i = 0; i < 5;');
            cut('// Log packet data before sending', 'this.stream.write(');
            cut('getBotState(): any {', '\n}');
            cut('const modelCount2 =', "await this.drawProgress('Unpacking media'");
            cut('this.onDemand.request(3, this.onDemand.getMapFile(47, 48, 0))', 'const mapPrefetch =', `
                for (const [x, z] of [[38, 48], [37, 48], [37, 148]]) {
                    this.onDemand.request(3, this.onDemand.getMapFile(x, z, 0));
                    this.onDemand.request(3, this.onDemand.getMapFile(x, z, 1));
                }
                `);
            code = code.replace(/^import .* from '#\/bot\/.*$/gm, '')
                .replace(/^.*(?:const BotOverlay =|private botOverlay:|private botAutoLoginAttempted:|invalidateDialogPage\(this\)|getDialogPageId\(this\)).*$/gm, '')
                .replace(/if \(this\.botOverlay\) \{[^}]+\}/g, '');
            return { contents: code, loader: 'ts' };
        });
    }
};
