import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachTerminal, monitorTerminal, storageRows } from './dashboard-terminal.js';

function fixture() {
    const elements = new Map();
    function element(name) {
        if (!elements.has(name)) {
            const classes = new Set();
            elements.set(name, {
                querySelector: element,
                addEventListener(type, handler) { this[type] = handler; },
                replaceChildren(child) { this.firstChild = child; },
                classList: {
                    toggle(key, on) { if (on) classes.add(key); else classes.delete(key); },
                    contains: key => classes.has(key),
                },
                setAttribute(key, value) { this[key] = value; },
                textContent: '', value: '',
            });
        }
        return elements.get(name);
    }
    const dialog = element('dialog');
    dialog.open = true;
    dialog.ownerDocument = { createElement: tag => ({tag}), defaultView: element('window') };
    return { dialog, element, connect: element('#terminal-connect'), view: element('#terminal-view') };
}

function controls(mock) {
    const f = fixture();
    const calls = [];
    const { element, dialog, connect, view } = f;
    const password = element('#terminal-password');
    const form = element('#terminal-confirm');
    dialog.ownerDocument.createElement = tag => element(tag);
    form.hidden = true;
    password.focus = () => {};
    attachTerminal(dialog, async (path, options) => {
        const action = options.body ? JSON.parse(options.body).action : undefined;
        calls.push({ path, action, options });
        if (mock) return mock(path, options, action);
        if (action === 'open') return Response.json({id:'one',account:'operator',idleMs:600000});
        if (action === 'close') return Response.json({closed:true});
        if (path.endsWith('/ping')) return Response.json({service:'cockpit'});
        return Response.json({configured:true});
    });
    async function confirm() {
        password.value = 'test-password';
        await form.submit({preventDefault(){}});
    }
    return { element, dialog, connect, view, calls, form, password, confirm };
}

test('no terminal traffic until Connect, explicit confirmation and a successful gated ping', async () => {
    const { dialog, element, connect, view, calls, form, password, confirm } = controls();
    const expand = element('#terminal-expand');
    assert.equal(calls.length, 0);
    await connect.click();
    assert.equal(form.hidden, false);
    assert.equal(view.firstChild, undefined);
    assert.equal(calls.length, 1);
    await confirm();
    assert.equal(password.value, '');
    assert.equal(calls[1].action, 'open');
    assert.equal(calls[1].options.method, 'POST');
    assert.equal(calls[2].path, '/bots/console/ping');
    assert.equal(calls[2].options.credentials, 'same-origin');
    assert.equal(calls[2].options.redirect, 'error');
    assert.equal(view.firstChild.src, '/bots/console/cockpit/@localhost/system/terminal.html');
    assert.equal(view.firstChild.referrerPolicy, 'no-referrer');
    const frame = view.firstChild;
    expand.click();
    assert.equal(expand['aria-pressed'], 'true');
    assert.equal(view.firstChild, frame);
    dialog.close();
    assert.equal(calls.at(-1).action,'close');
    assert.equal(calls.at(-1).options.keepalive,true);
    assert.equal(expand.hidden, true);
    assert.equal(expand['aria-pressed'], 'false');
    assert.equal(view.firstChild, undefined);
    await connect.click();
    assert.equal(view.firstChild, undefined);
    await confirm();
    element('window').pagehide();
    assert.equal(view.firstChild, undefined);
});

test('missing host configuration gives a setup path without asking for passwords', async () => {
    const f = controls(() => Response.json({configured:false}));
    await f.connect.click();
    assert.equal(f.form.hidden, true);
    assert.equal(f.element('#terminal-setup').hidden, false);
    assert.match(f.element('#terminal-status').textContent, /install-fleet-console.sh/);
    assert.equal(f.view.firstChild, undefined);
});

test('denial retains no password and never loads Cockpit', async () => {
    const f = controls((path,options,action) => action ? Response.json({error:'Denied'},{status:403})
        : Response.json({configured:true}));
    await f.connect.click();
    await f.confirm();
    assert.equal(f.calls.length,2);
    assert.equal(f.password.value,'');
    assert.equal(f.view.firstChild,undefined);
    assert.equal(f.element('#terminal-status').textContent, 'Denied');
});

test('a failed console check after approval releases the grant', async () => {
    const f = controls((path,options,action) => path.endsWith('/ping')
        ? new Response('missing',{status:404}) : Response.json({configured:true,id:'one',account:'operator',idleMs:600000}));
    await f.connect.click();
    await f.confirm();
    assert.equal(f.calls.at(-1).action,'close');
    assert.equal(f.view.firstChild,undefined);
    assert.match(f.element('#terminal-status').textContent,/HTTP 404/);
});

test('an approval arriving after closure cannot reopen a terminal', async () => {
    let finish;
    const f = controls((path,options,action) => action === 'open' ? new Promise(resolve=>{ finish=resolve; })
        : Response.json({configured:true}));
    await f.connect.click();
    const pending = f.confirm();
    f.dialog.close();
    assert.equal(f.calls[1].options.signal.aborted, true);
    finish(Response.json({id:'late',account:'operator',idleMs:600000}));
    await pending;
    assert.equal(f.calls.at(-1).action,'close');
    assert.equal(f.view.firstChild,undefined);
});

test('storage and snapshot reports retain repeated revisions and indicate incomplete scans', () => {
    const live = {processes:[{workers:[{placement:{task:'a'.repeat(40)}}]}]};
    const data = {partial:true, groups:[{label:'/state', updated:0, bytes:2**22,
        children:['aaaaaaaaaaaa-123456','bbbbbbbbbbbb-123456','bbbbbbbbbbbb-abcdef']
            .map(id => ({label:'task-snapshots/' + id,bytes:2**20,updated:0}))}]};
    const rows = storageRows(data, live).join('\n');
    assert.match(rows, /Partial scan/);
    assert.match(rows, /3 directories · 3.0 MiB · 2 revisions/);
    assert.match(rows, /2 directories · 2.0 MiB without a visible task match/);
    assert.match(rows, /bbbbbbbbbbbb  × 2/);
    assert.match(rows, /1970-01-01 +\/state\/task-snapshots\/aaaaaaaaaaaa-123456/);
    assert.match(storageRows(data, null).join('\n'), /Task revisions unavailable/);
});

test('storage stays on demand and the filter is never sent to the host', async () => {
    const {dialog,element} = fixture();
    const calls = [];
    monitorTerminal(dialog, async (path,body) => {
        calls.push({path,body});
        return {sampledAt:1, groups:[{label:'/state',bytes:2**22,updated:1,children:[]}]};
    }, () => null);
    assert.equal(calls.length,0);
    await element('#report-storage').click();
    const filter = element('#report-filter');
    filter.value = 'STATE';
    filter.input();
    assert.deepEqual(calls,[{path:'/bots/activity?view=storage-report',body:{}}]);
    assert.match(element('#report-output').textContent,/4.0 MiB +1970-01-01 +\/state$/);
    dialog.close();
    assert.equal(element('#report-output').textContent,'');
    assert.equal(filter.value,'');
});
