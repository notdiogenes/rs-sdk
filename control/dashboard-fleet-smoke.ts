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
    if (view === 'fleet-readings') {
        const scope = query.get('scope'), rows = {}, versions = {};
        const {catalog,skills,...data} = replies.plan;
        for (const name of query.getAll('bot')) {
            rows[name] = {data, bank:replies.bank.bank};
            versions[name] = 'one';
        }
        return Response.json({rows,versions,catalogVersion:scope,sharedVersion:scope,
            catalog:scope==='plans'?catalog:replies.command.catalog,
            shared:scope==='plans'?{skills}:replies.command});
    }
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
    const desk=find('fleet-roster').shadowRoot;
    const action=key=>desk.querySelector('[data-act="'+key+'"]');
    function activate(key){
        const button=action(key);
        check(button?.offsetWidth && !button.disabled,'Roster action '+key);
        button.click();
    }
    const inspect=name=>[...desk.querySelectorAll('.row .name')].find(b=>b.querySelector('strong').textContent===name).click();
    const control=label=>{
        activate('controls');
        const target=[...desk.querySelectorAll('#modal button')].find(b=>b.textContent===label);
        check(target?.offsetWidth,label);target.click();
    };
    const back=()=>{if(innerWidth<=880&&desk.host.hasAttribute('inspecting'))activate('back')};
    function checkRosterTools() {
        check(!desk.host.hidden && desk.querySelector('#search').offsetWidth && find('#desk-layout').hidden, 'One roster');
        for(const key of ['map','items','trade','activity','tray'])check(action('quick:'+key)?.offsetWidth, 'Navigation '+key);
        check(desk.querySelector('header').scrollWidth<=innerWidth,'Navigation fits');
    }
    checkRosterTools();
    const walkerState = () => find('[data-account="Walker"] .desk-state')?.textContent;
    for (let i=0; i<100 && walkerState()!=='Busy'; i++) await tick();
    check(walkerState()==='Busy', 'Active command not available');
    activate('filter:2');
    check(action('account:3')&&!action('account:0'),'Paused filter');
    const status=desk.querySelector('#other-status');
    status.value='3';status.dispatchEvent(new Event('change',{bubbles:true}));
    check(action('account:0')&&!action('account:1'),'Available filter');
    activate('filter:0');
    inspect('Scout');activate('quick:tools');
    for (let i=0; i<100 && !find('.inspected[data-name="Scout"] .step-goal'); i++) await tick();
    check(find('.inspected .desk-inspector').textContent.includes('120 / 400')&&
        find('.inspected .desk-inspector').textContent.includes('70 / 99'),'Stock and skill targets');
    click('[data-close-tools]');back();
    desk.querySelector('#all').click();
    check(find('#selection-count').textContent === '5 selected','All visible');
    desk.querySelector('#all').click();
    check(find('#selection-tools').hidden,'Deselect all');
    activate('controls');activate('preset:miners');
    check(find('#selection-count').textContent==='2 selected','Select miners');
    activate('clear');
    desk.querySelector('[aria-label="Select Scout"]').click();
    desk.querySelector('[aria-label="Select Miner"]').click();
    activate('team:plan');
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
    control('Check banks');
    await tick();
    check(find('#stock-search button').textContent.includes('Search fleet stock'),'Shared stock entry');
    find('#banks-dialog').close();
    await tick();
    activate('quick:activity');
    await tick();
    check(find('#daily-body').textContent.includes('of 5 running'), 'Session roster');
    for (let i=0; i<100 && ![...document.querySelectorAll('.event-label')].some(el=>el.textContent.includes('Cannonball')); i++) await tick();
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
    back();inspect('Scout');back();
    await tick();
    const position = '#desk-rows [data-show-position="Scout"]';
    check(find(position).textContent.includes('My bank') && find(position).textContent.includes('3185, 3436 · Floor 0'), 'Bookmark + coordinates');
    const row = id => action('account:'+id).closest('.row').textContent;
    check(row(1).includes('From My bank → To Brimhaven Dungeon') && row(1).includes('712, 1201 · Floor 1'), 'Travel and current tile');
    check(row(2).includes('From Falador East Bank → To My bank'), 'Sequence origin');
    check(row(3).includes('Kandarin') && !row(3).includes('tiles'), 'Regional map label used as a point');
    check(find('[data-account="Second"] [data-show-position]').disabled, 'No fabricated position');
    for (const query of ['varrock','my bank','3185']) {
        const input=desk.querySelector('#search');
        input.value=query;input.dispatchEvent(new Event('input',{bubbles:true}));
        check(action('account:0')&&!action('account:4'), 'Location search '+query);
    }
    const input=desk.querySelector('#search');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
    activate('quick:map');
    await tick();
    check(find('#map-origin').textContent.includes('My bank') && find('#map-apply').disabled, 'Map focus');
    click('#map-close');
    checkRosterTools();
    control('Stats');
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
    inspect('Scout');activate('quick:tools');
    check(find('.inspected .card-controls').open, 'Diagnostics directly available');
    click('.inspected [data-history-bot]');
    await tick();
    check(find('.trip-detail h3').textContent === 'My bank', 'Bookmark in history');
    click('.trip-map');
    for (let i = 0; i < 30 && find('#map-status').dataset.status !== 'invalid'; i++) await tick();
    check(find('#map-apply').disabled && find('#map-status').dataset.status === 'invalid', 'Invalid tile');
    click('#map-close');
    click('#command-history-close');
    click('[data-close-tools]');
    invalid = false;
    activate('quick:travel');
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
    activate('quick:travel');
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
