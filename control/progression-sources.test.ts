import { expect, test } from 'bun:test';
import { basename } from 'node:path';
import ts from 'typescript';
import { buildFleetControls } from './dashboard-presentation';
import { handleWorkerRequest, type DashboardWorkerApiRuntime } from './dashboard-worker-api';
import { parseSteps } from './dashboard-plan';
import { planCatalog } from './dashboard-task-catalog';
import { controllerProgression } from './controller-progression';
import { planMilestones, queueChildren } from './dashboard-plan-stages';
import { renderPlan } from './dashboard-roster-plan';
import { detailText, explainGoals } from './dashboard-goal-work';
import { explainSignal } from './activity-explanation-contract';

// Check the actual transitive bundle, so adding a new helper cannot put
// producer code back into a browser. Quantity also occurs on item commands.
function proseFields(path:string, source:string) {
    const tree = ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
    const violations:string[] = [];
    function visit(node:ts.Node) {
        const pair = ts.isPropertyAssignment(node) ? [node.name,node.initializer] :
            ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                ts.isPropertyAccessExpression(node.left) ? [node.left.name,node.right] : [];
        const [name,value] = pair;
        if (name && value) {
            const key=name.getText(tree).replace(/['"]/g,'');
            const literal=ts.isStringLiteralLike(value) || ts.isTemplateExpression(value);
            if (['purpose','decision','outcome','plannerNote','help'].includes(key) ||
                key==='quantity' && literal ||
                key==='explanation' && (literal || ts.isObjectLiteralExpression(value)))
                violations.push(basename(path)+' line '+(1+tree.getLineAndCharacterOfPosition(name.getStart()).line));
        }
        ts.forEachChild(node,visit);
    }
    visit(tree);
    return violations;
}

test('the browser bundle and audit reader cannot author explanations or import producers',async()=>{
    expect(proseFields('example.js',"row.explanation = { purpose: 'Invented' }")).toHaveLength(2);
    const issues:string[]=[];
    const check=async(path:string)=>{
        if (['activity-explanations.ts','artisan-progression.ts','controller-progression.ts'].includes(basename(path)))
            issues.push(path);
        const code=await Bun.file(path).text();
        issues.push(...proseFields(path,code));
        return code;
    };
    await buildFleetControls(import.meta.dir,check);
    for (const file of ['dashboard-audit-report.ts','dashboard-task-catalog.ts','dashboard-supply-finish.ts'])
        await check(import.meta.dir+'/'+file);
    expect(issues).toEqual([]);
},15000);

const task='fletch-yew-strung-longbow-bank';
const finish={type:'level',skill:'Fletching',level:99} as const;
const step={task,finish};
const observed={levels:{Fletching:26,Woodcutting:53},experience:{Fletching:5750}};
const wood={task:'train-woodcutting',finish:{...finish,skill:'Woodcutting'} as const};
const plan={steps:[step,wood],index:0,status:'running',history:{0:{cursor:{run:'one'},rows:[]}}};

test('both worker endpoints derive the same routes without persisting them or leaking bank contents',async()=>{
    const items=[{id:1521,count:17},{id:123456,count:76543}];
    const runtime={
        botProfile:async()=>({name:'Scout'}), botRoster:{}, sessions:{authenticate:async()=>'fixture'},
        plans:{get:()=>plan}, recordStats:()=>({skills:observed,bank:{items}}),
    } as unknown as DashboardWorkerApiRuntime;
    const get=async(view:string)=>{
        const response=await handleWorkerRequest(new Request('https://fleet.test/bots/activity?bot=Scout&view='+view),runtime);
        expect(response.status).toBe(200);
        return response.json();
    };
    const single=await get('plan');
    const fleet=await get('fleet-readings&scope=plans');
    const projections=fleet.rows.Scout.data.progression;
    expect(projections).toEqual(single.progression);
    expect(projections[0].route.prep[0].explanation.quantity).toContain('oak logs × 17');
    expect(projections[1].route.rows[0].detail).toBe('Woodcutting 53 → 99');
    expect(JSON.stringify(fleet.rows.Scout)).not.toContain('76543');
    expect(single.plan).toEqual(plan);
    expect(single.plan.steps[0]).toEqual({task,finish});
    items.length=0;
    const next=await get('fleet-readings&scope=plans');
    expect(next.versions.Scout).not.toBe(fleet.versions.Scout);
    expect(next.rows.Scout.data.progression[0].route.prep[0].explanation.quantity).toContain('oak logs × 0');
    expect(controllerProgression([step],observed)[0]?.route?.prep[0]?.explanation.quantity).toBeUndefined();
});

test('no receipt is inferred from a nearby phase, a purchase decision, or a legacy event name',()=>{
    const label='Check supplies';
    const explanation={purpose:'From another event.'};
    const raw=[
        {kind:'phase',name:'check',explanation},
        {kind:'task-event',name:'fleet-activity',label},
        {kind:'milestone',name:'supply-shop-purchase',itemId:1381,acquired:1},
        {kind:'decision',name:'thieving-stun',title:'Wait'},
    ];
    const audit={run:{id:'one'},evidence:raw.map((data,i)=>({id:i+1,at:1+i,data,
        decision:{buy:true,casts:400,purchaseCost:251,craftCost:650}}))};
    const data={plan,catalog:planCatalog,observed};
    const rows=explainGoals(planMilestones(data),data,{phase:label,audit});
    expect(JSON.stringify(rows)).not.toContain('"explanation":');
    expect(explainSignal(raw[3]!)).toBeUndefined();
});

type Row = { key?:string; state?:string; explanation?:Record<string,string>; children?:Row[] };
const flatten=(rows:Row[]):Row[]=>rows.flatMap(row=>[row,...flatten(row.children ?? [])]);

test('active and queued details across the entire catalog can only display supplied values',()=>{
    for (const meta of planCatalog) for (const type of meta.finishModes) {
        const rule={type,level:99,skill:meta.trains?.[0],minutes:10,quantity:250,levels:{Attack:99}};
        const entry={task:meta.id,finish:rule} as Parameters<typeof controllerProgression>[0][number];
        const data={plan:{...plan,steps:[entry]},catalog:planCatalog,observed};
        const projection=controllerProgression([entry],observed);
        const tag='From controller '+meta.id+' '+type;
        // Replace every supplied sentence. Any text added by the renderer
        // now fails, even if nested in a conditional recipe or prerequisite.
        const marked=JSON.parse(JSON.stringify(projection,(key,value)=>
            ['purpose','quantity','outcome','decision'].includes(key) && typeof value==='string' ? tag : value));
        for (const progression of [undefined,marked]) {
            const input={...data,progression};
            const active=explainGoals(planMilestones(input),input,{});
            const queued=queueChildren(input,entry,meta,[]);
            for (const rows of [active,queued]) for (const row of flatten(rows)) {
                const detail=detailText(row);
                const required = row.key && !row.state && marked[0]?.reasons?.[row.key];
                if (required || detail) expect(detail).toBe(progression ? tag : '');
            }
        }
    }
});

test('active and queued Herblore both retain the controller reason for Druidic Ritual',()=>{
    const entry={task:'train-herblore',finish:{...finish,skill:'Herblore'} as const};
    const data={catalog:planCatalog,plan:{...plan,steps:[entry]},observed,progression:controllerProgression([entry],observed)};
    const active=explainGoals(planMilestones(data),data,{});
    const queued=queueChildren(data,entry,planCatalog.find(m=>m.id===entry.task),[]);
    for (const rows of [active,queued]) {
        const quest=flatten(rows).filter(r=>r.key==='quest:druidic-ritual');
        expect(quest).toHaveLength(1);
        expect(detailText(quest[0])).toBe('Train Herblore with guam requires Druidic Ritual.');
    }
});

test('running work cannot modify a cached forecast or inherit a previous receipt',()=>{
    const work={task:'train-fletching',inserted:true,finish:{...finish,level:70}};
    const data={catalog:planCatalog,plan:{...plan,work},observed,progression:controllerProgression(plan.steps,observed)};
    const phase='Make oak longbows';
    const audit={run:{id:'one'},evidence:[{id:34,at:5,data:{name:'fleet-activity',label:phase,
        explanation:{quantity:'From the exact batch.'}}}]};
    const read=(input:object)=>flatten(explainGoals(planMilestones(data),data,input))
        .find((r:Row & {key?:string})=>r.key==='cut-56')!;
    expect(detailText(read({phase,audit}))).toBe('From the exact batch.');
    expect(detailText(read({phase}))).toBe('');
    expect(detailText(read({phase,audit:{...audit,run:{id:'previous'}}}))).toBe('');
    expect(detailText(read({phase,audit:{...audit,evidence:[{id:35,at:6,data:{name:'fleet-activity',label:phase}}]}}))).toBe('');
    const reset=read({});
    expect(detailText(reset)).toContain('Knife + oak logs');
    expect(reset).not.toHaveProperty('event');
});

test('activity and controller explanation fields must depend on input',async()=>{
    const files=['activity-explanations.ts','artisan-progression.ts','controller-progression.ts'];
    for await (const path of new Bun.Glob('tasks/**/*.ts').scan({cwd:import.meta.dir}))
        if (!path.endsWith('.test.ts')) files.push(path);
    const problems:string[]=[];
    for (const path of files) {
        const source=await Bun.file(import.meta.dir+'/'+path).text();
        if (!/purpose|decision|explanation|quantity|outcome/.test(source)) continue;
        const tree=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
        function check(node:ts.Node) {
            if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
                const key=node.name.getText(tree).replace(/['"]/g,'');
                const inDetail=ts.isPropertyAssignment(node.parent.parent) &&
                    node.parent.parent.name.getText(tree)==='explanation';
                if (['decision','purpose','explanation'].includes(key) ||
                    (inDetail || !path.startsWith('tasks/')) && ['outcome','quantity'].includes(key))
                    problems.push(path+' line '+(1+tree.getLineAndCharacterOfPosition(node.getStart()).line));
            }
            ts.forEachChild(node,check);
        }
        check(tree);
    }
    expect(problems).toEqual([]);
},15000);

test('historic measurements survive while unmarked legacy reasons stay hidden',()=>{
    const row={run:'one',event:44,at:12,title:'Cooking batch',count:23,unit:'processed'};
    const read=(extra:object)=>{
        const history={0:{cursor:{run:'one'},rows:[{...row,...extra}]}};
        const data={plan:{...plan,history},catalog:planCatalog,observed};
        return flatten(explainGoals(planMilestones(data),data,{}))
            .find((r:Row & {title?:string})=>r.title===row.title)!;
    };
    const legacy=read({explanation:{decision:'Old inference'}});
    expect(legacy).toMatchObject({detail:'23 processed'});
    expect(detailText(legacy)).toBe('');
    expect(detailText(read({reportedExplanation:{outcome:'Reported by the script.'}}))).toBe('Reported by the script.');
});

test('a promoted shared prerequisite retains its XP and recipe progression once',()=>{
    const steps=parseSteps([{...step,finish:{...finish,level:80}},{...step,task:'fletch-yew-strung-longbow-drop'}]);
    const work={task:'train-fletching',inserted:true,finish:{...finish,level:70}};
    const data={catalog:planCatalog,plan:{...plan,steps,work},observed,progression:controllerProgression(steps,observed)};
    const active=explainGoals(planMilestones(data),data,{});
    const queued=queueChildren(data,steps[1],planCatalog.find(m=>m.id===steps[1]!.task),[]);
    const rows=flatten([...active,...queued]);
    const shared=rows.filter(r=>r.key==='level:Fletching:70');
    expect(shared).toHaveLength(1);
    expect(detailText(shared[0])).toContain('127,480 XP remaining for Fletching 70');
    const recipes=rows.filter(r=>r.key?.startsWith('cut-'));
    expect(recipes).toHaveLength(5);
    expect(recipes).toEqual(shared[0]!.children!);
    expect(detailText(recipes[0])).toContain('Knife + oak logs');
});

test('combat food has a persistent controller forecast while Hill Giants are running and for a queued step',()=>{
    const entry=parseSteps([{task:'train-hill-giants',finish:{type:'melee-levels',levels:{Attack:99,Strength:99,Defence:99,Hitpoints:99}}}])[0]!;
    const levels={Attack:75,Strength:75,Defence:75,Hitpoints:75,Fishing:35,Cooking:30};
    const observed={levels,experience:{Fishing:2000,Cooking:1000}};
    const bank=[{id:315,count:26},{id:385,count:3},{id:311,count:0},{id:301,count:1}];
    const plan={status:'running',index:0,steps:[entry],history:{0:{rows:[{title:'combat food',run:'live',event:1,at:1}],cursor:{run:'live',id:1}}}};
    const data={plan,catalog:planCatalog,observed,progression:controllerProgression([entry],observed,bank)};
    const active=explainGoals(planMilestones(data),data,{phase:'Fighting a Hill Giant'});
    const queued=queueChildren(data,entry,planCatalog.find(m=>m.id===entry.task),[]);
    const html=renderPlan({groups:active,open:new Set(['active-0']),selection:'active-0/fishing-order/method:359/tackle:311'},{},{});
    expect(html).toContain('3 / 250 cooked sharks at last bank reading · 4 food per trip');
    expect(html).toContain('Train Fishing 35 → 76');
    expect(html).toContain('Train Cooking 30 → 80');
    expect(html).toContain('If unavailable, check Gerrant’s Fishing Supplies');
    expect(html).toContain('Return to combat bank and withdraw trip food');
    expect(html).not.toContain('>combat food<');
    for (const tree of [active.flatMap((g:any)=>g.children),queued]) {
        const orders=tree.filter((r:any)=>r.key==='fishing-order');
        expect(orders).toHaveLength(1);
        const order=orders[0];
        expect(order).toMatchObject({status:'Conditional',title:'Replenish combat food when needed',detail:'3 / 250 cooked sharks at last bank reading · 4 food per trip'});
        expect(order.children.find((r:any)=>r.key==='trip-load')).toMatchObject(tree===queued?
            {title:'Withdraw 4 usable food for combat',detail:'29 usable food at last bank reading'}:
            {title:'Last combat food withdrawal',status:'Complete',run:'live',event:1});
        expect(order.children.find((r:any)=>r.key==='fish-skill:Fishing')).toMatchObject({title:'Train Fishing 35 → 76',detail:expect.stringContaining('2,000 /')});
        expect(order.children.find((r:any)=>r.key==='fish-skill:Cooking')).toMatchObject({title:'Train Cooking 30 → 80',detail:expect.stringContaining('1,000 /')});
        const methods=order.children.filter((r:any)=>r.key.startsWith('method:'));
        expect(methods.map((r:any)=>r.title)).toEqual(['Catch and cook tuna at Catherby','Catch and cook lobsters at Catherby','Catch and cook sharks at Catherby']);
        expect(methods[0].detail).toBe('Fishing 35 · Cooking 30 → Fishing 40 · Cooking 40');
        const sources=methods[0].children[0].children;
        expect(sources.map((r:any)=>r.title)).toEqual(['Check bank and backpack for harpoon','Check Harry’s Fishing Shop','If unavailable, check Gerrant’s Fishing Supplies','If shops are empty, recheck restocking stock']);
        expect(methods[1].children[0].children).toHaveLength(1);
        expect(methods[2].children).toHaveLength(0); // reuse the earlier conditional harpoon
        expect(order.children.at(-1).title).toBe('Return to combat bank and withdraw trip food');
        expect(order.children.find((r:any)=>r.key==='bank')).toMatchObject({title:'Bank 250 cooked sharks',value:3,max:250,status:'Conditional'});
    }
});

test('fishing production uses the same controller forecast, does not credit raw fish, and keeps unknown stock unknown',()=>{
    const entry=parseSteps([{task:'fish-sharks-cook',finish:{type:'bank-stock',quantity:250}}])[0]!;
    const combat=parseSteps([{task:'train-hill-giants',finish:{type:'forever'}}])[0]!;
    const observed={levels:{Fishing:80,Cooking:80,Defence:99}};
    const bank=[{id:383,count:250},{id:385,count:10},{id:311,count:1}];
    const [fish,fight]=controllerProgression([entry,combat],observed,bank);
    const route=fish?.production!;
    expect(route.children?.map(r=>r.key)).toEqual(['fish-skill:Fishing','fish-skill:Cooking','banked-raw:383','method:383']);
    expect(route.children?.[2]).toMatchObject({detail:'250 raw at last bank reading',status:'Conditional'});
    expect(fight?.production?.children?.find(r=>r.key==='bank')).toMatchObject({value:10,max:250});
    const unknown=controllerProgression([combat])[0]?.production;
    expect(unknown?.detail).toBe('Bank stock unknown');
    expect(unknown?.children?.find(r=>r.key==='bank')).not.toHaveProperty('value');
    expect(unknown?.children?.find(r=>r.key==='fish-skill:Fishing')?.detail).toBe('No reading');
});
