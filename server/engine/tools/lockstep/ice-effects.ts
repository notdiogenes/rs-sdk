// Shared visible hit effects and spell data for the browser and local engine.
export const ICE = {
    blitz: { component: 12871, duration: 24, effect: 367, death: 2, water: 3 },
    barrage: { component: 12891, duration: 32, effect: 369, death: 4, water: 6 }
};

export function iceEffect(effect: number) {
    return effect === ICE.blitz.effect ? ICE.blitz.duration : effect === ICE.barrage.effect ? ICE.barrage.duration : 0;
}
