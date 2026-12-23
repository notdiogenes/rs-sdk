import { createHash } from 'node:crypto';

export function readingVersion(value) {
    return createHash('sha256').update(JSON.stringify(value ?? null)).digest('base64url').slice(0,22);
}

/**
 * Include versions for unchanged accounts so callers can distinguish them
 * from missing accounts. Errors are isolated per account.
 * @template {object} Row
 * @param {readonly string[]} names
 * @param {Readonly<Partial<Record<string, string>>>} known
 * @param {(name: string) => Promise<Row | null | undefined>} read
 * @returns {Promise<{rows: Partial<Record<string, Row>>, versions: Partial<Record<string, string>>}>}
 */
export async function readingBatch(names, known, read) {
    /** @type {Partial<Record<string, Row>>} */
    const rows = Object.create(null);
    /** @type {Partial<Record<string, string>>} */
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
