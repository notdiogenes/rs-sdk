import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terminalSession } from './dashboard-terminal.js';

test('navigate a storage inventory and filter rows without running host commands', () => {
    const session = terminalSession(() => ({ processes: [{ workers: [{ placement: { task: 'a'.repeat(40) } }] }] }));
    session.update({ groups: [{ label: '/state', bytes: 2 ** 31, children: [
        { label: 'logs', bytes: 2 ** 30 }, { label: 'bots', bytes: 2 ** 21 },
    ] }] });
    assert.equal(session.complete('/sta'), '/state');
    session.run('cd state');
    assert.deepEqual(session.run('pwd'), ['/state']);
    assert.match(session.run('du -h | sort -hr | head -1')[0], /1.00GiB +\/state\/logs/);
    assert.deepEqual(session.run('ls | grep -i BOTS | wc -l'), ['1']);
    assert.match(session.run('revisions')[1], /aaaaaaaaaaaa +1 tasks/);
    assert.throws(() => session.run('ls | unknown'));
    assert.throws(() => session.run('rm -rf /'));
    assert.throws(() => session.run('cd /outside'));
    session.run('cd ..');
    assert.deepEqual(session.run('pwd'), ['/']);
});

test('prompt sends only an empty scan request and forgets history on close', async () => {
    const { monitorTerminal } = await import('./dashboard-terminal.js');
    const elements = new Map();
    function element(name) {
        if (!elements.has(name)) elements.set(name, {
            querySelector: element, addEventListener(type, fn) { this[type] = fn; },
            textContent: '', value: '', focus() {}, setSelectionRange() {},
        });
        return elements.get(name);
    }
    const dialog = element('dialog'), input = element('input'), panel = element('#monitor-terminal');
    let calls = 0;
    monitorTerminal(dialog, async (path, body) => {
        calls++;
        assert.equal(path, '/bots/activity?view=storage-report');
        assert.deepEqual(body, {});
        return { sampledAt: Date.now(), groups: [{ label: '/state', bytes: 2 ** 22, children: [] }] };
    }, () => null);
    panel.open = true;
    panel.toggle();
    assert.equal(calls, 0);
    input.value = 'scan';
    input.keydown({key: 'Enter', preventDefault() {}});

    await new Promise(resolve => setTimeout(resolve, 0));
    const key = key => input.keydown({key, preventDefault() {}});
    input.value = 'ls /sta';
    key('Tab');
    assert.equal(input.value, 'ls /state');
    key('Enter');
    key('ArrowUp');
    assert.equal(input.value, 'ls /state');
    assert.match(element('pre').textContent, /4.00MiB/);
    dialog.close();
    key('ArrowUp');
    assert.equal(input.value, '');
    assert.equal(element('pre').textContent, '');
    assert.equal(calls, 1);
});

test('audit separates repeated revisions from unmatched directories', () => {
    const session = terminalSession(() => ({ processes: [{workers: [{ placement: { task: 'a'.repeat(40) } }]}] }));
    assert.throws(() => session.run('audit'), /scan first/);
    session.update({groups:[{ label:'/state', children:['aaaaaaaaaaaa-123456','bbbbbbbbbbbb-123456','bbbbbbbbbbbb-abcdef']
        .map(id => ({label:'task-snapshots/' + id,bytes:2**20})) }]});
    const result = session.run('audit').join('\n');
    assert.match(result, /3 directories · 3.00MiB · 2 revisions/);
    assert.match(result, /2 directories · 2.00MiB without a visible task match/);
    assert.match(result, /bbbbbbbbbbbb  × 2/);
});
