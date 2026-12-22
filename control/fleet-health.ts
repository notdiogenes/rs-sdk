import type { MonitorSample } from './dashboard-monitor';

// Consume existing half-second measurements. CPU is expressed per core.
export function fleetHealth() {
    const active = new Map<string, number>();
    const alerts = new Set<string>();
    let maintenanceBusy = false;
    let plannerBusy = false;
    let prior = 0;
    function observe(label: string, bad: boolean, now: number, delay = 30_000) {
        if (!bad) {
            active.delete(label);
            alerts.delete(label);
        } else {
            if (!active.has(label)) active.set(label, now);
            if (now - active.get(label)! >= delay) alerts.add(label);
        }
    }
    function sample({ at, host, processes }: MonitorSample) {
        if (at - prior > 5000) {
            active.clear();
            alerts.clear();
        }
        prior = at;
        const pressure = (host?.availableBytes ?? Infinity) < 256 * 1024 ** 2 || (host?.memoryFullAvg10 ?? 0) >= 2;
        observe('Low memory or memory stalls', pressure, at);
        observe('Multiple route planner workers', (host?.plannerWorkers ?? 0) > 1, at, 10_000);
        plannerBusy = processes.some(p => p.kind === 'toolkit-planner' && (p.cpuPercent ?? 0) >= 80);
        maintenanceBusy = pressure || plannerBusy || (host?.stealPercent ?? 0) >= 20
            || processes.reduce((sum, p) => sum + (p.cpuPercent ?? 0), 0) >= 90;
        observe('High route planner CPU', plannerBusy, at);
    }
    function roster(expected: number, offline: number, pendingSince: number | undefined, now: number) {
        observe('Multiple active bots offline', offline >= 2 && offline * 2 >= expected, now, 60_000);
        observe('Deployment pending for over five minutes', pendingSince !== undefined && now - pendingSince >= 300_000, now, 0);
    }
    return { sample, roster, deferMaintenance: () => maintenanceBusy && Date.now() - prior < 5000,
        overloaded: () => plannerBusy && Date.now() - prior < 5000,
        status: () => [...alerts].join(' · ') };
}
