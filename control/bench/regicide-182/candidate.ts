import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const candidate = process.env.REGICIDE_BENCH_CANDIDATE ?? resolve(import.meta.dir, '../../..');

export function candidateModule<T>(path: string): Promise<T> {
    return import(pathToFileURL(resolve(candidate, path)).href);
}
