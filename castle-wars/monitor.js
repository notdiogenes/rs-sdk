// Loaded with the authenticated Monitor. No polling while the dialog is closed.
export function castleMonitor(dialog) {
    const panel = document.createElement('section');
    panel.className = 'monitor-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Castle Wars');
    panel.innerHTML = `<div class="monitor-panel-header" style="align-items:center;justify-content:flex-start;gap:10px">
        <h3>Castle Wars</h3><strong data-state></strong><span data-usage></span>
        <span data-result role="status" style="margin-inline-end:auto"></span>
        <button type="button" data-setup hidden>Copy setup command</button>
        <button type="button" data-action="update">Update</button>
        <button type="button" data-action="start">Start</button>
        <button type="button" data-action="restart">Restart</button>
        <button type="button" data-action="stop">Stop</button>
    </div>`;
    dialog.querySelector('.monitor-aws').before(panel);
    const state = panel.querySelector('[data-state]');
    const usage = panel.querySelector('[data-usage]');
    const result = panel.querySelector('[data-result]');
    const buttons = [...panel.querySelectorAll('[data-action]')];
    const setup = panel.querySelector('[data-setup]');
    setup.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText('bash ~/rs-sdk-sync/castle-wars/install.sh');
            result.textContent = 'Copied for SSH';
        } catch {
            result.textContent = 'bash ~/rs-sdk-sync/castle-wars/install.sh';
        }
    });
    const labels = { active: 'Running', inactive: 'Stopped', activating: 'Starting', deactivating: 'Stopping', failed: 'Failed' };
    let timer, previous, pending, busy = false;
    const disable = () => buttons.forEach(button => { button.disabled = true; });
    function render(data) {
        panel.hidden = false;
        setup.hidden = !!data.available;
        if (!data.available) {
            state.textContent = 'Setup required';
            usage.textContent = '';
            for (const button of buttons) button.hidden = true;
            return;
        }
        const running = data.state === 'active';
        const stopped = data.state === 'inactive';
        state.textContent = labels[data.state] || 'Unknown';
        const values = [];
        const at = performance.now();
        if (running && typeof data.sharedBun === 'boolean') values.push(data.sharedBun ? 'Shared Bun' : 'Separate Bun');
        if (running && Number.isFinite(data.memory)) values.push((data.memory / 1048576).toFixed(0) + ' MiB');
        if (running && previous?.pid === data.pid && Number.isFinite(data.cpuNs) && Number.isFinite(previous?.cpuNs)
            && data.cpuNs >= previous.cpuNs && at - previous.at >= 500) {
            values.push(((data.cpuNs - previous.cpuNs) / (at - previous.at) / 10000).toFixed(1) + '% CPU');
        }
        previous = running ? { ...data, at } : undefined;
        if (stopped && data.current) values.push('Up to date');
        usage.textContent = values.join(' · ');
        for (const button of buttons) {
            const action = button.dataset.action;
            const enabled = { start: stopped || data.state === 'failed', restart: running,
                stop: running || data.state === 'activating' || data.state === 'failed', update: stopped && !data.current };
            button.hidden = !enabled[action];
            button.disabled = !enabled[action];
        }
    }

    async function refresh(action) {
        if (busy || !dialog.open) return;
        clearTimeout(timer);
        pending?.abort();
        const controller = pending = new AbortController();
        if (action) {
            busy = true;
            disable();
            result.textContent = { stop: 'Stopping…', start: 'Starting…', restart: 'Restarting…', update: 'Updating…' }[action];
        }
        try {
            const response = await fetch('/bots/activity?view=castle-wars', {
                cache: 'no-store', credentials: 'same-origin', redirect: 'error',
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(34000)]),
                ...(action && { method: 'POST', body: JSON.stringify({ action }),
                    headers: { 'Content-Type': 'application/json', 'X-Fleet-Action': 'castle-wars' } }),
            });
            const data = await response.json();
            if (pending !== controller || !dialog.open) return;
            if (!response.ok) throw Error(data.error || 'Service unavailable');
            render(data);
            if (action || data.available) result.textContent = '';
        } catch (error) {
            if (pending !== controller || !dialog.open) return;
            disable();
            panel.hidden = false;
            setup.hidden = true;
            for (const button of buttons) button.hidden = true;
            state.textContent = '';
            usage.textContent = '';
            result.textContent = error.message;
        } finally {
            if (action) busy = false;
            if (pending === controller && dialog.open) timer = setTimeout(() => refresh(), action ? 1500 : 10000);
        }
    }
    for (const button of buttons) button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'restart' && !confirm('Restart Castle Wars and disconnect current players?')) return;
        void refresh(action);
    });
    dialog.addEventListener('close', () => {
        clearTimeout(timer);
        if (!busy) pending?.abort();
        previous = undefined;
        panel.hidden = true;
    });
    return () => { void refresh(); };
}
