import type { BrowserModel } from '../../../../control/duel-capture';
import type { DuelFactory } from '../../../engine/tools/lockstep/duel-port';
import { v165Browser } from './v165-candidate.js';
import { v164Browser } from './v164-candidate.js';
import { v161Browser } from './v161-candidate.js';
import { v16Browser } from './v16-candidate.js';
import { guidedBrowser, loadoutBrowser, switchBrowser } from './guided-candidate.js';
import { strideStableBrowser } from './stride-stable-candidate.js';
import { unifiedBrowser } from './unified-candidate.js';

export const browserModels = {
    stride: strideStableBrowser,
    guided: guidedBrowser,
    loadout: loadoutBrowser,
    switches: switchBrowser,
    v16: v16Browser,
    v161: v161Browser,
    v164: v164Browser,
    v165: v165Browser,
    'break-contact': unifiedBrowser
} satisfies Record<BrowserModel, DuelFactory>;
