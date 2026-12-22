// One inspector, one bounded evidence lookup per selected run. The plan
// renders synchronously even on old hosts or if the audit has expired.
export function createGoalDetail({node,planButton,request,labelTime,mobile,openAudit,refresh}) {
    const card = node('section','','goal-detail');
    const dialog = node('dialog','','goal-detail');
    card.hidden = true;
    card.setAttribute('aria-label','Step details');
    dialog.setAttribute('aria-label','Step details');

    document.body.append(dialog);
    let cache, selection, scope;
    function reset() {
        cache?.controller.abort();
        cache = selection = scope = undefined;
        card.hidden = true;
        card.replaceChildren();
        dialog.close();
        dialog.replaceChildren();
    }
    function evidence(name,plan) {
        const run = plan?.history?.[plan.index]?.cursor?.run;
        const key = JSON.stringify([name,plan?.revision,plan?.index,run]);
        if (scope !== key) { reset(); scope = key; }
        if (!run || document.hidden || plan?.status === 'complete') return;
        if (!cache || (!cache.pending && Date.now()-cache.at >= 12000)) {
            const next = cache = {controller:new AbortController(),pending:true,at:Date.now(),report:cache?.report};
            const query = new URLSearchParams({view:'audit',format:'json',mode:'progression',bot:name,run});
            // Only ask for earlier receipts when this plan retained a confirmed milestone.
            const rows = plan.history[plan.index].rows || [];
            const staff = rows.find(row => row.title === 'Buy a staff of air' && !row.state);
            const mined = rows.findLast(row => row.unit === 'mined' && !row.state);
            if (staff?.at) query.set('staffAt',String(staff.at));
            if (mined?.at) query.set('minedAt',String(mined.at));
            request('/bots/activity?'+query,undefined,next.controller.signal).then(report => {
                if (cache !== next || report?.run?.id !== run || !Array.isArray(report.evidence)) return;
                const changed = !next.report || next.report.evidence.at(-1)?.id !== report.evidence.at(-1)?.id;
                next.report = report;
                if (changed) refresh(name);
            }).catch(() => {}).finally(() => { next.pending = false; });
        }
        return cache.report;
    }
    function clear() {
        selection = undefined;
        card.hidden = true;
        document.querySelectorAll('.goal-inspect[aria-pressed=true]').forEach(el => el.setAttribute('aria-pressed','false'));
    }
    dialog.onclose = () => { if (!dialog.open) clear(); };
    function display(child,view,show) {
        const surface = mobile.matches ? dialog : card;
        const top = node('div','','goal-top');
        top.append(node('b',view.name+' · '+child.context,'queue-label'),
            planButton('×',() => surface === dialog ? dialog.close() : clear(),'Close step details'));
        surface.replaceChildren(top,node('h3',child.title));
        const facts = [child.status || child.state,child.label,child.detail,child.cycle].filter(Boolean);
        if (facts.length) surface.append(node('p',facts.join(' · '),'goal-facts'));
        if (child.why && child.why !== child.detail) surface.append(node('p',child.why));
        if (child.finish && ![child.detail,child.why,child.label].some(t => t?.includes(child.finish)))
            surface.append(node('p',child.finish,'goal-facts'));
        if (child.comparison?.length) {
            const table = node('table');
            const header = table.createTHead().insertRow();
            for (const label of ['Pickaxe','Price','Work','Score']) header.append(node('th',label));
            const body = table.createTBody();
            for (const o of child.comparison) {
                const row = body.insertRow();
                if (o.id === child.selected) row.className = 'goal-winner';
                for (const value of [o.name,o.price ? o.price.toLocaleString('en-US')+' gp' : 'Owned',
                    o.work.toLocaleString('en-US'),o.score.toLocaleString('en-US')]) row.insertCell().textContent = value;
            }
            surface.append(table,node('small','Lower scores win. Scores include work, the shop trip, setup and price.'));
        }
        if (child.at) surface.append(node('small','Observed '+labelTime(child.at)));
        if (view.run) surface.append(planButton('View run evidence ↗',() => {
            const query = new URLSearchParams({bot:view.name,run:child.run || view.run,mode:'runs'});
            if (child.event) query.set('before',String(child.event+1));
            openAudit(query);
        }));
        if (surface === dialog) {
            card.hidden = true;
            if (show && !dialog.open) dialog.showModal();
        } else {
            card.hidden = false;
            if (show) card.scrollIntoView({block:'nearest'});
        }
    }
    function attach(li,child,view,path) {
        if (!child.context) return;
        const button = planButton('',() => {
            const wasOpen = selection === path;
            clear();
            if (wasOpen) return;
            selection = path;
            button.setAttribute('aria-pressed','true');
            button.after(card);
            display(child,view,true);
        },'Explain '+child.title);
        button.className = 'goal-inspect';
        button.setAttribute('aria-pressed',String(selection === path));
        li.append(button);
        if (selection === path) { button.after(card); display(child,view,false); }
    }
    return {evidence,attach,reset,clear};
}
