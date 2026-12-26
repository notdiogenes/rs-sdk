import { expect, test } from 'bun:test';
import { bankLocations, eligibleFleetBanks, fishingGuildBank, fleetBanks } from './bank-locations';

test('Fishing Guild gate uses current Fishing even when boosted or drained', () => {
    const banks = (level: number, baseLevel: number) =>
        eligibleFleetBanks({skills:[{name:'Fishing',level,baseLevel,experience:0}]});
    expect(banks(67,68)).not.toContain(fishingGuildBank);
    expect(banks(68,67)).toContain(fishingGuildBank);
    expect(eligibleFleetBanks(undefined)).not.toContain(fishingGuildBank);
});

test('a low-level character leaving Glarial’s tomb can use Ardougne without entering the guild', () => {
    const distance = (tile: {x:number;z:number}) => Math.max(Math.abs(tile.x-2557),Math.abs(tile.z-3444));
    const before = [...fleetBanks];
    const nearest = eligibleFleetBanks({skills:[]}).sort((a,b) => distance(a)-distance(b))[0];
    expect(nearest).toBe(bankLocations.ardougne);
    expect(fleetBanks).toEqual(before);
});
