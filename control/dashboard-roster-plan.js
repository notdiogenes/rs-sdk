import { detailFacts } from './dashboard-goal-work';
import { btn, esc, expanded, fmt, item, meter, ui } from './dashboard-roster-ui';
import { thing } from './dashboard-roster-panes';

export function symbol(key, title) {
    const text = (key + ' ' + title).toLowerCase();
    for (const [pattern, icon] of [
        [/staff/, 'staff'], [/air rune/, 'air'], [/mind rune/, 'mind'], [/law rune/, 'law'],
        [/essence/, 'ess'], [/mining|pickaxe|mine /, 'pick'], [/quest/, 'quest'],
        [/magic|wind strike/, 'hat'], [/fish|shark/, 'fish'], [/thiev|pickpocket/, 'mask'], [/woodcut/, 'tree']
    ]) if (pattern.test(text)) return item(icon);
    return Number.isInteger(key) ? thing(key) : ui('plan',18);
}
const status = s => ['Completed','Done'].includes(s) ? 'Complete' : s || 'Planned';
const tag = s => `<span class="tag ${esc(s)}">${s==='Complete'?ui('check',13):''}${esc(s)}</span>`;
const subtitle = s => s.summary || s.lines?.map(line=>[line.label,line.detail!==line.label&&line.detail].filter(Boolean).join(' · ')).join(' · ') || s.label || s.detail || s.stageSummary || '';
export function progress(line) {
    const pct = parseFloat(line?.percent);
    return Number.isFinite(pct) ? Math.max(0, Math.min(100,pct)) : null;
}
export function renderPlan(a,view,api) {
    const expandable = a.groups.filter(g=>g.children?.length);
    const all = expandable.every(g=>a.open.has(g.key));
    const old = a.selection;
    a.steps = new Map();
    function detail(s,key) {
        const facts = detailFacts(s);
        const table = s.comparison?.length ? `<table><thead><tr><th>Pickaxe</th><th>Price (gp)</th><th>Work</th><th>Score</th></tr></thead><tbody>${s.comparison.map(r=>`<tr class="${r.id===s.selected?'winner':''}"><td>${esc(r.name)}</td><td>${r.price?fmt(r.price):'Owned'}</td><td>${fmt(r.work)}</td><td>${fmt(r.score)}</td></tr>`).join('')}</tbody></table>` : '';
        const list = facts.map(([label,value])=>label
            ? `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`
            : `<dd class="full">${esc(value)}</dd>`).join('');
        const proof = s.event && s.run ? btn('evidence:'+key,'View evidence'+ui('book',13)) : '';
        return `<div class="explain">${list?'<dl>'+list+'</dl>':''}${table}
        ${s.at||proof?'<div class="proof">'+(s.at?'<small>'+esc(api.time(s.at))+'</small>':'')+proof+'</div>':''}</div>`;
    }
    function leaf(s,key,path) {
        const hasDetails = !!(detailFacts(s).length || s.comparison?.length);
        const toggle = !!(hasDetails || s.children?.length);
        const selected = toggle && (old===path || old?.startsWith(path+'/'));
        const state=status(s.status||s.state);
        if(toggle) a.steps.set(key,{s,path});
        if(selected) a.selected=key;
        const start=toggle?`<button class="step" data-act="step:${key}" ${expanded(!!selected)}>`:'<div class="step">';
        const caption=subtitle(s);
        return `<div class="leaf ${selected?'opened':''} ${esc(state)}"><span class="node">${state==='Complete'?ui('check',11):''}</span><div class="box">${start}
        ${symbol(s.image,s.title)}<span class="steptext">${['Complete','Planned'].includes(state)?'<span class="sr">'+esc(state)+' · </span>':''}<strong>${esc(s.title)}</strong>${caption && caption!==s.title && status(caption)!==state?'<small>'+esc(caption)+'</small>':''}</span>${['Complete','Planned'].includes(state)?'':tag(state)}${toggle?ui('right',14)+'</button>':'</div>'}
        ${selected&&hasDetails?detail(s,key):''}</div></div>${selected&&s.children?.length?'<div class="nested">'+children(s,key,path)+'</div>':''}`;
    }
    function children(g,i,path) {
        return '<div class="branch">'+g.children.map((s,j)=>leaf(s,i+'-'+j,path+'/'+(s.key||s.title))).join('')+'</div>';
    }
    function group(g,i) {
        const toggle=!!g.children?.length,open=toggle&&a.open.has(g.key),st=status(g.state||g.status),live=['Running','Paused','Blocked'].includes(st);
        const pct=progress(g.lines?.[0]||g);
        const text=subtitle(g);
        const caption=text && text!==g.title && status(text)!==st ? text : '';
        const start=toggle?`<button class="grouphead" data-act="group:${i}" ${expanded(open)}>`:'<div class="grouphead">';
        return `<section class="group ${live?'live':''} ${open?'open':''}">${start}<span class="badge">${symbol(g.image||g.meta?.category,g.title)}</span>
        <span class="gtext"><span class="gtitle"><strong>${esc(g.title)}</strong>${tag(st)}</span>
        ${caption || live&&pct!=null ? '<span class="gsub">'+esc(caption)+(live&&pct!=null?'<b>'+pct+'%</b>':'')+'</span>' : ''}
        ${live&&pct!=null?meter(pct,a.paused?'hold':''):''}</span>${toggle?ui('down',15)+'</button>':'</div>'}
        ${open?children(g,i,g.key):''}</section>`;
    }
    a.selected='';
    return `<div class="cap"><h3>Goal Progression</h3>${expandable.length?btn('expand',ui('expand',14)+(all?'Collapse all':'Expand all')):''}</div>${a.groups.map(group).join('')||'<div class="empty">'+esc(a.message)+'</div>'}`;
}
