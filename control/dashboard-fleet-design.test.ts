import { expect, test } from 'bun:test';
import { fleetPage } from './dashboard-fleet-page';

const checkedAt = '2026-12-20T17:00:00Z';
const scout = {
    name: 'Scout', status: 'Online', activity: 'Mining <ore>', clientLocation: 'VPS',
    lastActivity: null, location: 'X 3185, Z 3436 · Plane 0', control: { bot: 'Scout', running: true },
} as const;
const page = (enabled: boolean) => fleetPage({
    nonce: 'fixture', controls: '', fleetStyle: '', displayTimeZone: 'UTC', refreshSeconds: 15, questCatalog: [],
    data: { checkedAt, supportsTemporaryCommands: enabled || undefined, supportsManualControl: true, supportsAgentControl: true,
        bots: [scout, { ...scout, name: 'Pilot', manualControl: true, control: undefined },
            { ...scout, name: 'Agent', controlMode: 'agent', control: undefined }] },
});

test('the new roster reuses one actionable card per account and respects its control mode', () => {
    const html = page(true);
    expect(html).toContain('Mining &lt;ore&gt;');
    expect(html.match(/data-bot-row /g)).toHaveLength(3);
    for (const action of ['skill-stats', 'runtime-bot', 'inventory', 'bank', 'equipment', 'history-bot', 'audit-bot',
        'open-game', 'plan-bot', 'manual-bot', 'agent-bot', 'locate', 'command-bot', 'travel-bot']) {
        expect(html.split('data-' + action + '="Scout"')).toHaveLength(2);
    }
    expect(html).toContain('data-bot="Scout" data-action="stop"');
    expect(html).toContain('data-agent-activity="Agent"');
    expect(html).toContain('data-manual-bot="Pilot" aria-pressed="true"');
    expect(html).not.toMatch(/data-(?:command|travel)-bot="(?:Pilot|Agent)"/);
    expect(page(false)).not.toMatch(/data-(?:command|travel|history)-bot="/);
});

test('navigation, map, command review and original logs keep unique controls', () => {
    const html = page(true);
    for (const id of ['monitor-accounting', 'monitor-peak', 'monitor-peak-select', 'monitor-peaks-load', 'monitor-peak-detail', 'daily-dialog', 'stock-open', 'group-plan-open', 'session-open', 'stock-search', 'bank-transfer', 'arrival-plan',
        'desk-layout', 'desk-rows', 'desk-detail', 'fleet-panel', 'skill-preset', 'quest-scope',
        'commands-open', 'command-history', 'command-history-logs', 'history-trips', 'command-history-issued',
        'fleet-map-open', 'travel-map', 'map-quick', 'map-checks', 'map-apply', 'destination-picker',
        'map-library', 'command-review', 'desk-review-route', 'command-review-send', 'plan-dialog', 'audit-dialog']) {
        expect(html.split('id="' + id + '"')).toHaveLength(2);
    }
    expect(html).not.toMatch(/id="(?:command-dialog|workspace-inventory|workspace-equipment|workspace-bank|command-staged-actions)"/);
    for (const id of ['item-desk', 'action-editor', 'review-stage', 'command-stop', 'command-run-now', 'command-wait-bank']) {
        expect(html.split('id="' + id + '"')).toHaveLength(2);
    }
    expect(html).toContain('id="map-apply" class="workspace-primary" disabled');
});

test('location snapshots preserve the plane and only expose current reported destinations', () => {
    const reason = 'Walking to Ardougne South Bank to bank loot';
    const html = fleetPage({
        nonce: 'fixture', controls: '', fleetStyle: '', displayTimeZone: 'UTC', refreshSeconds: 15, questCatalog: [],
        taskActivity: new Map([['Scout', { at: checkedAt, reason }], ['Old', { at: '2026-12-20T16:00:00Z', reason }]]),
        data: { checkedAt, bots: [scout,
            { ...scout, name: 'Old', control: { bot: 'Old', running: true }, location: 'X 100, Z 200' },
            { ...scout, name: 'Upper', location: undefined, worldLocation: 'X 1, Z 2 · Plane 3', control: undefined },
        ] },
    });
    const { rows } = JSON.parse(html.match(/id="fleet-roster">(.+?)<\/script>/)![1]!);
    expect(rows[0]).toMatchObject({ position: { x: 3185, z: 3436, level: 0 }, walkingTo: 'Ardougne South Bank' });
    expect(rows[1].position).toBeNull();
    expect(rows[1].walkingTo).toBeUndefined();
    expect(rows[2].position).toEqual({ x: 1, z: 2, level: 3 });
});

test('plan cards offer Pause while running and Resume while paused or blocked', () => {
    const render = (status: 'running' | 'paused' | 'blocked' | 'complete', manualControl = false) => fleetPage({
        nonce: 'fixture', controls: '', fleetStyle: '', displayTimeZone: 'UTC', refreshSeconds: 15, questCatalog: [],
        data: { checkedAt, bots: [{ ...scout, manualControl: manualControl || undefined, control: { bot: 'Scout', running: status === 'running' },
            plan: { status, index: 0, length: 1, label: 'Mine coal' } }] },
    });
    const running = render('running');
    expect(running).toContain('data-bot="Scout" data-action="pause"');
    expect(running).not.toContain('data-resume-plan=');
    for (const status of ['paused', 'blocked'] as const) {
        const html = render(status);
        expect(html).toContain('data-resume-plan="Scout" aria-label="Resume plan"');
        expect(html).not.toContain('data-action="pause"');
    }
    expect(render('paused')).toContain('Paused · Mine coal');
    expect(render('complete')).not.toContain('data-resume-plan=');
    expect(render('paused', true)).not.toContain('data-resume-plan=');
});

test('map removes generic help while preserving decision controls and conditional warnings', () => {
    const html = page(true);
    expect(html).not.toContain('id="map-help"');
    expect(html).not.toContain('Dashed lines show direction');
    expect(html).toContain('id="map-instructions" hidden');
    for (const id of ['map-apply','map-status','map-live-note','map-quick']) expect(html).toContain('id="' + id + '"');
});

test('AWS readings and process Monitor use separate explicitly identified tables', async () => {
    const html = page(true);
    expect(html).toMatch(/id="monitor-aws-readings"/);
    expect(html).toMatch(/id="monitor-process-table" class="monitor-table"/);
    const controls = await Bun.file(new URL('./public-status-controls.js', import.meta.url)).text();
    expect(controls).toContain("const monitorTable = monitorField('process-table');");
    expect(controls).toContain("const target = monitorField('aws-readings');");
    expect(controls).not.toContain("monitorDialog.querySelector('.monitor-table')");
});
