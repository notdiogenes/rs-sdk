import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { SaveConfig } from '../../../sdk/test/utils/save-generator';

const [candidate, save, config] = process.argv.slice(2);
if (!candidate || !save || !config) {
    throw new Error('Expected candidate checkout, output save path, and fixture config path');
}
const { createSaveData } = await import(join(candidate, 'sdk/test/utils/save-generator.ts')) as
    typeof import('../../../sdk/test/utils/save-generator');
const fixture: SaveConfig = JSON.parse(readFileSync(config, 'utf8'));
mkdirSync(dirname(save), { recursive: true });
writeFileSync(save, createSaveData(fixture), { flag: 'wx' });
