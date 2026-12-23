import { fishRecipes } from '../sdk/fish-recipes';
import { bankStockFinishRule } from './dashboard-supply-finish';

export const cookedSharkId = fishRecipes.shark.cooked;
export const defaultCombatFoodReserve = bankStockFinishRule.quantity.default;
// The existing melee trip policy accepts these normal food items, in this
// preference order. Share the names/IDs with the controller's forecast.
export const meleeFoodItems = [
    [cookedSharkId,'shark'],[391,'manta ray'],[397,'sea turtle'],[373,'swordfish'],[379,'lobster'],
    [329,'salmon'],[361,'tuna'],[333,'trout'],[1891,'cake'],[1893,'2/3 cake'],[1895,'slice of cake'],
    [2142,'cooked meat'],[2140,'cooked chicken'],[315,'shrimps'],[315,'shrimp'],[2309,'bread'],
] as const;
export const meleeFoodNames = meleeFoodItems.map(([,name])=>name);
export const meleeFoodIds = new Set<number>(meleeFoodItems.map(([id])=>id));
export const meleeFoodTripTarget = (defence:number) => defence>=40 ? 4 : 6;
export const meleeFoodActivities = ['train-cows','train-hill-giants','kill-chaos-druids'] as const;
