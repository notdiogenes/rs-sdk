// Generate an initial bot-scoped grant without storing or printing the key.
// The caller supplies only the hash of its complete Bearer header value.
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { validateAccess } from './sdk-service';
import { botCredentials } from './hosted-bot';

const [bot, sha256, ...methods] = process.argv.slice(2);
if (!bot || !sha256 || !methods.length) {
    throw Error('Usage: bun control/configure-sdk.ts BOT HEADER_SHA256 METHOD [METHOD ...]');
}
const config = validateAccess({ sha256, grants: [{ bot, methods }] });
await botCredentials(bot, join(import.meta.dir, '..', 'bots', bot));
const dir = process.env.RS_CONTROL_CONFIG_DIR ?? join(homedir(), '.config', 'rs-sdk-control');
await mkdir(dir, { recursive: true, mode: 0o700 });
await writeFile(join(dir, 'sdk-access.json'), JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
console.log('Created sdk-access.json. Restart the control API to activate this grant.');
