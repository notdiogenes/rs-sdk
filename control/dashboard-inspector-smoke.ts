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
const catalog = planCatalog.filter(entry => [...tasks, 'pickpocket-heroes', 'train-cows', 'cooks-assistant', 'train-magic', 'rune-mysteries', 'death-plateau', 'troll-stronghold'].includes(entry.id));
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
const snapshot = document.documentElement.cloneNode(true);
snapshot.querySelector('script[data-revision]').textContent = '';
const reads = [];
const replies = ${JSON.stringify(replies)};
const jobs = [
    ['pickpocket-heroes',{type:'shark-stock-low',quantity:250}],
    ['train-cows',{type:'melee-levels',levels:{Attack:70,Strength:75,Defence:60}}],
    ['pickpocket-heroes',{type:'level',skill:'Thieving',level:90}],
    ['fish-sharks-guild-cook',{type:'minutes',minutes:60}],
    ['cooks-assistant',{type:'complete'}],
    ['chop-yew-bank',{type:'forever'}],
    ['fish-sharks-guild-cook',{type:'bank-stock',quantity:2000}],
    ['pickpocket-heroes',{type:'shark-stock-low',quantity:250}],
];
const art = '${Buffer.from(await Bun.file(new URL('./dashboard-items.webp', import.meta.url)).arrayBuffer()).toString('base64')}';
const mapSheet = '${images.get(sheets[0].id)!.toString('base64')}';
function fail(error) {
    document.documentElement.dataset.smoke = 'failed';
    document.title = 'FAIL · ' + error;
}
window.addEventListener('error', event => fail(event.message));
window.addEventListener('unhandledrejection', event => fail(event.reason));
let browserLocation;
window.open = () => ({location:{replace(url){browserLocation=url}}});
const fixtureFetch = async (url, options, internal = false) => {
    const query = new URL(url, 'https://fixture.invalid').searchParams;
    const view = query.get('view');
    if (options?.method === 'POST') {
        if (view === 'browser' && query.get('bot') === 'Scout 1' && JSON.parse(options.body).action === 'ticket')
            return Response.json({key:'fixture-ticket'});
        fail('Unexpected write'); throw Error('Unexpected write');
    }
    if (view === 'runtime-groups' && query.get('bot') === 'Scout 1')
        return Response.json({groups:[{id:'fixture',name:'Example'}]});
    if (query.has('snapshotAfter')) return new Response(snapshot.outerHTML);
    if (view === 'fleet-readings') {
        const scope = query.get('scope');
        reads.push('batch:' + scope);
        const names = query.getAll('bot');
        const known = JSON.parse(query.get('known') || '{}');
        const rows = {}, versions = {};
        for (const name of names) {
            const read = v => fixtureFetch('/bots/activity?view=' + v + '&bot=' + encodeURIComponent(name),undefined,true).then(r => r.json());
            const [data,bank,pack,gear] = await Promise.all([read('plan'),read('bank'),read('inventory'),read('equipment')]);
            delete data.catalog; delete data.skills;
            const row = {data:scope === 'plans' ? data : undefined,bank:bank.bank,pack,gear};
            const version = JSON.stringify(row);
            let hash = 2166136261;
            for (let i=0;i<version.length;i++) hash = Math.imul(hash ^ version.charCodeAt(i),16777619);
            versions[name] = String(hash >>> 0);
            if (known[name] !== versions[name]) rows[name] = row;
        }
        return Response.json({rows,versions,catalogVersion:scope,sharedVersion:scope,
            catalog:scope === 'plans' ? replies.plan.catalog : replies.command.catalog,
            shared:scope === 'plans' ? {skills:[]} : replies.command});
    }
    if (!internal && (view === 'plan' || view === 'bank')) reads.push(view + ':' + query.get('bot'));
    if (view === 'plan' && query.get('bot') === 'Scout 1' && window.magicFixture) {
        if (window.altar) return Response.json({...replies.plan,observed:{
            levels:{Magic:46,Runecraft:window.altar,Agility:15},experience:{Magic:25237,Runecraft:window.altar===53?42812:43437},
            quests:{7335:'complete',8438:'complete',191:'complete'}},
            plan:{status:'running',revision:'magic',index:0,history:{0:{parent:'runecraft',rows:[]}},
                steps:[{task:'train-magic',finish:{type:'level',skill:'Magic',level:99},requirements:[]}]}});
        return Response.json({...replies.plan, observed:{
            levels:{Magic:46,Runecraft:20,Agility:15},experience:{Magic:25237,Runecraft:window.runecraftXP || 3105},
            quests:{7335:'complete',8438:'in-progress',191:'not-started'}},
            plan:{status:'blocked',revision:'magic',questEvidence:{8438:['started','delivery','map']},index:0,history:{0:{rows:[
                {title:'Craft Mind runes',image:558,count:51,unit:'crafted'},
                {title:'Death Plateau',image:'Quests',task:'death-plateau',state:'Running',parent:'law-quests',
                    children:[{title:'10 × Bread',image:'inventory'}]},
            ]}},steps:[
                {task:'train-magic',finish:{type:'level',skill:'Magic',level:99},requirements:[]},
                replies.plan.plan.steps[1]
            ]}});
    }
    if (view === 'plan' && query.get('bot')?.startsWith('Scout ')) {
        const i = Number(query.get('bot').split(' ')[1]);
        const [task,finish] = jobs[i-1];
        const repeat = i===1 || i===8;
        const previous = {task:'fish-sharks-guild-cook',finish:{type:'bank-stock',quantity:2000}};
        return Response.json({...replies.plan, observed:{
            levels:{Attack:52,Strength:62,Defence:55,Thieving:85},quests:{7333:'in-progress'},
            experience:{Attack:38000,Strength:78000,Defence:47000,Thieving:380000},carried:{385:3}},
            sharkBank:{at:Date.now(),count:i===1?1050:300},plan:{status:'running',revision:'two',
            elapsedMs:1500000, progress:{produced:325,elapsed:1800000,milestones:['Collected Egg']},
            index:repeat?1:0, steps:repeat?[previous,{task,finish}]:[{task,finish}],
            repeat:repeat?{type:'forever'}:undefined,cycles:4}});
    }
    if (view === 'item-art' || query.has('sheet'))
        return new Response(Uint8Array.from(atob(view === 'item-art' ? art : mapSheet), c => c.charCodeAt(0)));
    return new Response(JSON.stringify(query.has('session') ? {signedIn:true, configured:true} : replies[view] ?? {}));
};
window.fetch = fixtureFetch;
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
    async function until(test, message) {
        for (let i = 0; i < 200 && !test(); i++) await new Promise(r => setTimeout(r, 40));
        check(test(), message);
    }
    await wait('[data-select-bot="A Pirate"]');
    await until(() => document.querySelectorAll('[data-account] .roster-goal').length >= 9 &&
        [...document.querySelectorAll('[data-account]')].every(row => row.querySelector('.roster-goal')), 'Preload all nine');
    const desk = (await wait('fleet-roster')).shadowRoot;
    const activate = act => desk.querySelector('[data-act="' + act + '"]').click();
    check(desk.querySelectorAll('.row').length===9, 'Roster accounts');
    const selectedTab = () => desk.querySelector('.tabs [aria-pressed="true"]')?.textContent;
    const restored = sessionStorage.getItem('smoke-expected-tab');
    if (restored) {
        activate('account:0');
        check(selectedTab()===restored, 'Restore '+restored+' after page reload');
        document.documentElement.dataset.smoke = 'passed';
        document.title = 'PASS · Restored '+restored;
        return;
    }
    check(selectedTab()==='Plan', 'Default to Plan in a fresh session');
    check(reads.filter(r => r === 'batch:plans').length === 2 &&
        !reads.some(r => r.startsWith('plan:') || r.startsWith('bank:')), 'Selected plan then one shared batch for the rest of the fleet');
    if (innerWidth <= 880) {
        const host = desk.host;
        host.scrollTop = host.scrollHeight;
        const offset = host.scrollTop;
        activate('account:8');
        const inspector = desk.querySelector('#inspector');
        const pane = desk.querySelector('#content');
        check(desk.querySelector('#fleet').inert && desk.querySelector('header').inert, 'Only the account is interactive');
        check(inspector.getBoundingClientRect().top === 0 && inspector.clientHeight <= innerHeight + 1,
            'Account fills the visible screen');
        for (const tab of [0,1,2,3,4]) {
            activate('tab:'+tab);
            check(pane.scrollWidth <= pane.clientWidth + 1 && inspector.scrollWidth <= inspector.clientWidth + 1,
                'No horizontal overflow on mobile tab '+tab);
        }
        activate('back');
        check(host.scrollTop === offset && desk.activeElement?.dataset.act === 'account:8',
            'Back restores the tapped row and list position');
        check(!desk.querySelector('#fleet').inert && !desk.querySelector('header').inert, 'Roster controls work after Back');
    }
    activate('account:0');
    const map = desk.querySelector('#miniMap');
    for (const action of ['travel','banking','trade','commands','browser']) {
        const button = desk.querySelector('#identity [data-act="quick:' + action + '"]');
        check(button && button.offsetWidth && !button.disabled, 'Inspector exposes ' + action);
    }
    for (const action of ['quick:travel','fullmap']) {
        activate(action);
        await until(() => find('#travel-map').open && find('#map-origin').textContent.includes('A Pirate'),
            'Open interactive map for the inspected account');
        check(find('#map-apply').textContent === 'Review travel', 'Solo route');
        find('#map-close').click();
        await new Promise(resolve => setTimeout(resolve, 0));
    }
    for (const [i,selector,count] of [[1,'.bagitem',28],[2,'.bankitem',4],[3,'.socket',11]]) {
        activate('tab:'+i);
        await until(()=>desk.querySelectorAll(selector).length===count, 'Slots in tab '+i);
        check(desk.querySelector('#miniMap')===map, 'Map persists across tabs');
    }
    activate('tab:0');
    await until(()=>desk.querySelector('.step'), 'Goal progression');
    const disclosure = desk.querySelector('button.step');
    if (disclosure) {
        disclosure.click();
        check(desk.querySelector('.opened .explain, .opened + .nested'), 'Useful inline step details');
    }
    check(!desk.querySelector('div.step[data-act]') && !find('#desk-list .goal-detail'), 'Static steps and inline evidence');
    const pane = desk.querySelector('#content');
    if (innerWidth <= 880) {
        pane.scrollTop = pane.scrollHeight;
        const offset = pane.scrollTop;
        activate('tab:1');
        activate('tab:0');
        check(Math.abs(pane.scrollTop - offset) <= 1, 'Return to the same plan position after inspecting inventory');
    }
    check(getComputedStyle(pane).overscrollBehaviorY === 'contain', 'Stop scroll chaining at plan boundaries');
    if (innerWidth > 880 && innerHeight >= 600) {
        const search = desk.querySelector('#search');
        search.value = desk.querySelector('#identity h2').textContent;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        check(desk.querySelectorAll('.row').length === 1, 'Filter to one account');
        const host = desk.host;
        const height = host.scrollHeight;
        if (desk.querySelector('[data-act="expand"]')) activate('expand');
        check(host.scrollHeight === height && height <= host.clientHeight + 1,
            'Changing plan expansion never makes a short roster scroll');
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (innerWidth <= 880) activate('back');
    desk.querySelector('[data-id="0"]').click();
    desk.querySelector('[data-id="1"]').click();
    check(find('#selected-names').textContent === 'A Pirate · Scout 1', 'Same selection in account tools');
    activate('team:travel');
    await until(() => find('#travel-map').open && find('#map-apply').textContent.includes('· 2'), 'Travel for both checked names');
    find('#map-roster input:checked').click();
    check(find('#map-apply').textContent === 'Review travel', 'One remaining checkbox uses solo review');
    find('#map-close').click();
    activate('clear');
    activate('quick:activity');
    await wait('#daily-dialog[open] .event-log');
    find('[data-daily-close]').click();
    const selectBot = name => {
        if (find('#account-tools').open) find('[data-close-tools]').click();
        if(desk.host.hasAttribute('inspecting')) activate('back');
        const button = [...desk.querySelectorAll('.name')].find(b=>b.querySelector('strong')?.textContent===name);
        check(button,'Missing account '+name);
        button.click();
        activate('quick:tools');
        check(find('#account-tools').open && find('#account-tools h2').textContent.endsWith(name),'Focused account tools');
    };
    const detail = find('#account-tools');
    const initialReads = reads.filter(r => r !== 'batch:items').length;
    for (const name of ['A Pirate', ...jobs.map((_,i)=>'Scout '+(i+1))]) {
        selectBot(name);
        check(find('.inspected')?.dataset.name === name && find('.inspected .step-goal'), 'Synchronous plan ' + name);
        find('[data-close-tools]').click();
        if(innerWidth<=880) activate('back');
    }
    check(reads.filter(r => r !== 'batch:items').length === initialReads, 'Selecting a warm plan made a request');
    desk.host.scrollTop = 0;
    activate('visible');
    const bar = desk.querySelector('footer.selected').getBoundingClientRect();
    check(bar.bottom <= innerHeight + 1 && bar.top >= 0, 'Group actions visible without scrolling');
    activate('team:compare');
    const comparison = await wait('.compare-scroll');
    check(comparison.querySelectorAll('thead th').length === 10, 'Skill and nine accounts');
    check(innerWidth < 1280 || comparison.scrollWidth <= comparison.clientWidth, 'Desktop skill columns clipped');
    check(document.body.scrollWidth <= innerWidth, 'Comparison overflow');
    find('[data-daily-close]').click();
    activate('clear');
    selectBot('A Pirate');
    const card = await wait('.inspected[data-name="A Pirate"]');
    const box = selector => card.querySelector(selector).getBoundingClientRect();
    await wait('.inspected [data-art] canvas');
    check(card.querySelectorAll('.card-links button').length === 5, 'Account views');
    check(!box('.desk-map').width && box('.card-links').bottom < box('.step-title').top, 'Plan follows tools without a second map');
    check(card.querySelectorAll('.plan-next').length === 4 && card.querySelectorAll('.plan-next [data-art] canvas').length === 5, 'Queue art');
    check([...card.querySelectorAll('.plan-next .step-goal b')].map(e => e.textContent).join() === '28.6%,3.3%,26.7%', 'Goal percentages');
    const bankDetails = card.querySelector('.plan-next');
    check(bankDetails.querySelector('progress')?.value === 2858 &&
        bankDetails.textContent.includes('7,142 remaining'), 'Bank total and remaining shown together');
    const body = card.querySelector('.inspection-body');
    check(body.clientHeight >= body.scrollHeight - 1 && body.textContent.includes('222 banked'), 'Clipped queue');
    const resume = box('[data-resume-plan]'), travel = box('[data-travel-bot]'), trade = box('[data-command-bot]');
    check(resume.left < travel.left && travel.left < trade.left && resume.top === trade.top &&
        resume.top > card.querySelectorAll('.plan-next')[3].getBoundingClientRect().bottom, 'Actions');
    check(card.querySelector('.card-controls').open && box('[data-deliver]').width, 'Diagnostics and delivery');
    check(box('.health-readings').width && box('[data-history-bot]').width, 'Client controls');
    card.querySelector('summary').click();
    check(card.scrollWidth <= card.clientWidth && document.body.scrollWidth <= innerWidth, 'Horizontal overflow');
    const editor = card.querySelectorAll('.plan-next')[2];
    check(editor.getAttribute('aria-expanded') === 'false', 'Queued edits start closed');
    editor.click();
    const expanded = editor.nextElementSibling;
    check(!expanded.hidden && editor.getAttribute('aria-expanded') === 'true', 'Open queued edit');
    check(editor.querySelector('progress')?.value === 2667 && editor.textContent.includes('7,333 remaining') && !expanded.textContent.includes('7,333 remaining'), 'Remaining bank goal');
    expanded.querySelector('.queue-edit').click();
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
    await until(() => find('.inspected .step-goal')?.textContent.includes('No reading'), 'Refresh missing bank');
    const missing = await wait('.inspected .step-goal');
    check(missing.textContent.includes('No reading') && !card.querySelector('progress'), 'Missing stock shown as measured');
    replies.bank = bank;
    card.querySelector('[data-bank]').click();
    await wait('.inspected [data-tab=bank]');
    card.querySelector('[data-plan-bot]').click();
    await until(() => find('.inspected .step-goal progress')?.value === 2858, 'Refresh bank total');
    await wait('.inspected .step-goal canvas');
    check(find('[data-account="A Pirate"] progress').value === 2858,'Roster goal');
    card.querySelector('[data-bank]').click();
    const search = await wait('.inspected .inspection-body input');
    search.value = 'shark';
    search.dispatchEvent(new Event('input'));
    check(card.querySelectorAll('.inspect-item').length===1 && !!card.querySelector('[aria-label="Transfer Shark"]'), 'Inspector search');
    card.querySelector('[data-plan-bot]').click();
    await until(() => find('.inspected .step-goal progress')?.value === 2858, 'Refresh bank total');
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
    const expected = ['1,053', 'Strength', 'Thieving', '25 min', 'In progress', '650/h', '222', '303'];
    for (const [i,label] of expected.entries()) {
        const name = 'Scout ' + (i+1);
        const row = await wait('[data-account="' + name + '"] .roster-goal');
        if (i === 1) check(row.textContent === '3 targets' && row.parentElement.title.includes(label), 'Compact skill targets');
        else check(row.parentElement.textContent.includes(label), 'Roster ' + label);
        selectBot(name);
        const group = '.inspected[data-name="' + name + '"] ';
        const line = await wait(group + '.plan-next[data-milestone=Running] .step-goal');
        check(line.parentElement.textContent.includes(label), 'Card ' + label);
        if (!i) check(find(group + '.step-cycle').textContent.includes('Cycle 5') &&
            line.querySelector('b').textContent==='54.1%' && row.querySelector('b').textContent==='54.1%', 'Supply cycle');
        if (i===1) {
            check(line.parentElement.querySelectorAll('progress').length===3, 'Three skill bars');
            check(find(group + '.plan-action').textContent.includes('NowPreparing equipment'), 'Fresh script phase');
        }
        check(document.body.scrollWidth<=innerWidth, 'Progress overflow ' + name);
        if (find('#desk-back').offsetWidth) find('#desk-back').click();
    }
    window.magicFixture = true;
    const scoutGoal = () => find('[data-account="Scout 1"] .roster-goals').textContent;
    find('#refresh').click();
    await until(() => scoutGoal().includes('Magic'), 'Unselected bot updated in background');
    const warmReads = reads.filter(r => r !== 'batch:items').length;
    selectBot('Scout 1');
    const magic = '.inspected[data-name="Scout 1"] ';
    check(find(magic + '[data-more]') && reads.filter(r => r !== 'batch:items').length === warmReads, 'Forecast ready before selection');
    const more = await wait(magic + '[data-more]');
    const rows = () => [...document.querySelectorAll(magic + '.plan-next:not([hidden])')];
    check(rows().length === 6 && more.textContent === 'Show fewer', 'Full forecast plus saved step');
    check(rows().slice(0,-1).every(row => !row.hasAttribute('aria-expanded') ||
        row.getAttribute('aria-expanded') === 'true' && !row.nextElementSibling.hidden),
        'All first-level goals open together');
    check(!find(magic + '.child-details[open]') && rows().at(-1).getAttribute('aria-expanded') === 'false',
        'All nested details and saved edits start closed');
    const law = rows().find(row => row.textContent.includes('Unlock Law runes'));
    check(law?.querySelector('progress').value === 0 && law.textContent.includes('Blocked'), 'Law progress');
    const children = law.nextElementSibling;
    check(!children.hidden && children.querySelectorAll(':scope > .child-row').length === 3 &&
        children.querySelector('ul[aria-label="Death Plateau"]')?.textContent.includes('Receive the secret route mapCompleted100%') &&
        children.textContent.includes('10 × Bread') &&
        children.textContent.includes('Death PlateauBlocked') && children.textContent.includes('Troll StrongholdPlanned'),
        'Named nested quests');
    check(!children.querySelector('button:not(.goal-inspect)') && !find('#plan-dialog[open]'), 'Forecast is read only');
    check(!children.querySelector('.child-row .goal-inspect[aria-pressed=true]'), 'No automatic details');
    const checkpoint = children.querySelector('.child-details');
    check(checkpoint && !checkpoint.open, 'Collapse longer milestone lists');
    checkpoint.querySelector('summary').click();
    check(checkpoint.open && document.body.scrollWidth<=innerWidth, 'Nested queue overflow');
    if (innerWidth > 950) {
        detail.scrollTop = detail.scrollHeight;
        check(getComputedStyle(detail).overscrollBehaviorY === 'contain', 'Contain detail scrolling');
        check(detail.scrollTop > 0 && detail.clientHeight < innerHeight, 'Scroll long plans inside the inspector');
        detail.scrollTop = 0;
    }
    const currentStage = checkpoint.querySelector('[aria-current="step"]');
    check(currentStage?.textContent.includes('Verify the secret route') &&
        currentStage.textContent.includes('Blocked') && checkpoint.querySelectorAll('.stage-track .current').length === 1,
        'Current objective and stage position');
    check(checkpoint.querySelector('.stage-future') && checkpoint.textContent.includes('Report to DenulthPlanned'),
        'Next steps include the final hand-in');
    const planned = children.querySelector('ul[aria-label="Troll Stronghold"]');
    check(planned.querySelectorAll('.stage-future').length === 6 && !planned.querySelector('[aria-current]'),
        'A future quest shows its whole route');
    rows()[0].click();
    check(!children.hidden && rows()[0].nextElementSibling.hidden && checkpoint.open, 'Collapse goals independently');
    more.click();
    check(rows().length === 4 && !children.hidden && checkpoint.open, 'Short forecast retains Law details');
    more.click();
    check(rows().length === 6 && rows()[0].nextElementSibling.hidden, 'Restore full list and keep manual choices');
    rows()[0].click();
    check(!children.hidden && rows()[0].getAttribute('aria-expanded') === 'true', 'Multiple open goals');
    check(rows()[0].textContent.includes('Unlock rune essence miningCompleted100%') &&
        rows()[0].nextElementSibling.textContent.includes('Quest completeCompleted100%'), 'Shared mining unlock');
    const strike = rows()[1].textContent;
    check(!strike.includes('51 crafted100%') && !strike.includes('Rune Mysteries'), 'No incidental crafting');
    rows().at(-1).click();
    check(rows().at(-1).nextElementSibling.querySelector('.queue-edit').title.includes('Edit step 2') &&
        !children.hidden && checkpoint.open, 'Saved step index and independent goal disclosures');
    rows()[0].click();
    // A new reading for this revision must not reset either level of disclosure.
    window.runecraftXP = 3110;
    find('#refresh').click();
    await until(() => !children.isConnected && rows().some(row => row.textContent.includes('3,110')), 'Same-plan refresh');
    const restoredLaw = rows().find(row => row.textContent.includes('Unlock Law runes'));
    check(rows()[0].nextElementSibling.hidden && !restoredLaw.nextElementSibling.hidden &&
        restoredLaw.nextElementSibling.querySelector('.child-details').open, 'Preserve manual expansion choices');
    if (innerWidth > 950) {
        detail.scrollTop = 150;
        selectBot('A Pirate');
        check(detail.scrollTop === 0, 'Start a newly selected bot at the top');
        selectBot('Scout 1');
    }
    const runningGoal = () => rows().filter(row => row.dataset.milestone==='Running').map(row=>row.textContent);
    window.altar = 53;
    find('#refresh').click();
    await until(() => runningGoal().length===1 && runningGoal()[0].includes('Train Runecraft to 54'), 'Air altar training');
    check(rows().at(-1).textContent.includes('Train Magic to 99Planned'), 'Keep final goal planned');
    find(magic + '[data-more]').click();
    check(runningGoal()[0].includes('42,812'), 'Compact list keeps active objective');
    find(magic + '[data-more]').click();
    window.altar = 54;
    find('#refresh').click();
    await until(() => runningGoal().length===1 && runningGoal()[0].includes('Train Magic to 99'), 'Return to Magic');
    check(rows().some(row => row.textContent.includes('Train Runecraft to 54Completed100%')), 'Retain Runecraft completion');
    window.magicFixture = false;
    find('#refresh').click();
    check(find(magic + '[data-more]'), 'Keep current plan visible during refresh');
    await until(() => find('[data-account="Scout 1"] .roster-goals').title.includes('Cycle 5') && find(magic + '.step-cycle'), 'Refresh open plan in place');
    const tools = find('#account-tools');
    check(tools.scrollWidth <= tools.clientWidth + 1,'Account tools fit');
    const scoped = selector => {
        const button = tools.querySelector('.inspected '+selector);
        check(button?.offsetWidth, 'Reachable '+selector);
        button.click();
    };
    scoped('[data-runtime-bot]');
    await wait('#runtime-dialog[open] option[value="fixture"]');
    check(find('#runtime-title').textContent.endsWith('Scout 1'),'Runtime owner');
    find('#runtime-close').click();
    scoped('[data-audit-bot]');
    await wait('#audit-dialog[open]');
    check(find('#audit-bot').value==='Scout 1','Audit owner');
    find('#audit-dialog [data-close]').click();
    scoped('[data-open-game]');
    await until(()=>browserLocation==='/bots/activity?view=browser&bot=Scout%201#fixture-ticket','Mock browser handoff');
    find('[data-close-tools]').click();
    if (innerWidth <= 880) activate('back');
    check(!desk.host.hidden && find('#desk-layout').hidden, 'One signed-in roster');
    if (!document.documentElement.dataset.smoke) {
        document.documentElement.dataset.smoke = 'passed';
        document.title = 'PASS · Inspector';
    }
})().catch(fail);
`;
process.stdout.write(fleetPage({
    nonce:'smoke', refreshSeconds:60, displayTimeZone:'UTC', questCatalog:[],
    taskActivity:new Map([['Scout 2',{at:checkedAt,reason:'Preparing equipment'}]]),
    fleetStyle:await Bun.file(new URL('dashboard-fleet.css', import.meta.url)).text(),
    controls:[fixture, await buildFleetControls(import.meta.dir), checks].join('\n'),
    data:{checkedAt, supportsTemporaryCommands:true, bots:Array.from({length:9}, (_,i) => ({
        name:i ? 'Scout ' + i : 'A Pirate', status:'Online' as const, clientLocation:'VPS' as const,
        control:i===2 ? {bot:'Scout 2',running:true,startedAt:checkedAt} : undefined,
        activity:'—', location:'X 3185, Z 3436 · Plane 0', lastActivity:null,
        plan:i ? {status:'running' as const, index:0, length:1, label:'Activity ' + i} : {status:'paused' as const,index:0,length:4,label:'Chop and bank yew logs'},
    }))},
}));
