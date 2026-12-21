// bun control/dashboard-fleet-smoke.ts > /tmp/fleet-smoke.html
// Open the file in a current browser at desktop and phone widths. A headless
// browser can check data-smoke="passed" on the root element after load.
import { buildFleetControls } from './dashboard-presentation';
import { fleetPage } from './dashboard-fleet-page';

const checkedAt = '2026-12-20T17:00:00Z';
const controls = await buildFleetControls(import.meta.dir);
const fleetStyle = await Bun.file(new URL('dashboard-fleet.css', import.meta.url)).text();
const fixture = String.raw`
const smoke = document.documentElement;
const failures = [];
function fail(error) {
    failures.push(String(error));
    smoke.dataset.smoke = 'failed';
    document.title = 'FAIL · ' + failures.join(' · ');
}
window.addEventListener('error', event => fail(event.message));
window.addEventListener('unhandledrejection', event => fail(event.reason));
const point = { x: 3185, z: 3436, level: 0 };
const at = '2026-12-20T17:00:00Z';
let invalid = true;
const replies = {
    'fleet-data': [],
    quests: { scores: {}, journals: { Scout: { at, progress: { 1: 'complete', 2: 'not-started' } } } },
    plan: { observed:{levels:{Magic:70}}, catalog: [
        {id:'mine-coal-bank',label:'Mine coal',bankStockIds:[453],bankStockItem:'coal',finishModes:['bank-stock','forever']},
        { id: 'pickpocket-men', label: 'Pickpocket Men', finishModes: ['minutes'] }], skills: [],
        plan: { status: 'paused', revision: 'rev', index: 0, steps: [
            {task:'mine-coal-bank',finish:{type:'bank-stock',quantity:400}},
            {task:'pickpocket-men',finish:{type:'level',skill:'Magic',level:99}},
            {task:'mine-coal-bank',finish:{type:'forever'}}] } },
    banks: [],
    bank: { bank: { at, items: [{ id: 563, name: 'Law rune', count: 200 },{id:453,name:'Coal',count:120}] } },
    command: { catalog:{names:{563:'Law rune'}}, canTravel: true, canUseDailyCommands: true, commands: [
        { bot: 'Walker', command: { id: 'b', bot: 'Walker', status: 'running', message: 'En route',
            command: { action: 'travel', x: 2739, y: 9506, level: 0 } } },
        { bot: 'Relay', command: { id: 'earlier', bot: 'Relay', issuedAt: Date.parse(at) - 1000,
            sequence: { position: 2, total: 2 }, status: 'running', message: 'En route',
            command: { action: 'travel', x: 3185, y: 3436 } } },
    ] },
    updates: { bots: [] },
    'travel-map': { labels: [{ name: 'Kingdom of Kandarin', x: 2578, z: 3443, size: 2 }],
        sheets: [], banks: [], destinations: [] },
    'fleet-positions': { bots: [{ name: 'Scout', mode: 'managed', position: point }], canTravel: true, sampledAt: at },
    'map-bookmarks': { bookmarks: [{ name: 'My bank', ...point }] },
    diagnostics: { commandEvents: [
        { at, commandId: 'a', action: 'travel', kind: 'succeeded',
        message: 'Arrived at Varrock West Bank (3185, 3436) on floor 0.' },
        {at,commandId:'transfer',action:'trade',kind:'succeeded',message:'Gave 50 × item 563'},
        {at,commandId:'transfer',action:'trade',kind:'diagnostic',actor:'Scout',message:'Prepared trade for Miner · 50 × Law rune (item 563).'},
        {at,commandId:'large',action:'trade',kind:'succeeded',message:'Trade 8000 × Cannonball to Miner · Delivered 8,000 × Cannonball to Miner; sender inventory verified.'}] },
};
window.fetch = async (url, options) => {
    if (options?.method === 'POST') { fail('Unexpected write'); throw Error('Unexpected write'); }
    const query = new URL(url, 'https://fixture.invalid').searchParams;
    const view = query.get('view');
    const reply = query.has('session') ? { signedIn: true, configured: true } :
        view !== 'travel-route' ? replies[view] : invalid ? { status: 'invalid', from: point } :
        { status: 'requirements', from: point, needs: ['Bring 30 more gp.'],
            checklist: { coins: 0, baseFare: 30, fare: 30, skills: [] } };
    if (view === 'diagnostics' && ['Walker', 'Relay'].includes(query.get('bot'))) {
        const walker = query.get('bot') === 'Walker';
        return new Response(JSON.stringify({ commandEvents: [
            { at, commandId: walker ? 'b' : 'next', action: 'travel', kind: 'diagnostic',
                message: walker ? 'Game client ready at (3185, 3436) on floor 0.' : 'Game client ready at (3012, 3355) on floor 0.' },
            { at, commandId: 'previous', action: 'travel', kind: 'diagnostic', message: 'Game client ready at (5, 6) on floor 0.' },
        ] }));
    }
    return new Response(JSON.stringify(reply ?? {}));
};
`;
const checks = String.raw`
(async () => {
    const find = selector => document.querySelector(selector);
    const tick = () => new Promise(resolve => setTimeout(resolve, 30));
    function check(condition, name) { if (!condition) throw Error(name); }
    function click(selector) {
        const button = find(selector);
        check(button?.offsetWidth && !button.disabled, 'Unavailable ' + selector);
        button.click();
    }
    await tick();
    check(document.body.scrollWidth <= innerWidth, 'Roster overflow');
    const wide = innerWidth >= 1280;
    function checkRosterTools() {
        check(find('#search').offsetWidth && find('#desk-layout').offsetWidth, 'Roster tools visible');
        if (!wide) return;
        check(find('header #transfers-open') && find('header #stock-open'), 'Fleet actions in navigation');
        const first = find('#selection-tools').hidden ? find('#desk-list') : find('#selection-tools');
        check(first.getBoundingClientRect().top - find('header').getBoundingClientRect().bottom < 20, 'No heading row');
        check(find('.desk-filters #search') && find('.desk-filters').offsetHeight < 70, 'Single filter row');
    }
    checkRosterTools();
    check(find('[data-account="Walker"] .desk-state').textContent === 'Busy', 'Active command not available');
    click('[data-status-filter="paused"]');
    check(find('[data-account="Miner"]')&&!find('[data-account="Scout"]'),'Paused filter');
    click('[data-status-filter="idle"]');
    check(find('[data-account="Scout"]')&&!find('[data-account="Walker"]'),'Available filter');
    click('[data-status-filter="all"]');
    click('[data-select-bot="Scout"]');
    for (let i=0; i<100 && !find('.inspected[data-name="Scout"] .step-goal'); i++) await tick();
    check(find('.inspected .desk-inspector').textContent.includes('120 / 400')&&
        find('.inspected .desk-inspector').textContent.includes('70 / 99'),'Stock and skill targets');
    if (find('#desk-back').offsetWidth) click('#desk-back');
    if (find('#select-visible').offsetWidth) {
        click('#select-visible');
        check(find('#selection-count').textContent === '5 selected', 'Header selects visible rows');
        click('#select-visible');
        check(find('#selection-tools').hidden, 'Deselect all');
    }
    click('[data-team="miners"]');
    check(find('#selection-count').textContent==='2 selected','Select miners');
    click('[data-team="clear"]');
    click('[data-group-name="Scout"]');
    click('[data-group-name="Miner"]');
    click('#group-plan-open');
    await tick();
    for(let i=0; i<100 && !find('#daily-body select'); i++) await tick();
    const groupRows = () => document.querySelectorAll('#daily-body .daily-line').length;
    check(groupRows() === 2 && find('.group-save .primary'), 'Selected accounts with persistent save action');
    check(find('.group-save .primary').textContent==='Add to 2 plans' && find('.group-save .primary').disabled,
        'Show selected plans before picking an activity');
    find('.group-editor button').click();
    check(groupRows() === 5, 'Expand selection to all accounts');
    find('.group-editor button').click();
    check(groupRows() === 2, 'Collapse without losing selection');
    const choice = find('#daily-body select');
    choice.value = 'pickpocket-men';
    choice.dispatchEvent(new Event('change'));
    check(find('#daily-body button.primary').disabled,'Must finish open-ended work');
    const extra = find('#daily-body input[type=number]');
    extra.value='75';extra.dispatchEvent(new Event('input'));
    check(find('#daily-body').textContent.includes('195 coal'),'Additional bank stock');
    const duration=find('#daily-body [aria-label="Minutes"]');
    check(duration, 'Group duration input');
    duration.value='47';duration.dispatchEvent(new Event('input'));
    check(find('#daily-body').innerText.includes('47 min'),'Group finish preview');
    check(find('#daily-body button.primary').textContent === 'Add to 2 plans', 'Group preview');
    click('[data-daily-close]');
    find('#desk-tools').open = true;
    click('#banks');
    find('#desk-tools').open = false;
    await tick();
    check(find('#stock-search button').textContent.includes('Search fleet stock'),'Shared stock entry');
    find('#banks-dialog').close();
    await tick();
    click('#session-open');
    await tick();
    check(find('#daily-body').textContent.includes('of 5 running'), 'Session roster');
    for (let i=0; i<50 && find('#daily-body [aria-busy=true]'); i++) await tick();
    const delivery=[...document.querySelectorAll('.event-label')].find(el=>el.textContent.includes('Cannonball'));
    check(delivery?.querySelector('strong')?.textContent==='8,000 × Cannonball' &&
        delivery.querySelector('small')?.textContent==='Delivered to Miner; sender inventory verified.', 'Compact delivery confirmation · ' + delivery?.textContent);
    const searchLog=find('#daily-body input[type=search]');
    const category=find('#daily-body [aria-label="Type"]');
    category.value='trade';searchLog.value='law rune';searchLog.dispatchEvent(new Event('input'));
    check(find('#daily-body').textContent.includes('Scout → Miner'),'Only the observed transfer pair');
    check(find('#daily-body').textContent.includes('Law rune') && !find('#daily-body').textContent.includes('Arrived at'),'Named transfer search');
    check(find('.event-label strong')?.textContent === '50 × Law rune' && find('.event-label [data-art]'), 'Named item with quantity and art');
    const people = [...find('.event-people').querySelectorAll('button')];
    check(people.length===2 && people[1].textContent==='Miner','Separate participants');
    people[1].click();await tick();
    check(find('.inspected').dataset.name==='Miner','Open recipient');
    if(find('#desk-back').offsetWidth) click('#desk-back');
    click('[data-select-bot="Scout"]');
    if(find('#desk-back').offsetWidth) click('#desk-back');
    await tick();
    const position = '#desk-rows [data-show-position="Scout"]';
    check(find(position).textContent.includes('My bank') && find(position).textContent.includes('3185, 3436 · Floor 0'), 'Bookmark + coordinates');
    const walker = find('[data-account="Walker"]');
    check(walker.innerText.includes('From My bank → To Brimhaven Dungeon') &&
        walker.innerText.includes('712, 1201 · Floor 1'), 'Travel and current tile');
    check(find('[data-account="Relay"]').innerText.includes('From Falador East Bank → To My bank'), 'Sequence origin');
    const district = find('[data-account="Miner"] [data-show-position]').innerText;
    check(district.includes('Kandarin') && !district.includes('tiles'), 'Regional map label used as a point');
    check(find('[data-account="Second"] [data-show-position]').disabled, 'No fabricated position');
    find('#desk-order').value = 'location';
    find('#desk-order').dispatchEvent(new Event('change'));
    check(find('[data-account="Scout"] .desk-district').textContent === 'Varrock · 1 bot', 'Location grouping');
    for (const query of ['varrock', 'my bank', '3185']) {
        find('#search').value = query;
        find('#search').dispatchEvent(new Event('input'));
        check(find(position) && !find('[data-account="Walker"]'), 'Location search ' + query);
    }
    find('#search').value = '';
    find('#search').dispatchEvent(new Event('input'));
    click(position);
    await tick();
    check(find('#map-origin').textContent.includes('My bank') && find('#map-apply').disabled, 'Map focus');
    click('#map-close');
    find('#desk-order').value = 'status';
    find('#desk-order').dispatchEvent(new Event('change'));
    find('#desk-layout').focus();
    click('#desk-layout');
    check(document.activeElement === find('#desk-layout') && find('#search').offsetWidth, 'Card controls');
    check(find('[data-name="Scout"]').offsetWidth, 'Card view');
    click('#desk-layout');
    checkRosterTools();
    click('#stats-tab');
    check(find('.desk-heading #search')?.offsetWidth, 'Stats search');
    find('#skill-preset').value = 'combat';
    find('#skill-preset').dispatchEvent(new Event('change'));
    check(find('#stats-panel [aria-label="Attack"]') && !find('#stats-panel [aria-label="Mining"]'), 'Skill filter');
    click('#quests-tab');
    find('#quest-scope').value = 'Scout';
    find('#quest-scope').dispatchEvent(new Event('change'));
    check(!find('#quests-panel').innerText.includes('Dragon Slayer') &&
        find('#quests-panel').innerText.includes('Waterfall Quest'), 'Quest filter');
    click('#fleet-tab');
    checkRosterTools();
    click('[data-select-bot="Scout"]');
    check(!find('.inspected .card-controls').open,'Diagnostics collapsed');
    click('.inspected .card-controls summary');
    click('.inspected [data-history-bot]');
    await tick();
    check(find('.trip-detail h3').textContent === 'My bank', 'Bookmark in history');
    click('.trip-map');
    for (let i = 0; i < 30 && find('#map-status').dataset.status !== 'invalid'; i++) await tick();
    check(find('#map-apply').disabled && find('#map-status').dataset.status === 'invalid', 'Invalid tile');
    click('#map-close');
    click('#command-history-close');
    invalid = false;
    click('.inspected [data-travel-bot]');
    await tick();
    const saved = [...document.querySelectorAll('#map-quick button')].find(b => b.textContent.includes('My bank'));
    check(saved?.offsetWidth, 'Rapid map reopen');
    saved.click();
    await tick();
    click('#map-apply');
    await tick();
    check(find('#command-review').open && find('#desk-review-route').innerText.includes('30 gp'), 'Travel review');
    click('#command-review-back');
    click('#map-close');
    await tick();
    check(!find('dialog[open]'), 'Cancel travel');
    click('.inspected [data-travel-bot]');
    await tick();
    [...document.querySelectorAll('#map-quick button')].find(b => b.textContent.includes('My bank')).click();
    await tick();
    click('#map-apply');
    await tick();
    click('#review-stage');
    await tick();
    const items = find('#item-desk>div').shadowRoot;
    check(find('#item-desk').open && !find('#travel-map').open && !find('#command-review').open, 'Map to tray');
    items.querySelector('[data-a="review"]').click();
    check(items.querySelector('dialog').innerText.includes('Travel to') && items.querySelector('dialog').innerText.includes('Scout'), 'Staged trip');
    items.querySelector('[data-a="clear"]').click();
    items.querySelector('[data-a="exit"]').click();
    if (!failures.length) {
        smoke.dataset.smoke = 'passed';
        document.title = 'PASS · Fleet Desk';
    }
})().catch(fail);
`;
process.stdout.write(fleetPage({
    nonce: 'smoke', refreshSeconds: 60, displayTimeZone: 'UTC', fleetStyle,
    controls: [fixture, controls, checks].join('\n'),
    data: { checkedAt, supportsTemporaryCommands: true, bots: [
        { name: 'Scout', status: 'Online', activity: 'Mining', location: 'X 3185, Z 3436 · Plane 0', lastActivity: null },
        { name: 'Walker', status: 'Online', activity: 'Moving', location: 'X 712, Z 1201 · Plane 1', lastActivity: null },
        { name: 'Relay', status: 'Online', activity: 'Moving', location: 'X 3012, Z 3355 · Plane 0', lastActivity: null },
        { name: 'Miner', status: 'Online', activity: 'Mining', plan:{status:'paused',length:3,index:0,label:'Mining'}, location: 'X 2575, Z 3448 · Plane 0', lastActivity: null },
        { name: 'Second', status: 'Offline', activity: '—', lastActivity: null },
    ] },
    questCatalog: [{ id: 1, name: 'Dragon Slayer' }, { id: 2, name: 'Waterfall Quest' }],
}));
