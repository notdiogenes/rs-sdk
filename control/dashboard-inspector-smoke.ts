// bun control/dashboard-inspector-smoke.ts > inspector.html
// Open at desktop and mobile widths. The page settles on the read-only four-step fixture.
import { gunzipSync } from 'node:zlib';
import { buildFleetControls } from './dashboard-presentation';
import { fleetPage } from './dashboard-fleet-page';
import { planCatalog } from './dashboard-task-catalog';
import { worldMapImages } from './dashboard-travel-map';

const checkedAt = '2026-12-20T17:00:00Z';
const { bytes, images } = await worldMapImages();
const sheets = JSON.parse(gunzipSync(bytes).toString()).sheets.filter(
    (s: {level:number; x:number; z:number; size:number}) =>
        s.level === 0 && s.size === 256 && s.x === 3072 && s.z === 3328);
const tasks = ['chop-yew-bank', 'spin-flax-bank', 'fletch-yew-strung-longbow-bank', 'fish-sharks-guild-cook'];
const catalog = planCatalog.filter(entry => tasks.includes(entry.id));
const steps = tasks.map((task, i) => ({ task, requirements:[], finish: i === 3 ? {type:'forever'} : {type:'bank-stock',quantity:10000} }));
const replies = {
    'fleet-positions':{bots:[{name:'A Pirate',mode:'managed',position:{x:3185,z:3436,level:0}},
        {name:'Scout 1',mode:'managed',position:{x:3200,z:3435,level:0}}],canTravel:true,sampledAt:checkedAt},
    'fleet-data': [], updates: {bots:[]}, quests:{scores:{},journals:{}}, command:{commands:[],canUseItemCommands:true,canUseDailyCommands:true,catalog:{transfers:true,names:{1515:'Yew logs'}}},
    inventory:{availability:'live',items:[{id:1515,name:'Yew logs',count:5,slot:0}]},
    equipment:{availability:'live',items:[{id:1275,name:'Rune pickaxe',count:1,slot:3}]},
    diagnostics:{commandEvents:[{at:checkedAt,kind:'succeeded',action:'deposit',commandId:'logs',actor:'A Pirate',message:'Deposited 5 × item 1515'}]},
    'travel-map': {sheets, labels:[], banks:[], destinations:[]}, 'map-bookmarks': {bookmarks:[]},
    plan: {catalog, skills:[], plan:{status:'paused', message:'Paused by you', revision:'one', index:0, steps}},
    bank: {bank:{at:checkedAt,items:[1515,1777,855,385].map((id,i)=>({id,name:['Yew logs','Bow string','Yew longbow','Shark'][i],count:[2858,333,2667,222][i]}))}},
};
const fixture = `
const replies = ${JSON.stringify(replies)};
const art = '${Buffer.from(await Bun.file(new URL('./dashboard-items.webp', import.meta.url)).arrayBuffer()).toString('base64')}';
const mapSheet = '${images.get(sheets[0].id)!.toString('base64')}';
function fail(error) {
    document.documentElement.dataset.smoke = 'failed';
    document.title = 'FAIL · ' + error;
}
window.addEventListener('error', event => fail(event.message));
window.addEventListener('unhandledrejection', event => fail(event.reason));
window.fetch = async (url, options) => {
    if (options?.method === 'POST') { fail('Unexpected write'); throw Error('Unexpected write'); }
    const query = new URL(url, 'https://fixture.invalid').searchParams;
    const view = query.get('view');
    if (view === 'plan' && query.get('bot') !== 'A Pirate')
        return Response.json({...replies.plan, plan:null});
    if (view === 'item-art' || query.has('sheet'))
        return new Response(Uint8Array.from(atob(view === 'item-art' ? art : mapSheet), c => c.charCodeAt(0)));
    return new Response(JSON.stringify(query.has('session') ? {signedIn:true, configured:true} : replies[view] ?? {}));
};
`;
const checks = `
(async () => {
    function check(ok, message) { if (!ok) throw Error(message); }
    const find = selector => document.querySelector(selector);
    const wait = async selector => {
        for (let i = 0; i < 200 && !find(selector); i++) await new Promise(r => setTimeout(r, 40));
        check(find(selector), 'Missing ' + selector);
        return find(selector);
    };
    await wait('[data-select-bot="A Pirate"]');
    find('#select-visible').click();
    find('[data-team="compare"]').click();
    const comparison = await wait('.compare-scroll');
    check(comparison.querySelectorAll('thead th').length === 10, 'Skill and nine accounts');
    check(innerWidth < 1280 || comparison.scrollWidth <= comparison.clientWidth, 'Desktop skill columns clipped');
    check(document.body.scrollWidth <= innerWidth, 'Comparison overflow');
    find('[data-daily-close]').click();
    find('[data-team="clear"]').click();
    find('[data-select-bot="A Pirate"]').click();
    const card = await wait('.inspected[data-name="A Pirate"]');
    const box = selector => card.querySelector(selector).getBoundingClientRect();
    await wait('.inspected .desk-map.located');
    await wait('.inspected [data-art] canvas');
    check(card.querySelectorAll('.card-links button').length === 5, 'Account views');
    check(box('.card-links').bottom < box('.desk-map').top && box('.desk-map').bottom < box('.step-title').top, 'Map order');
    check(card.querySelectorAll('.plan-next').length === 3 && card.querySelectorAll('[data-art] canvas').length === 4, 'Queue art');
    check([...card.querySelectorAll('.step-goal b')].map(e => e.textContent).join() === '28.6%,3.3%,26.7%', 'Goal percentages');
    const body = card.querySelector('.inspection-body');
    check(body.clientHeight >= body.scrollHeight - 1 && body.textContent.includes('222 banked'), 'Clipped queue');
    const resume = box('[data-resume-plan]'), travel = box('[data-travel-bot]'), trade = box('[data-command-bot]');
    check(resume.left < travel.left && travel.left < trade.left && resume.top === trade.top &&
        resume.top > box('.plan-next:last-child').bottom, 'Actions');
    check(!card.querySelector('.card-controls').open && box('[data-deliver]').width, 'Diagnostics and delivery');
    card.querySelector('summary').click();
    check(box('.health-readings').width && box('[data-history-bot]').width, 'Client controls');
    card.querySelector('summary').click();
    check(card.scrollWidth <= card.clientWidth && document.body.scrollWidth <= innerWidth, 'Horizontal overflow');
    card.querySelectorAll('.plan-next')[1].click();
    await wait('#plan-dialog[open] [data-index="2"] .plan-step-label[aria-expanded=true]');
    check(find('#plan-dialog').classList.contains('finish-only') && find('#plan-save').textContent==='Save finish', 'Compact goal');
    const amount = find('.plan-layout:not([hidden]) .finish-editor input[type=number]');
    check(amount?.offsetWidth && amount.value==='10000' && !find('#plan-steps').offsetWidth, 'Correct finish and no extra panes');
    amount.value='11000';amount.dispatchEvent(new Event('input',{bubbles:true}));
    find('#plan-full').click();
    check(find('#plan-steps').offsetWidth && amount.value==='11000', 'Full editor retains finish');
    amount.value='10000';amount.dispatchEvent(new Event('input',{bubbles:true}));
    find('#plan-close').click();
    check(!find('#plan-dialog[open]'), 'Unchanged plan did not close');
    const bank = replies.bank;
    replies.bank = {};
    card.querySelector('[data-bank]').click();
    await wait('.inspected [data-tab=bank]');
    card.querySelector('[data-plan-bot]').click();
    const missing = await wait('.inspected .step-goal');
    check(missing.textContent.includes('No reading') && !card.querySelector('progress'), 'Missing stock shown as measured');
    replies.bank = bank;
    card.querySelector('[data-bank]').click();
    await wait('.inspected [data-tab=bank]');
    card.querySelector('[data-plan-bot]').click();
    await wait('.inspected .step-goal canvas');
    check(find('[data-account="A Pirate"] progress').value === 2858,'Roster goal');
    card.querySelector('[data-bank]').click();
    const search = await wait('.inspected .inspection-body input');
    search.value = 'shark';
    search.dispatchEvent(new Event('input'));
    check(card.querySelectorAll('.inspect-item').length===1 && !!card.querySelector('[aria-label="Transfer Shark"]'), 'Inspector search');
    card.querySelector('[data-plan-bot]').click();
    await wait('.inspected .step-goal canvas');
    find('#fleet-map-open').click();
    await wait('#travel-map[open] #map-roster button');
    const boxes = document.querySelectorAll('#map-roster input');
    check(boxes.length === 2, 'Travel party candidates');
    boxes.forEach(box => box.click());
    check(!find('#daily-dialog').open && find('#map-party').textContent.includes('2'), 'Inline travel party count');
    find('#map-party-clear').click();
    check(!find('#map-roster input:checked'), 'Clear party');
    find('#map-party-all').click();
    check(document.querySelectorAll('#map-roster input:checked').length===2, 'Select all travelers');
    check(getComputedStyle(find('#map-roster')).overflowY==='visible' &&
        find('#travel-map').scrollHeight<=find('#travel-map').clientHeight+1,'Only map info scrolls');
    check(find('#travel-map').scrollWidth<=find('#travel-map').clientWidth,'Map overflow');
    find('#map-close').click();
    if (!document.documentElement.dataset.smoke) {
        document.documentElement.dataset.smoke = 'passed';
        document.title = 'PASS · Inspector';
    }
})().catch(fail);
`;
process.stdout.write(fleetPage({
    nonce:'smoke', refreshSeconds:60, displayTimeZone:'UTC', questCatalog:[],
    fleetStyle:await Bun.file(new URL('dashboard-fleet.css', import.meta.url)).text(),
    controls:[fixture, await buildFleetControls(import.meta.dir), checks].join('\n'),
    data:{checkedAt, supportsTemporaryCommands:true, bots:Array.from({length:9}, (_,i) => ({
        name:i ? 'Scout ' + i : 'A Pirate', status:'Online' as const, clientLocation:'VPS' as const,
        activity:'—', location:'X 3185, Z 3436 · Plane 0', lastActivity:null,
        plan:i ? undefined : {status:'paused' as const,index:0,length:4,label:'Chop and bank yew logs'},
    }))},
}));
