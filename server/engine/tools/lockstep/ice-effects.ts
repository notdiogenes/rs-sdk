// Shared visible hit effects and spell data for the browser and local engine.
export const ICE = {
    blitz: { component: 12871, duration: 24, effect: 367, death: 2, water: 3 },
    barrage: { component: 12891, duration: 32, effect: 369, death: 4, water: 6 }
};

export function iceEffect(effect: number) {
    return effect === ICE.blitz.effect ? ICE.blitz.duration : effect === ICE.barrage.effect ? ICE.barrage.duration : 0;
}

// IDs are the target animations from the spell rows, not cast or projectile cues.
// The Burst and Blitz rows use each other's named impact assets.
export function holdDuration(effect: number | undefined, protectMagic: boolean) {
    if (effect === undefined) return 0;
    const standard = effect === 181 ? 8 : effect === 180 ? 16 : effect === 179 ? 24 : 0;
    if (standard) return protectMagic ? standard / 2 : standard;
    return effect === 361 ? 8 : effect === 363 ? 16 : iceEffect(effect);
}
