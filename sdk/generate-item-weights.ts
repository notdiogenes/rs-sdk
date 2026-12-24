// Generate only the mass metadata needed by the SDK from the server's object
// definitions. Fleet task snapshots do not contain the raw object configs.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const content = new URL('../server/content/', import.meta.url).pathname;
const weights = new Map<string, number>();
function scan(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const file = join(dir, entry.name);
        if (entry.isDirectory()) { scan(file); continue; }
        if (!entry.name.endsWith('.obj')) continue;
        let name: string | undefined, grams = 0, stackable = false;
        const finish = () => {
            if (!name) return;
            if (weights.has(name)) throw new Error(`Duplicate object config: ${name}`);
            // Player.calculateRunWeight excludes every stackable, even if
            // its object definition has a nonzero weight.
            weights.set(name, stackable ? 0 : Math.trunc(grams));
        };
        for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
            if (line.startsWith('[') && line.endsWith(']')) {
                finish(); name = line.slice(1, -1); grams = 0; stackable = false;
            } else if (line === 'stackable=yes') stackable = true;
            else if (line.startsWith('weight=')) {
                const match = /^weight=(-?\d+(?:\.\d+)?)(kg|oz|lb|g)$/.exec(line);
                if (!match) throw new Error(`Invalid object weight in ${file}: ${line}`);
                const factors = { kg: 1000, oz: 28.3495, lb: 453.592, g: 1 };
                grams = Number(match[1]) * factors[match[2] as keyof typeof factors];
                if (grams < -32768 || grams > 32767) throw new Error(`Out-of-range weight: ${line}`);
            }
        }
        finish();
    }
}
scan(join(content, 'scripts'));
const output: (number | null)[] = [];
for (const line of readFileSync(join(content, 'pack/obj.pack'), 'utf8').split(/\r?\n/)) {
    const match = /^(\d+)=(.+)$/.exec(line);
    if (!match) continue;
    const id = Number(match[1]), name = match[2]!;
    // Generated certificates are stackable (ObjType.genCert). An object
    // without a definition is unknown, NOT a zero-mass item.
    output[id] = name.startsWith('cert_') ? 0 : weights.get(name) ?? null;
}
const json = JSON.stringify(output) + '\n';
const destination = new URL('./item-weights.json', import.meta.url);
if (process.argv.includes('--check')) {
    if (readFileSync(destination, 'utf8') !== json) throw new Error('Regenerate SDK item weights.');
} else writeFileSync(destination, json);
