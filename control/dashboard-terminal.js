// Interpret the prompt locally. No command, filter or path is sent to the host.
const help = [
    'Fleet terminal · read-only host diagnostics',
    'memory    free -m    ps -A    top    services    supervisor    pmap PID    meminfo    vmstat',
    'ps shows managed processes. ps -A shows host memory. A dash means unavailable.',
    'ls [-lh] [path]    cd [path]    pwd    du [-ah] [path]    df -h',
    'scan    audit    snapshots    revisions    ps     history    refresh    clear    help',
    'Filters  | grep [-i] text  | sort [-hrn]  | head -10  | tail -5  | wc -l',
    'Try  du -h /state | sort -hr    or    snapshots | head -10',
    'Paths are aliases. Sizes include descendants. Only selected entries ≥1 MiB appear.',
    'Use ↑ ↓ for history, Tab to complete, Ctrl+L to clear and Ctrl+C to cancel.',
];
const size = n => {
    const scale = Math.max(0, Math.min(4, Math.floor(Math.log2(n || 1) / 10)));
    return (n / 1024 ** scale).toFixed(scale ? 2 : 0) + ['B','KiB','MiB','GiB','TiB'][scale];
};
function numeric(line) {
    const match = /^\s*([\d.]+)([KMGT]?)/.exec(line);
    return match ? Number(match[1]) * 1024 ** (' KMGT'.indexOf(match[2]) || 0) : 0;
}
function filter(lines, part) {
    const [name, ...args] = part.split(/\s+/);
    if (name === 'wc' && args.join(' ') === '-l') return [String(lines.length)];
    if (name === 'grep') {
        const insensitive = args[0] === '-i';
        if (insensitive) args.shift();
        const text = args.join(' ').replace(/^(['"])(.*)\1$/, '$2');
        if (text) return lines.filter(line => insensitive ? line.toLowerCase().includes(text.toLowerCase()) : line.includes(text));
    }
    if (name === 'sort' && args.every(arg => /^-[hrn]+$/.test(arg))) {
        const flags = args.join('');
        lines.sort(/[hn]/.test(flags) ? (a, b) => numeric(a) - numeric(b) : undefined);
        return flags.includes('r') ? lines.reverse() : lines;
    }
    if (name === 'head' || name === 'tail') {
        const count = args.join(' ').match(/^(?:-n\s*|-)?(\d+)$/);
        if (count || !args.length) {
            const n = count ? Number(count[1]) : 10;
            return name === 'head' ? lines.slice(0,n) : n ? lines.slice(-n) : [];
        }
    }
    throw Error('Unknown filter or options. Type help.');
}

const memoryCommand = /^(free|top|services|supervisor|meminfo|vmstat|memory|ps\s+-A|pmap|cat\s+\/proc\/meminfo)(?:\s|\||$)/;

export function memoryLines(line, report) {
    const [first, ...pipe] = line.split('|').map(s => s.trim());
    const [cmd, ...args] = first.split(/\s+/);
    const { host, vm, processes, services } = report;
    const fmt = n => Number.isFinite(n) ? (n / 1048576).toFixed(1) : '—';
    const cols = fields => fields.map(v => String(v).padStart(7)).join(' ');
    const values = (obj, keys) => cols(keys.map(k => fmt(obj[k])));
    if (first === 'supervisor') {
        const rows = Object.entries(report.bytes).map(([name,n]) => name.padEnd(22) + fmt(n) + ' MiB');
        return pipe.reduce(filter, [...rows, ...Object.entries(report.counts).map(([name,n]) => name.padEnd(22) + n)]);
    }
    const summary = ['          Total    Free   Avail    Anon   Cache   Slab   Shmem  (MiB)',
        'RAM     ' + values(host,['MemTotal','MemFree','MemAvailable','AnonPages','Cached','Slab','Shmem']),
        'Swap    ' + values(host,['SwapTotal','SwapFree'])];
    const rows = ['    RSS     PSS    Anon    File    Swap    Peak     PID  Process · service (MiB)',
        ...processes.map(p => values(p,['VmRSS','Pss','RssAnon','RssFile','VmSwap','VmHWM']) +
            ' ' + cols([p.pid]) + '  ' + p.name + (p.group ? ' · ' + p.group : ''))];
    const groups = ['   Anon    File  Kernel   Shmem  Reclaim  Unrecl   Service (MiB)',
        ...[...services].sort((a,b) => (b.anon || 0) - (a.anon || 0)).map(s =>
            values(s,['anon','file','kernel','shmem','slab_reclaimable','slab_unreclaimable']) + '   ' + s.name)];
    const detail = obj => Object.entries(obj).filter(([,n]) => Number.isFinite(n)).map(([k,n]) => k.padEnd(20) + fmt(n) + ' MiB');
    let result;
    if (/^free(?:\s+-[mh])?$/.test(first)) result = summary;
    else if (first === 'meminfo' || first === 'cat /proc/meminfo') result = detail(host);
    else if (first === 'vmstat') result = [...summary, 'Since boot', ...Object.entries(vm).map(([k,v]) => k + ' ' + v)];
    else if (first === 'ps -A' || first === 'top') result = rows;
    else if (first === 'services') result = services.length ? groups : ['Service accounting unavailable.'];
    else if (first === 'memory') result = [...summary, ...rows.slice(0, 13), ...groups.slice(0, 9)];
    else if (cmd === 'pmap' && args.length === 1 && /^\d+$/.test(args[0])) {
        const p = processes.find(p => p.pid === Number(args[0]));
        if (!p) throw Error('PID not present in the latest reading.');
        const { pid, name, group, rss, ...counters } = p;
        result = [pid + ' ' + name + ' · ' + (group || 'unknown service'), ...detail(counters)];
    } else throw Error('Unsupported memory options. Type help.');
    return pipe.reduce(filter, result);
}

export function terminalSession(monitor) {
    let cwd = '/';
    let entries = [];
    const resolve = input => {
        const segments = [];
        for (const part of (input.startsWith('/') ? input : cwd + '/' + input).split('/')) {
            if (part === '..') segments.pop();
            else if (part && part !== '.') segments.push(part);
        }
        return '/' + segments.join('/');
    };
    const below = (path, all) => {
        const prefix = path === '/' ? '/' : path + '/';
        return entries.filter(e => e.path.startsWith(prefix) && (all || !e.path.slice(prefix.length).includes('/')));
    };
    function read(cmd, args) {
        if (cmd === 'help') return help;
        if (cmd === 'pwd') return [cwd];
        const live = monitor();
        if (cmd === 'df') {
            const fs = live?.storage?.state;
            if (!fs) throw Error('Waiting for Monitor storage data.');
            return ['Total      Used       Available    Used%',
                [size(fs.totalBytes), size(fs.usedBytes), size(fs.availableBytes),
                    Math.round(1000 * fs.usedBytes / fs.totalBytes) / 10 + '%'].join('   ')];
        }
        if (cmd === 'ps' || cmd === 'revisions' || cmd === 'audit') {
            if (!live?.processes) throw Error('Waiting for process readings.');
            if (cmd === 'ps') return ['PID     CPU     RSS       Process', ...live.processes.map(p =>
                [p.pid, p.cpuPercent == null ? '—' : p.cpuPercent.toFixed(1) + '%',
                    p.rssBytes == null ? '—' : size(p.rssBytes), p.kind, p.groupName || p.bot || ''].join('  '))];
            const counts = new Map();
            for (const p of live.processes) for (const w of p.workers || []) {
                const rev = w.placement?.task?.slice(0,12);
                if (rev) counts.set(rev, (counts.get(rev) || 0) + 1);
            }
            if (cmd === 'audit') {
                if (!entries.length) throw Error('Run scan first.');
                const rows = below('/state/task-snapshots', false);
                if (!rows.length) throw Error('No snapshot details available.');
                const unmatched = rows.filter(row => !counts.has(row.path.split('/').at(-1).slice(0,12)));
                const groups = new Map();
                for (const row of rows) {
                    const id = row.path.split('/').at(-1).slice(0,12);
                    const group = groups.get(id) ?? { count: 0, bytes: 0 };
                    group.count++;
                    group.bytes += row.bytes;
                    groups.set(id, group);
                }
                const describe = list => list.length + ' directories · ' + size(list.reduce((total, row) => total + row.bytes, 0));
                return [describe(rows) + ' · ' + groups.size + ' revisions',
                    counts.size ? describe(unmatched) + ' without a visible task match' : 'Task revisions unavailable',
                    'The planner and runtime may hold additional pins. Check ownership before cleanup.',
                    'Repeated revisions · all copies included',
                    ...[...groups].filter(([,g]) => g.count > 1).sort((a,b) => b[1].bytes - a[1].bytes)
                        .map(([id,g]) => size(g.bytes).padStart(12) + '  ' + id + '  × ' + g.count)];
            }
            return ['Visible task revisions only. Other pins may exist.', ...Array.from(counts, ([rev,n]) => rev + '   ' + n + ' tasks')];
        }
        if (!['cd','du','ls','snapshots'].includes(cmd)) throw Error(cmd + ': unavailable in this read-only terminal. Type help.');
        if (!entries.length) throw Error('Run scan first.');
        const options = args.filter(a => a.startsWith('-')).join('');
        const paths = args.filter(a => !a.startsWith('-'));
        if (!/^[-ahl]+$/.test(options || '-') || paths.length > 1) throw Error('Check options with help.');
        const path = cmd === 'snapshots' ? '/state/task-snapshots' : resolve(paths[0] ?? (cmd === 'cd' ? '/' : '.'));
        const item = entries.find(e => e.path === path);
        if (path !== '/' && !item) throw Error(path + ': outside this inventory or below 1 MiB.');
        const selected = below(path, options.includes('a'));
        if (cmd === 'cd') {
            if (!selected.length && path !== '/') throw Error('No listed children here.');
            cwd = path;
            return [];
        }
        if (!selected.length && item) selected.push(item);
        return selected.sort((a,b) => b.bytes - a.bytes).map(e => {
            const bytes = options.includes('h') || cmd === 'snapshots' ? size(e.bytes) : String(e.bytes);
            const date = options.includes('l') || cmd === 'snapshots' ? new Date(e.updated).toISOString().slice(0,10) + '  ' : '';
            return (cmd === 'ls' && !options.includes('l') ? '' : bytes.padStart(12) + '  ' + date) + e.path;
        });
    }
    return {
        get cwd() { return cwd; },
        complete(prefix) {
            const choices = entries.map(e => e.path).filter(p => p.startsWith(resolve(prefix)) && !p.slice(resolve(prefix).length).includes('/'));
            return choices.length === 1 ? choices[0] : prefix;
        },
        update(data) {
            entries = data.groups.flatMap(group => [{ ...group, path: group.label },
                ...group.children.map(child => ({ ...child, path: group.label + '/' + child.label }))]);
            if (!entries.some(e => e.path === cwd)) cwd = '/';
        },
        run(line, history = []) {
            const [first, ...pipe] = line.split('|').map(s => s.trim());
            const [cmd, ...args] = first.split(/\s+/);
            return pipe.reduce(filter, cmd === 'history' ? [...history] : read(cmd, args));
        },
    };
}

export function monitorTerminal(dialog, request, monitor) {
    const panel = dialog.querySelector('#monitor-terminal');
    if (!panel) return;
    const input = panel.querySelector('input');
    const output = panel.querySelector('pre');
    const prompt = panel.querySelector('label');
    const status = panel.querySelector('[role=status]');
    const history = [];
    let session = terminalSession(monitor);
    let position = 0, pending, ready = false;
    function print(...lines) {
        if (!lines.length) return;
        output.textContent = (output.textContent + lines.join('\n') + '\n').slice(-100000);
        output.scrollTop = output.scrollHeight;
    }
    async function memory(line) {
        if (pending) return;
        const job = new AbortController();
        pending = job;
        input.readOnly = true;
        try {
            const supervisor = line.split('|')[0].trim() === 'supervisor';
            const view = supervisor ? 'supervisor-memory' : 'memory-report';
            const data = await request('/bots/activity?view=' + view, undefined, job.signal);
            if (job.signal.aborted) return;
            if (supervisor ? !data.counts : !data.host || !Array.isArray(data.processes)) throw Error('Memory report unavailable.');
            print('Host · ' + new Date(data.sampledAt).toLocaleTimeString() + (data.truncated ? ' · truncated' : ''),
                ...memoryLines(line, data));
        } catch (error) {
            if (!job.signal.aborted) print(error.message);
        } finally {
            if (pending === job) {
                pending = undefined;
                input.readOnly = false;
            }
        }
    }
    async function scan() {
        if (pending) return;
        const job = new AbortController();
        pending = job;
        input.readOnly = true;
        status.textContent = 'Measuring storage…';
        try {
            for (let i = 0; i < 100; i++) {
                const data = await request('/bots/activity?view=storage-report', {}, job.signal);
                if (job.signal.aborted) return;
                if (data.pending) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    job.signal.throwIfAborted();
                    continue;
                }
                if (!Array.isArray(data.groups)) throw Error('Storage report is unavailable.');
                session.update(data);
                ready = true;
                status.textContent = (data.partial ? 'Partial scan · ' : 'Measured ') + new Date(data.sampledAt).toLocaleTimeString();
                if (data.partial) print('Some locations could not be read. Sizes are lower bounds.');
                print('Inventory · selected paths ≥1 MiB · updated at most every 5 minutes', ...session.run('du -h /'));
                return;
            }
            throw Error('Scan timed out. Type refresh to retry.');
        } catch (error) {
            if (!job.signal.aborted) {
                status.textContent = ready ? 'Previous scan' : 'Scan unavailable';
                print(error.message, 'Type refresh to retry.');
            }
        } finally {
            if (pending === job) {
                pending = undefined;
                input.readOnly = false;
                prompt.textContent = session.cwd + ' $';
            }
        }
    }
    function cancel() {
        pending?.abort();
        pending = undefined;
        input.readOnly = false;
        input.value = '';
        position = history.length;
    }
    panel.addEventListener('toggle', () => {
        if (!panel.open) return;
        input.focus({preventScroll:true});
        if (!ready && !output.textContent) {
            print('Type memory for host RAM, ps -A for all visible processes or help for commands.',
                'Type scan for directory sizes, then audit to compare snapshots. Scanning can increase disk I/O.');
        }
    });
    input.addEventListener('keydown', event => {
        const key = event.key;
        if (event.ctrlKey && key === 'l') output.textContent = '';
        else if (event.ctrlKey && key === 'c' && !window.getSelection()?.toString() && input.selectionStart === input.selectionEnd) {
            if (pending) status.textContent = 'Stopped waiting';
            cancel();
            print('^C');
        } else if (pending) return;
        else if (key === 'ArrowUp' || key === 'ArrowDown') {
            position = Math.min(history.length, Math.max(0, position + (key === 'ArrowUp' ? -1 : 1)));
            input.value = history[position] ?? '';
            input.setSelectionRange(input.value.length, input.value.length);
        } else if (key === 'Tab' && !event.shiftKey && /\s\S+$/.test(input.value)) {
            const completed = input.value.replace(/\S+$/, prefix => session.complete(prefix));
            if (completed === input.value) return;
            input.value = completed;
        } else if (key === 'Enter' && !event.isComposing) {
            const line = input.value.trim();
            input.value = '';
            if (!line) return;
            if (history.at(-1) !== line) history.push(line);
            if (history.length > 100) history.shift();
            position = history.length;
            print(session.cwd + ' $ ' + line);
            if (line === 'clear') output.textContent = '';
            else if (memoryCommand.test(line)) void memory(line);
            else if (line === 'refresh' || line === 'scan') void scan();
            else {
                try { print(...session.run(line, history)); }
                catch (error) { print(error.message); }
                prompt.textContent = session.cwd + ' $';
            }
        } else return;
        event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        history.length = 0;
        cancel();
        session = terminalSession(monitor);
        ready = panel.open = false;
        output.textContent = status.textContent = '';
        prompt.textContent = '/ $';
    });
}
