import type { BotSDK } from '../index';
import type { BotWorldState } from '../types';
import { TELEPORTS } from './teleports';

// Recognize the whole jewellery menu, including its exit. An isolated destination
// name in a quest or transport conversation is never permission to click it.
const menus = [...new Set(TELEPORTS.filter(t => t.choice).map(t => t.items))].map(items => ({
    items, labels: [...TELEPORTS.filter(t => t.items === items && t.choice).map(t => t.choice!), 'Nowhere'],
}));
const label = (text: string) => text.trim().replace(/\.$/, '').toLowerCase();
export function teleportMenu(state: BotWorldState) {
    const dialog = state.dialog;
    if (!dialog.isOpen || dialog.isWaiting) return;
    const options = dialog.options.filter(o => o.index > 0);
    return menus.find(({ labels }) => options.length === labels.length &&
        labels.every((name, i) => label(options[i]!.text) === label(name)));
}

// All current destination labels contain only letters and spaces.
export function chooseTeleport(sdk: BotSDK, state: BotWorldState, choice: string) {
    if (sdk.getState() !== state || !teleportMenu(state)?.labels.includes(choice)) return;
    return sdk.clickDialogByText(new RegExp(`^\\s*${choice}\\.?\\s*$`, 'i'));
}
