import fs from 'node:fs';
import './pack.js';

const out = 'castle/out/engine';
fs.rmSync(out + '/LoginThread.js', { force: true });
for (const dir of ['client', 'view', 'data/raw', 'data/config', '../content/maps']) fs.mkdirSync(out + '/' + dir, { recursive: true });
fs.copyFileSync('data/raw/wordenc', out + '/data/raw/wordenc');
for (const file of ['private.pem', 'public.pem']) fs.copyFileSync('data/config/' + file, out + '/data/config/' + file);
for (const name of ['multiway', 'free2play']) {
    const file = '../content/maps/' + name + '.csv';
    fs.writeFileSync(out + '/' + file, fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => /^\d_(37_148|37_48|38_48)_/.test(l)).join('\n'));
}
const html = fs.readFileSync('view/client.ejs', 'utf8').replace('2004Scape Game', 'Castle Wars')
    .replace(/ *<a .*href="(?:\/mapview\/|\/hiscores|https:).*\n/g, '').replace('Hide controls</a> |', 'Hide controls</a>');
fs.writeFileSync(out + '/view/client.ejs', html);
for (const file of ['client.js', 'ondemandworker.js']) {
    fs.copyFileSync('../webclient/out/castle/' + file, out + '/client/' + file);
}
const js = fs.readFileSync(out + '/client/client.js', 'utf8');
for (const symbol of ['getBotState', 'getNearbyNpcs', 'BotOverlay', 'marketSearchInput', 'autoLogin', 'SCC1_Florestan', 'Existing User', 'New User']) {
    if (js.includes(symbol)) throw Error('Unexpected client feature ' + symbol);
}
fs.copyFileSync('src/3rdparty/bzip2-wasm/bzip2-1.0.8/bzip2.wasm', out + '/bzip2.wasm');
fs.copyFileSync('LICENSE', out + '/LICENSE');
const build = await Bun.build({
    target: 'bun', outdir: out,
    entrypoints: ['castle/app.ts', 'src/engine/OnDemandThread.ts'],
    naming: '[name].js',
    define: { 'process.env.CASTLE_ONLY': '"true"' },
    plugins: [{
        name: 'castle-workers',
        setup(builder) {
            builder.onLoad({ filter: /\/engine\/(World|OnDemand)\.ts$/ }, async ({ path }) => ({
                contents: (await Bun.file(path).text())
                    .replace('./OnDemandThread.ts', './OnDemandThread.js'),
                loader: 'ts'
            }));
        }
    }]
});
if (!build.success) throw new AggregateError(build.logs);
fs.writeFileSync(out + '/start.ts', `Object.assign(process.env, { NODE_DEBUG: 'false', BUILD_LIVE_RELOAD: 'false', NODE_PROFILE: 'castle', NODE_XPRATE: '0', NODE_SLAYER_XPRATE: '0', GE_ENABLED: 'false', WORLD_FEED: 'false' });
await import('./app.js');\n`);
