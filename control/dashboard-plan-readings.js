import { needsBank } from './dashboard-progress';
import { needsSupplies } from './progression-spec';

// One signed-in page owns these readings. A selection never owns or cancels a fleet read.
export function createPlanReadings(request, changed) {
    const entries = new Map();

    async function refresh(name) {
        let entry = entries.get(name);
        if (entry?.read) return;
        if (!entry) entries.set(name, entry = {});
        const read = entry.read = new AbortController();
        const get = view => request('/bots/activity?view=' + view + '&bot=' + encodeURIComponent(name), undefined, read.signal);
        try {
            const data = await get('plan');
            if (read.signal.aborted) return;
            if (!Array.isArray(data.catalog)) throw Error('Plan unavailable.');
            const plan = data.plan;
            const upcoming = plan?.steps.slice(plan.index) || [];
            const catalog = new Map(data.catalog.map(meta => [meta.id, meta]));
            const supplies = needsSupplies(upcoming[0]) && !plan.work?.inserted;
            const bankNeeded = supplies || upcoming.some(step => needsBank(step, catalog.get(step.task)));
            const optional = view => get(view).catch(() => null);
            const [stock, pack, gear] = await Promise.all([
                bankNeeded && optional('bank'), supplies && optional('inventory'), supplies && optional('equipment'),
            ]);
            if (read.signal.aborted) return;
            const next = { data, bank:stock?.bank, pack, gear };
            // Keep the existing controls, focus and item canvases when the reading is identical.
            if (entry.value?.data && Object.keys(next).every(key =>
                JSON.stringify(next[key]) === JSON.stringify(entry.value[key]))) return;
            entry.value = next;
        } catch (error) {
            if (read.signal.aborted || entry.value?.data) return;
            entry.value = { error };
        } finally {
            if (entry.read === read) entry.read = undefined;
        }
        changed(name);
    }

    function remove(name) {
        entries.get(name)?.read?.abort();
        entries.delete(name);
    }

    function preload(names) {
        const fleet = new Set(names);
        for (const name of entries.keys()) if (!fleet.has(name)) remove(name);
        for (const name of fleet) void refresh(name);
    }

    function saved(name, plan) {
        const entry = entries.get(name);
        if (!entry) return;
        // A GET started before the write must never undo the server's accepted result.
        entry.read?.abort();
        entry.read = undefined;
        if (entry.value?.data) {
            const { data, bank, pack, gear } = entry.value;
            entry.value = { bank, pack, gear, data:{ ...data, plan } };
            changed(name);
        }
        void refresh(name);
    }

    return { get:name => entries.get(name)?.value, preload, refresh, saved };
}
