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
    for (const id of ['desk-layout', 'desk-rows', 'desk-detail', 'fleet-panel', 'skill-preset', 'quest-scope',
        'commands-open', 'command-history', 'command-history-logs', 'history-trips', 'command-history-issued',
        'fleet-map-open', 'travel-map', 'map-quick', 'map-checks', 'map-apply', 'destination-picker',
        'map-library', 'command-review', 'desk-review-route', 'command-review-send', 'plan-dialog', 'audit-dialog']) {
        expect(html.split('id="' + id + '"')).toHaveLength(2);
    }
    expect(html).toContain('id="map-apply" class="workspace-primary" disabled');
});
