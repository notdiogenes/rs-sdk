import { btn, esc, expanded, fmt, item, meter, pressed, ui } from './dashboard-roster-ui';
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
const subtitle = s => s.lines?.map(line=>line.label).join(' · ') || s.label || s.detail || s.stageSummary || '';
export function progress(line) {
    const pct = parseFloat(line?.percent);
    return Number.isFinite(pct) ? Math.max(0, Math.min(100,pct)) : null;
}
export function renderPlan(a,view,api) {
    const all = a.groups.every(g=>a.open.has(g.key));
    const old = a.selection;
    a.steps = new Map();
    function detail(s,key) {
        const facts = [...new Set([s.why,s.detail,s.finish,s.cycle])].filter(t=>t&&t!==subtitle(s));
        const table = s.comparison?.length ? `<table><thead><tr><th>Pickaxe</th><th>Price (gp)</th><th>Work</th><th>Score</th></tr></thead><tbody>${s.comparison.map(r=>`<tr class="${r.id===s.selected?'winner':''}"><td>${esc(r.name)}</td><td>${r.price?fmt(r.price):'Owned'}</td><td>${fmt(r.work)}</td><td>${fmt(r.score)}</td></tr>`).join('')}</tbody></table>` : '';
        return `<div class="explain">${s.singleAir?'<b>Why just one?</b>':''}${facts.map(t=>'<p>'+esc(t)+'</p>').join('')}${s.replay?api.replay():table}
        <div class="proof">${s.at?'<small>'+esc(api.time(s.at))+'</small>':''}${(s.run||a.run)?btn('evidence:'+key,'View evidence'+ui('book',13)):''}</div></div>`;
    }
    function leaf(s,key,path) {
        const selected = old===path, state=status(s.status||s.state);
        a.steps.set(key,{s,path});
        if(selected)a.selected=key;
        return `<div class="leaf ${selected?'opened':''} ${esc(state)}"><span class="node">${state==='Complete'?ui('check',11):''}</span><div class="box"><button class="step" data-act="step:${key}" ${expanded(selected)}>
        ${symbol(s.image,s.title)}<span class="steptext"><span class="sr">${esc(state)} · </span><strong>${esc(s.title)}</strong><small>${esc(subtitle(s))}</small></span>${['Complete','Planned'].includes(state)?'':tag(state)}${ui('right',14)}</button>
        ${selected?detail(s,key):''}</div></div>${(selected||old?.startsWith(path+'/'))&&s.children?.length?'<div class="nested">'+children(s,key,path)+'</div>':''}`;
    }
    function children(g,i,path) {
        return '<div class="branch">'+g.children.map((s,j)=>leaf(s,i+'-'+j,path+'/'+(s.key||s.title))).join('')+'</div>';
    }
    function group(g,i) {
        const open=a.open.has(g.key),st=status(g.state||g.status),live=['Running','Paused','Blocked'].includes(st);
        const pct=progress(g.lines?.[0]||g);
        return `<section class="group ${live?'live':''} ${open?'open':''}"><button class="grouphead" data-act="group:${i}" ${expanded(open)}><span class="badge">${symbol(g.image||g.meta?.category,g.title)}</span>
        <span class="gtext"><span class="gtitle"><strong>${esc(g.title)}</strong>${tag(st)}</span>
        <span class="gsub">${esc(subtitle(g))}${live&&pct!=null?'<b>'+pct+'%</b>':''}</span>
        ${live&&pct!=null?meter(pct,a.paused?'hold':''):''}</span>${ui('down',15)}</button>
        ${open?children(g,i,g.key):''}</section>`;
    }
    a.selected='';
    return `<div class="cap"><h3>Goal Progression</h3>${a.groups.length?btn('expand',ui('expand',14)+(all?'Collapse all':'Expand all')):''}</div>${a.groups.map(group).join('')||'<div class="empty">'+esc(a.message)+'</div>'}`;
}
