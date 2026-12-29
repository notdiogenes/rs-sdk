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
let browserLocation, finishStop;
const travelStopsSent = [];
window.open = () => ({location:{replace(url){browserLocation=url}}});
const fixtureFetch = async (url, options, internal = false) => {
    const query = new URL(url, 'https://fixture.invalid').searchParams;
    const view = query.get('view');
    if (options?.method === 'POST') {
        if (view === 'browser' && query.get('bot') === 'Scout 1' && JSON.parse(options.body).action === 'ticket')
            return Response.json({key:'fixture-ticket'});
        if (view === 'command' && JSON.parse(options.body).action === 'stop-command') {
            travelStopsSent.push([query.get('bot'), JSON.parse(options.body).commandId]);
            return new Promise(resolve => { finishStop = resolve; });
        }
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
    const back = async () => {
        if (!desk.host.hasAttribute('inspecting')) return;
        activate('back');
        await until(() => !desk.host.hasAttribute('inspecting'), 'Return to roster');
    };
    check(desk.querySelectorAll('.row').length===9, 'Roster accounts');
    const bankIcon = desk.querySelector('.tabs [data-act="tab:2"] > svg.ic > path');
    check(bankIcon && bankIcon.getAttribute('d') === desk.querySelector('nav [data-act="quick:stock"] > svg.ic > path')?.getAttribute('d'),
        'Bank tab uses the existing bank building icon');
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
        await back();
        check(host.scrollTop === offset && desk.activeElement?.dataset.act === 'account:8',
            'Back restores the tapped row and list position');
        check(!desk.querySelector('#fleet').inert && !desk.querySelector('header').inert, 'Roster controls work after Back');
    }
    activate('account:0');
    const map = desk.querySelector('#miniMap');
    for (const action of ['travel','trade','collect','browser']) {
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
            'Changing plan expansion never makes a short roster scroll '+[host.scrollHeight,height,host.clientHeight,...['#app','header','#planner-update','#shell','#fleet','#inspector','#content','#divider'].map(sel=>{const el=desk.querySelector(sel),r=el.getBoundingClientRect();return sel+':'+Math.round(r.height)+'@'+Math.round(r.top)+'|'+getComputedStyle(el).height})]);
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (innerWidth <= 880) await back();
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
    const selectBot = async name => {
        await back();
        const button = [...desk.querySelectorAll('.name')].find(b=>b.querySelector('strong')?.textContent===name);
        check(button,'Missing account '+name);
        button.click();activate('tab:0');
    };
    const initialReads = reads.filter(r => r !== 'batch:items').length;
    for (const name of ['A Pirate', ...jobs.map((_,i)=>'Scout '+(i+1))]) {
        await selectBot(name);
        check(desk.querySelector('#identity h2').textContent===name && desk.querySelector('#content .group'), 'Synchronous plan ' + name);
        if(innerWidth<=880) await back();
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
    await selectBot('A Pirate');
    activate('edit');
    await wait('#plan-dialog[open]');
    check(find('#plan-save'),'Plan editor remains reachable');
    find('#plan-close').click();
    const queuedEdit=desk.querySelector('[data-act^="edit-step:"]');
    check(queuedEdit,'Queued finish editor on Plan tab');
    queuedEdit.click();await wait('#plan-dialog[open] [data-index] .plan-step-label[aria-expanded=true]');
    check(find('#plan-dialog').classList.contains('finish-only'),'Focused finish editor directly from roster');find('#plan-close').click();
    activate('tab:2');
    await until(()=>desk.querySelector('#find'),'Bank reading');
    const bankSearch=desk.querySelector('#find');
    bankSearch.value='shark';bankSearch.dispatchEvent(new Event('input',{bubbles:true}));
    check(desk.querySelectorAll('.bankitem').length===1,'Visual bank search');
    desk.querySelector('.bankitem').click();
    check(desk.querySelector('#readout').textContent.includes('Shark'),'Select search result');
    activate('tab:0');
    const expected = ['1,053', 'Strength', 'Thieving', '25 min', 'In progress', '650/h', '222', '303'];
    for (const [i,label] of expected.entries()) {
        const name = 'Scout ' + (i+1);
        const row = await wait('[data-account="' + name + '"] .roster-goal');
        if (i === 1) check(row.textContent === '3 targets' && row.parentElement.title.includes(label), 'Compact skill targets');
        else check(row.parentElement.textContent.includes(label), 'Roster ' + label);
        await selectBot(name);
        check(desk.querySelector('#content .group'),'Plan for '+name);
        check(document.body.scrollWidth<=innerWidth, 'Progress overflow ' + name);
    }
    window.magicFixture = true;
    const scoutGoal = () => find('[data-account="Scout 1"] .roster-goals').textContent;
    find('#refresh').click();
    await until(() => scoutGoal().includes('Magic'), 'Unselected bot updated in background');
    const warmReads = reads.filter(r => r !== 'batch:items').length;
    await selectBot('Scout 1');
    check(reads.filter(r => r !== 'batch:items').length === warmReads, 'Forecast ready before selection');
    const groups=()=>[...desk.querySelectorAll('#content .group')];
    await until(()=>groups().some(g=>g.textContent.includes('Unlock Law runes')),'Law rune forecast');
    window.runecraftXP = 3110;
    find('#refresh').click();
    await until(()=>desk.querySelector('#content').textContent.includes('3,110'),'Same-plan refresh');
    window.altar = 53;
    find('#refresh').click();
    await until(()=>groups().some(g=>g.textContent.includes('Train Runecraft to 54')&&g.textContent.includes('Running')),'Air altar training');
    window.altar = 54;
    find('#refresh').click();
    await until(()=>groups().some(g=>g.textContent.includes('Train Magic to 99')&&g.textContent.includes('Running')),'Return to Magic');
    window.magicFixture = false;
    find('#refresh').click();
    await until(() => find('[data-account="Scout 1"] .roster-goals').title.includes('Cycle 5'), 'Refresh open plan in place');
    const scoped = key => {
        activate('account-tools');
        const menu=desk.querySelector('#action-menu');
        check(menu&&menu.getBoundingClientRect().right<=innerWidth+1,'Tools dropdown fits');
        activate('tool:'+key);
        check(!desk.querySelector('#action-menu')&&!find('#account-tools'),'No duplicate tools dialog');
    };
    scoped('runtime');
    await wait('#runtime-dialog[open] option[value="fixture"]');
    check(find('#runtime-title').textContent.endsWith('Scout 1'),'Runtime owner');
    find('#runtime-close').click();
    scoped('audit');
    await wait('#audit-dialog[open]');
    check(find('#audit-bot').value==='Scout 1','Audit owner');
    find('#audit-dialog [data-close]').click();
    const travel = {id:'trip',bot:'Scout 1',status:'running',command:{action:'travel',x:3100,y:3200},message:'Walking'};
    const stop = () => desk.querySelector('[data-act="stop-travel"]');
    const showTrip = async (command, visible, canStopCommand = true) => {
        Object.assign(replies.command, {canStopCommand,commands:[{bot:travel.bot,command}]});
        find('#refresh').click();
        await until(()=>!!stop()===visible, 'Travel control visibility for '+command.status);
    };
    await showTrip(travel,true);
    check(stop().textContent==='Stop travel' && stop().offsetWidth && !stop().disabled &&
        !desk.querySelector('[data-act="quick:travel"]'), 'One direct stop control');
    await selectBot('A Pirate');
    check(!stop(), 'Travel stop only on the issuing bot');
    await selectBot('Scout 1');
    activate('stop-travel');
    check(stop().disabled && stop().textContent==='Stopping…','Pending stop disabled');
    stop().click();
    check(JSON.stringify(travelStopsSent)==='[["Scout 1","trip"]]' && !find('dialog[open]'), 'Direct stop once without opening the editor');
    finishStop(Response.json({error:'Try again'}, {status:409}));
    await until(()=>!stop()?.disabled && desk.querySelector('#travel-stop-error').textContent==='Try again','Retry failed stop');
    activate('stop-travel');
    const stopped = {...travel,status:'stopped'};
    replies.command.commands[0].command=stopped;
    finishStop(Response.json({command:stopped}));
    await until(()=>!stop() && desk.querySelector('[data-act="quick:travel"]'), 'Travel returns after stop');
    await showTrip({...travel,status:'waiting'},true);
    await showTrip(travel,false,false);
    const queue = {...travel,id:'queue',sequence:{id:'queue',position:1,total:2}};
    await showTrip(queue,true);
    const confirmStop = window.confirm;
    let question;
    window.confirm = message => { question=message; return false };
    activate('stop-travel');
    check(question.includes('remaining actions') && travelStopsSent.length===2 && !stop().disabled,
        'Declining a queue stop leaves travel running');
    window.confirm = () => true;
    activate('stop-travel');
    window.confirm = confirmStop;
    check(travelStopsSent.at(-1)[1]==='queue', 'Stop the active travel queue');
    const stopping={...queue,stopping:true};
    replies.command.commands[0].command=stopping;
    finishStop(Response.json({command:stopping}));
    await new Promise(resolve => setTimeout(resolve, 50));
    check(stop().disabled,'Server still stopping');
    await showTrip({...queue,command:{action:'visit-bank'}},false);
    await showTrip(travel,true);
    await showTrip({...stopped,resuming:true},false);
    activate('quick:browser');
    await until(()=>browserLocation==='/bots/activity?view=browser&bot=Scout%201#fixture-ticket','Mock browser handoff');
    if (innerWidth <= 880) await back();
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
