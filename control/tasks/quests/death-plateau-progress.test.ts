import { expect, test } from 'bun:test';
import { deathPlateauProgress } from './death-plateau-progress';

test('the instruction to check the trail does not count as scouting it', () => {
    const map = 'Tenzing has given me a map of the secret way.';
    expect(deathPlateauProgress(map + ' I need to check that the secret way is safe for the Imperial Guard to use.').secretWay).toBe(7);
    expect(deathPlateauProgress('I have found another way up Death Plateau for Denulth. ' + map +
        ' I checked the secret way and it is safe for the Imperial Guard to use.').secretWay).toBe(8);
});
