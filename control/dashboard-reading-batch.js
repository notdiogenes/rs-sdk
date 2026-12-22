import { createHash } from 'node:crypto';

export function readingVersion(value) {
    return createHash('sha256').update(JSON.stringify(value ?? null)).digest('base64url').slice(0,22);
}

// Return unchanged names with their versions so callers can distinguish a
// missing account from an unchanged one. Errors are isolated per account.
export async function readingBatch(names, known, read) {
    const rows = Object.create(null);
    const versions = Object.create(null);
    await Promise.all(names.map(async name => {
        try {
            const row = await read(name);
            if (!row) return;
            const version = readingVersion(row);
            versions[name] = version;
            if (known[name] !== version) rows[name] = row;
        } catch {
            // No version means this account could not be observed this time.
        }
    }));
    return {rows, versions};
}
