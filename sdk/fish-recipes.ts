// server/content/scripts/skill_cooking/configs/cooking_source/cooking_generic.dbrow
// and server/content/pack/obj.pack. Shared by fishing and food acquisition.
export const fishRecipes = {
    shrimp: { raw: 317, cooked: 315, burnt: 323, level: 1, name: 'Raw shrimp' },
    anchovies: { raw: 321, cooked: 319, burnt: 323, level: 1, name: 'Raw anchovies' },
    mackerel: { raw: 353, cooked: 355, burnt: 357, level: 10, name: 'Raw mackerel' },
    cod: { raw: 341, cooked: 339, burnt: 343, level: 18, name: 'Raw cod' },
    bass: { raw: 363, cooked: 365, burnt: 367, level: 43, name: 'Raw bass' },
    trout: { raw: 335, cooked: 333, burnt: 343, level: 15, name: 'Raw trout' },
    salmon: { raw: 331, cooked: 329, burnt: 343, level: 25, name: 'Raw salmon' },
    tuna: { raw: 359, cooked: 361, burnt: 367, level: 30, name: 'Raw tuna' },
    swordfish: { raw: 371, cooked: 373, burnt: 375, level: 45, name: 'Raw swordfish' },
    lobster: { raw: 377, cooked: 379, burnt: 381, level: 40, name: 'Raw lobster' },
    shark: { raw: 383, cooked: 385, burnt: 387, level: 80, name: 'Raw shark' },
} as const;
