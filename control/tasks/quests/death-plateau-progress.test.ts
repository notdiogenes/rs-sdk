import { expect, test } from 'bun:test';
import { deathPlateauProgress, missingPlateauDocument } from './death-plateau-progress';

test('the instruction to check the trail does not count as scouting it', () => {
    const map = 'Tenzing has given me a map of the secret way.';
    expect(deathPlateauProgress(map + ' I need to check that the secret way is safe for the Imperial Guard to use.').secretWay).toBe(7);
    expect(deathPlateauProgress('I have found another way up Death Plateau for Denulth. ' + map +
        ' I checked the secret way and it is safe for the Imperial Guard to use.').secretWay).toBe(8);
});

test('Denulth report distinguishes outstanding documents from prior deliveries', () => {
    expect(missingPlateauDocument("I don't have the map on me.")).toBe('map');
    expect(missingPlateauDocument("I have opened the door but I don't have the\ncombination on me.")).toBe('combination');
    expect(missingPlateauDocument('I have the map of the secret way you gave me earlier.')).toBeUndefined();
    expect(missingPlateauDocument('I have the combination to the equipment room that you recovered for me.')).toBeUndefined();
    expect(missingPlateauDocument("I've lost the secret way map.")).toBeUndefined();
});
