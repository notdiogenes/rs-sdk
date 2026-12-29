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

test('only Connect opens the fixed terminal component and a close removes it', async () => {
    const { dialog, element, connect, view } = fixture();
    const expand = element('#terminal-expand');
    const requests = [];
    attachTerminal(dialog, async (path, options) => {
        requests.push({path, options});
        return Response.json({service:'cockpit'});
    });
    assert.equal(requests.length, 0);
    await connect.click();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/fleet-console/ping');
    assert.equal(requests[0].options.credentials, 'omit');
    assert.equal(requests[0].options.redirect, 'error');
    assert.equal(view.firstChild.tag, 'iframe');
    assert.equal(view.firstChild.src, '/fleet-console/cockpit/@localhost/system/terminal.html');
    assert.equal(view.firstChild.referrerPolicy, 'no-referrer');
    const frame = view.firstChild;
    expand.click();
    assert.equal(expand['aria-pressed'], 'true');
    assert.equal(view.firstChild, frame);
    dialog.close();
    assert.equal(expand.hidden, true);
    assert.equal(expand['aria-pressed'], 'false');
    assert.equal(view.firstChild, undefined);
    await connect.click();
    assert.notEqual(view.firstChild, frame);
    element('window').pagehide();
    assert.equal(view.firstChild, undefined);
});

test('invalid, unavailable or cancelled services never mount a frame', async () => {
    const {dialog, element, connect, view} = fixture();
    const replies = [new Response('missing',{status:404}), new Response('<html>'), Response.json({service:'other'})];
    let finish, signal;
    attachTerminal(dialog, (path, options) => {
        signal = options.signal;
        return replies.shift() ?? new Promise(resolve => { finish = resolve; });
    });
    for (let i = 0; i < 3; i++) {
        await connect.click();
        assert.equal(connect.textContent,'Retry');
        assert.equal(element('#terminal-setup').hidden, false);
        if (i === 0) assert.match(element('#terminal-status').textContent, /HTTP 404/);
        assert.equal(view.firstChild,undefined);
    }
    for (const cancel of [() => connect.click(), () => dialog.close()]) {
        const pending = connect.click();
        await cancel();
        assert.ok(signal.aborted);
        finish(Response.json({service:'cockpit'}));
        await pending;
        assert.equal(view.firstChild, undefined);
        assert.equal(connect.textContent, 'Connect');
    }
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
