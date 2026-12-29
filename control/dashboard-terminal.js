// Fleet Desk confirms the operator. Cockpit owns the independent Linux login,
// PTY and WebSocket. No terminal text is copied into Fleet Desk.
const consoleRoot = '/bots/console';
const terminalAPI = '/bots/activity?view=terminal';

export function attachTerminal(dialog, fetchService = fetch) {
    const panel = dialog.querySelector('#monitor-terminal');
    const connect = panel.querySelector('#terminal-connect');
    const expand = panel.querySelector('#terminal-expand');
    const status = panel.querySelector('#terminal-status');
    const setup = panel.querySelector('#terminal-setup');
    const view = panel.querySelector('#terminal-view');
    const form = panel.querySelector('#terminal-confirm');
    const password = form.querySelector('#terminal-password');
    const hint = status.textContent;
    const win = dialog.ownerDocument.defaultView;
    let current;

    async function api(payload, signal) {
        const options = { credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(5000) };
        if (payload) Object.assign(options, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload), keepalive: payload.action === 'close',
        });
        const response = await fetchService(terminalAPI, options);
        const data = await response.json();
        if (!response.ok) throw Error(data.error || 'Could not verify terminal access.');
        return data;
    }

    function resize(expanded) {
        panel.classList.toggle('expanded', expanded);
        expand.setAttribute('aria-pressed', String(expanded));
        expand.textContent = expanded ? 'Restore' : 'Expand';
    }
    function release(id) {
        if (id) void api({ action: 'close', id }).catch(() => {});
    }
    function detach(message = hint, showSetup = false) {
        const job = current;
        current = undefined;
        if (job) {
            clearTimeout(job.deadline);
            clearTimeout(job.timer);
            job.controller.abort();
            release(job.id);
        }
        password.value = '';
        password.disabled = false;
        view.replaceChildren();
        resize(false);
        form.hidden = expand.hidden = true;
        setup.hidden = !showSetup;
        connect.textContent = 'Connect';
        status.textContent = message;
    }
    function deadline(job, ms) {
        clearTimeout(job.deadline);
        job.deadline = setTimeout(() => {
            if (current === job) detach('Terminal access expired. Connect to sign in again.');
        }, ms);
    }
    // A quiet terminal must expire even if the dashboard is polling or the
    // terminal is streaming output. Record only the occurrence of user activity.
    function activity(job) {
        if (current !== job) return;
        job.dirty = true;
        if (!job.checking) schedule(job, Math.max(0, 5000 - (Date.now() - job.lastTouch)));
    }
    function schedule(job, ms) {
        clearTimeout(job.timer);
        job.timer = setTimeout(async () => {
            if (current !== job) return;
            const action = job.dirty ? 'touch' : 'check';
            job.dirty = false;
            job.checking = true;
            if (action === 'touch') job.lastTouch = Date.now();
            try {
                const result = await api({ action, id: job.id }, job.controller.signal);
                if (current !== job) return;
                if (!(result.remainingMs > 0)) throw Error();
                deadline(job, result.remainingMs);
                job.checking = false;
                if (job.dirty) activity(job);
                else schedule(job, 15000);
            } catch {
                if (current === job) detach('Terminal locked. Connect to sign in again.');
            }
        }, ms);
    }
    connect.addEventListener('click', async () => {
        if (current) return detach();
        const job = { controller: new AbortController(), lastTouch: 0 };
        current = job;
        setup.hidden = true;
        status.textContent = 'Checking terminal setup…';
        connect.textContent = 'Cancel';
        try {
            const result = await api(undefined, job.controller.signal);
            if (current !== job || !dialog.open) return;
            if (!result.configured) return detach('One-time setup required. In Lightsail, run bash ~/rs-sdk-sync/control/install-fleet-console.sh', true);
            status.textContent = 'Administrator access · 10 minutes idle · 1 hour maximum';
            form.hidden = false;
            password.focus();
        } catch (error) {
            if (current === job) detach(error.message);
        }
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const job = current;
        if (!job || form.hidden || password.disabled) return;
        password.disabled = true;
        status.textContent = 'Confirming access…';
        const signal = job.controller.signal;
        try {
            const opening = api({ action: 'open', password: password.value }, signal);
            password.value = '';
            const result = await opening;
            if (current !== job || !dialog.open) return release(result.id);
            if (!result.id || !result.account || !(result.idleMs > 0)) throw Error('Terminal approval unavailable.');
            job.id = result.id;
            form.hidden = true;
            const ping = await fetchService(consoleRoot + '/ping', { credentials: 'same-origin',
                cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
            if (!ping.ok || (await ping.json()).service !== 'cockpit')
                throw Error('Check the Cockpit proxy (HTTP ' + ping.status + ').');
            if (current !== job || !dialog.open) return;
            const frame = dialog.ownerDocument.createElement('iframe');
            frame.title = 'VPS terminal';
            frame.referrerPolicy = 'no-referrer';
            frame.src = consoleRoot + '/cockpit/@localhost/system/terminal.html';
            frame.addEventListener('load', () => {
                if (current !== job) return;
                for (const type of ['keydown','pointerdown','wheel','paste']) {
                    frame.contentDocument?.addEventListener(type, event => {
                        if (event.isTrusted) activity(job);
                    }, { capture: true, passive: true, signal });
                }
            });
            view.replaceChildren(frame);
            deadline(job, result.idleMs);
            schedule(job, 15000);
            expand.hidden = false;
            connect.textContent = 'Disconnect';
            status.textContent = 'VPS account · ' + result.account + ' · Locks after 10 minutes idle or 1 hour total.';
        } catch (error) {
            if (current !== job) return;
            if (job.id) return detach(error.message, true);
            password.disabled = false;
            status.textContent = error.message;
            password.focus();
        }
    });
    expand.addEventListener('click', () => resize(!panel.classList.contains('expanded')));
    panel.addEventListener('toggle', () => {
        if (!panel.open) resize(false);
    });
    dialog.addEventListener('close', () => detach());
    win.addEventListener('pagehide', () => detach());
}

const mib = n => Number.isFinite(n) ? (n / 1048576).toFixed(1) : '—';
const details = (obj, format) => Object.entries(obj).map(([key,n]) => key.padEnd(22) + format(n));
const bytes = n => mib(n) + ' MiB';
const size = n => n >= 2 ** 30 ? (n / 2 ** 30).toFixed(2) + ' GiB' : bytes(n);
const values = (row, keys) => keys.map(key => mib(row[key]).padStart(7)).join(' ');

export function memoryRows({host, processes, services, vm}) {
    return [
        '          Total    Free   Avail    Anon   Cache    Slab   Shmem  (MiB)',
        'RAM     ' + values(host, ['MemTotal','MemFree','MemAvailable','AnonPages','Cached','Slab','Shmem']),
        'Swap    ' + values(host, ['SwapTotal','SwapFree']),
        '', '    RSS     PSS    Anon    File    Swap    Peak     PID  Process · service (MiB)',
        ...processes.map(p => values(p, ['VmRSS','Pss','RssAnon','RssFile','VmSwap','VmHWM']) +
            ' ' + String(p.pid).padStart(7) + '  ' + p.name + (p.group ? ' · ' + p.group : '')),
        '', '   Anon    File  Kernel   Shmem Reclaim  Unrecl   Service (MiB)',
        ...[...services].sort((a,b) => (b.anon || 0) - (a.anon || 0)).map(s =>
            values(s, ['anon','file','kernel','shmem','slab_reclaimable','slab_unreclaimable']) + '   ' + s.name),
        '', 'Host memory', ...details(host, bytes), '', 'Since boot', ...details(vm, String),
    ];
}

export function supervisorRows({bytes: memory, counts}) {
    return [...details(memory, bytes), ...details(counts, String)];
}

function snapshotRows(groups, live) {
    const revisions = new Map();
    for (const process of live?.processes ?? []) {
        for (const worker of process.workers ?? []) {
            const id = worker.placement?.task?.slice(0, 12);
            if (id) revisions.set(id, (revisions.get(id) ?? 0) + 1);
        }
    }
    const snapshots = groups.find(g => g.label === '/state')?.children ?? [];
    const copies = new Map();
    for (const {label, bytes} of snapshots) {
        const id = /^task-snapshots\/([0-9a-f]{12})-/.exec(label)?.[1];
        if (!id) continue;
        const record = copies.get(id) ?? { count: 0, bytes: 0 };
        record.count++;
        record.bytes += bytes;
        copies.set(id, record);
    }
    const summary = list => list.reduce((n,[,g]) => n + g.count, 0) + ' directories · ' +
        size(list.reduce((n,[,g]) => n + g.bytes, 0));
    const rows = [...copies].sort((a,b) => b[1].bytes - a[1].bytes);
    return [
        'Task snapshots · ' + summary(rows) + ' · ' + rows.length + ' revisions',
        revisions.size ? summary(rows.filter(([id]) => !revisions.has(id))) + ' without a visible task match'
            : 'Task revisions unavailable',
        'The planner and runtime may hold additional references. Check ownership before cleanup.',
        ...rows.map(([id,g]) => size(g.bytes).padStart(12) + '  ' + id + '  × ' + g.count +
            (revisions.size ? '  ·  visible tasks ' + (revisions.get(id) ?? 0) : '')),
    ];
}

export function storageRows({groups, partial}, live) {
    const row = (item, prefix = '') => size(item.bytes).padStart(12) + '  ' +
        new Date(item.updated).toISOString().slice(0,10) + '  ' + prefix + item.label;
    return [
        ...(partial ? ['Partial scan. Sizes are lower bounds.'] : []),
        ...snapshotRows(groups, live), '', 'Inventory · selected paths ≥1 MiB · modified date in UTC',
        ...groups.map(g => row(g)), '',
        ...groups.flatMap(g => g.children.map(child => row(child, g.label + '/'))),
    ];
}

function attachReports(dialog, request, monitor) {
    const panel = dialog.querySelector('#monitor-reports');
    const status = panel.querySelector('#report-status');
    const output = panel.querySelector('#report-output');
    const filter = panel.querySelector('#report-filter');
    const cancel = panel.querySelector('#report-cancel');
    let pending, lines = [];

    function render() {
        const needle = filter.value.trim().toLowerCase();
        const visible = needle ? lines.filter(line => line.toLowerCase().includes(needle)) : lines;
        output.textContent = visible.length ? visible.join('\n') : 'No matching lines.';
        output.scrollTop = 0;
    }
    function clear() {
        pending?.abort();
        pending = undefined;
        lines = [];
        filter.value = output.textContent = status.textContent = '';
        cancel.hidden = filter.hidden = output.hidden = true;
    }
    async function load(label, view, rows, body) {
        clear();
        const job = new AbortController();
        pending = job;
        cancel.hidden = false;
        status.textContent = 'Loading ' + label + '…';
        try {
            for (let attempt = 0; attempt < 100; attempt++) {
                const data = await request('/bots/activity?view=' + view, body, job.signal);
                if (pending !== job) return;
                if (data.pending && body) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    if (pending !== job) return;
                    continue;
                }
                lines = rows(data, monitor());
                status.textContent = label + ' · ' + new Date(data.sampledAt).toLocaleTimeString() +
                    (data.truncated || data.partial ? ' · partial' : '');
                filter.hidden = output.hidden = false;
                render();
                return;
            }
            throw Error('Storage scan timed out. Try again.');
        } catch (error) {
            if (pending === job) status.textContent = error.message;
        } finally {
            if (pending === job) {
                pending = undefined;
                cancel.hidden = true;
            }
        }
    }
    panel.querySelector('#report-memory').addEventListener('click', () => load('Memory','memory-report',memoryRows));
    panel.querySelector('#report-supervisor').addEventListener('click', () => load('Supervisor','supervisor-memory',supervisorRows));
    panel.querySelector('#report-storage').addEventListener('click', () => load('Storage','storage-report',storageRows,{}));
    filter.addEventListener('input', render);
    cancel.addEventListener('click', clear);
    dialog.addEventListener('close', clear);
}

export function monitorTerminal(dialog, request, monitor) {
    if (dialog.querySelector('#monitor-terminal')) attachTerminal(dialog);
    if (dialog.querySelector('#monitor-reports')) attachReports(dialog, request, monitor);
}
