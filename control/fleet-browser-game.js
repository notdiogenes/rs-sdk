import { browserDuels } from './duel-upload.ts';
import { v164Browser } from '../server/webclient/src/bot/v164-candidate.ts';
import { v161Browser } from '../server/webclient/src/bot/v161-candidate.ts';
import { v16Browser } from '../server/webclient/src/bot/v16-candidate.ts';
import { guidedBrowser, loadoutBrowser, switchBrowser } from '../server/webclient/src/bot/guided-candidate.ts';
import { strideStableBrowser } from '../server/webclient/src/bot/stride-stable-candidate.ts';
import { unifiedBrowser } from '../server/webclient/src/bot/unified-candidate.ts';
import { Client } from '../server/webclient/src/client/Client.ts';

import { installAssistant } from './fleet-pvp-assistant.ts';

const endpoint = '/bots/activity?view=browser';
const bot = new URL(location.href).searchParams.get('bot');
const status = document.querySelector('[role=status]');
const back = document.querySelector('button');
const storage = 'fleet-window:' + bot;
const ticket = location.hash.slice(1);
history.replaceState(null, '', location.pathname + location.search);
document.title = bot + ' · Fleet Desk';
document.querySelector('strong').textContent = bot;
// The loaded game identifies itself independently of the supervisor's HTML.
const build = document.getElementById('pvp-build');
if (build) build.textContent = 'Client ' + process.env.FLEET_BROWSER_REVISION;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function post(action, key, ready) {
    const response = await fetch(endpoint + '&bot=' + encodeURIComponent(bot), {
        method: 'POST', cache: 'no-store', redirect: 'error', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, key, ready }),
        signal: AbortSignal.timeout(40000),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Sign in to Fleet Desk and reopen the window.');
    return data;
}

// Only the fixed asset paths used by the game can be relayed by Fleet Desk.
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
    if (typeof input === 'string' && /^\/(crc|title|config|interface|media|textures|wordenc|sounds|versionlist|client\/SCC1_Florestan\.sf2)/.test(input)) {
        input = endpoint + '&asset=' + encodeURIComponent(input.slice(1));
    } else if (String(input).endsWith('/tinymidipcm.wasm')) {
        input = endpoint + '&file=midi';
    }
    return originalFetch(input, init);
};

function leave() {
    sessionStorage.removeItem(storage);
    location.replace('about:blank');
    window.close();
}

async function play() {
    const key = ticket || sessionStorage.getItem(storage);
    if (!key) throw new Error('Launch Browser from the bot card.');
    const renewal = ticket ? undefined : await post('refresh', key);
    if (renewal) sessionStorage.setItem(storage, renewal.key);
    const game = new Client(1, true, true);
    const deadline = Date.now() + 100000;
    while (game.lastProgressPercent < 100) {
        if (Date.now() > deadline || game.errorLoading) throw new Error('The game could not load. Open Browser again.');
        await wait(150);
    }
    status.textContent = 'Switching clients…';
    const login = renewal || await post('claim', key);
    sessionStorage.setItem(storage, login.key);
    game.duelCapture = browserDuels(bot, process.env.FLEET_BROWSER_REVISION);
    const assistant = installAssistant(game, { stride: strideStableBrowser, guided: guidedBrowser, loadout: loadoutBrowser, switches: switchBrowser, v16: v16Browser, v161: v161Browser, v164: v164Browser, 'break-contact': unifiedBrowser });
    back.disabled = false;
    back.onclick = async () => {
        assistant.stop();
        back.disabled = true;
        try { await post('return', login.key); leave(); }
        catch (error) { status.textContent = error.message; back.disabled = false; }
    };
    status.textContent = 'Logging in…';
    void game.autoLogin(login.username, login.password).catch(() => { status.textContent = 'Login failed.'; });
    login.password = '';
    let online = false;
    for (;;) {
        try {
            const response = await post('pulse', login.key, game.ingame);
            if (response.close) { assistant.stop(); return leave(); }
            if (game.ingame) online = true;
            status.textContent = !game.ingame ? (online ? 'Reconnecting…' : 'Logging in…')
                : response.pending ? 'Connecting Fleet Desk…' : 'Connected to Fleet Desk';
        } catch { assistant.stop(); status.textContent = 'Waiting for Fleet Desk…'; }
        await wait(2000);
    }
}
play().catch(error => { status.textContent = error.message; });
