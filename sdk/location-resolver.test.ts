import { expect, test } from 'bun:test';
import { createLocationResolver, resolveLocation } from './location-resolver';

const tile = (x: number, z: number, level = 0) => ({ x, z, level });
const west = tile(3185, 3436);
const bookmark = { ...west, name: 'My bank' };

test('bookmarks override only their exact tile and plane, retaining the searchable place and region', () => {
    const { resolve } = createLocationResolver({ bookmarks: [bookmark] });
    const place = resolve(west);
    expect(place).toMatchObject({ label: 'My bank', group: 'Varrock', kind: 'bookmark', coordinates: '3185, 3436 · Floor 0' });
    expect(place.search).toContain('Varrock West Bank');
    expect(resolve(tile(3185, 3440)).label).toBe('Varrock West Bank');
    expect(resolve(tile(3185, 3436, 1))).toMatchObject({ group: 'Varrock · Floor 1', kind: 'region' });
    expect(resolveLocation(west).kind).toBe('area');
});

test('building boundaries include corners and preserve cutouts and nested areas', () => {
    for (const p of [tile(3180, 3433), tile(3190, 3447)]) expect(resolveLocation(p).label).toBe('Varrock West Bank');
    expect(resolveLocation(tile(2615, 3335)).kind).toBe('nearby');
    expect(resolveLocation(tile(2614, 3335)).label).toBe('Ardougne North Bank');
    expect(resolveLocation(tile(2586, 3420)).label).toBe('Fishing Guild Bank');
    expect(resolveLocation(tile(2611, 3414)).label).toBe('Fishing Guild');
    expect(resolveLocation(tile(3209, 3215, 2)).label).toBe('Lumbridge Castle');
    expect(resolveLocation(tile(3041, 9736)).label).toBe('Mining Guild');
    expect(resolveLocation(tile(2900, 4820)).label).toBe('Rune Essence Mine');
});

test('proximity measures tile steps from edges, caps distance, and never crosses floors', () => {
    expect(resolveLocation(tile(3185, 3459)).label).toBe('12 tiles north of Varrock West Bank');
    expect(resolveLocation(tile(3179, 3432)).label).toBe('1 tile southwest of Varrock West Bank');
    expect(resolveLocation(tile(3185, 3460)).kind).toBe('region');
    const { resolve } = createLocationResolver({ landmarks: [{ ...tile(100, 100, 2), name: 'Tower' }] });
    expect(resolve(tile(105, 95, 2)).label).toBe('5 tiles southeast of Tower');
    expect(resolve(tile(105, 95, 1)).kind).toBe('coordinates');
    expect(resolve(tile(113, 100, 2)).kind).toBe('coordinates');
});

test('districts and underground positions stay distinct from surface destinations', () => {
    expect(resolveLocation(tile(3164, 3380)).label).toBe('Southwest Varrock');
    expect(resolveLocation(tile(2739, 9506))).toMatchObject({
        label: 'Brimhaven Dungeon', group: 'Brimhaven Dungeon · Underground', coordinates: '2739, 9506 · Underground · Floor 0',
    });
    expect(resolveLocation(tile(2739, 3106)).label).not.toContain('Brimhaven Dungeon');
});

test('route endpoints resolve independently of the current position, with explicit missing data', () => {
    const { journey, resolve } = createLocationResolver({ bookmarks: [bookmark] });
    const unknown = tile(712, 1201, 1);
    expect(resolve(unknown)).toMatchObject({ kind: 'coordinates', label: '712, 1201 · Floor 1' });
    expect(journey(west, tile(2739, 9506))).toBe('From My bank → To Brimhaven Dungeon');
    expect(journey(unknown, west)).toBe('From 712, 1201 · Floor 1 → To My bank');
    expect(journey(undefined, west)).toBe('From Unknown → To My bank');
    expect(journey()).toBe('From Unknown → To Unknown');
});

test('the shared status API returns both route and raw current coordinates', () => {
    const { status } = createLocationResolver({ bookmarks: [bookmark] });
    expect(status(tile(712, 1201, 1), west, tile(2739, 9506))).toMatchObject({
        location: { coordinates: '712, 1201 · Floor 1' }, route: 'From My bank → To Brimhaven Dungeon',
    });
    expect(status(west, null, 'Ardougne South Bank').route).toBe('From Unknown → To Ardougne South Bank');
    expect(status(west).route).toBe('');
    expect(status(null)).toEqual({ location: null, route: '' });
    expect(status(tile(712, 1201, 1)).route).toBe('From Unknown → To Unknown');
});

test('kingdom districts fill gaps without swallowing nearby named sites', () => {
    expect(resolveLocation(tile(2575, 3448))).toMatchObject({ kind: 'region', group: 'Kandarin' });
    expect(resolveLocation(tile(3229, 3318))).toMatchObject({ kind: 'region', group: 'Misthalin' });
    expect(resolveLocation(tile(2577, 3478)).group).toBe('Coal Trucks');
    expect(resolveLocation(tile(2632, 3289)).label).toBe('East Ardougne (south)');
});
