// One signed-in page owns fleet readings. Each scope has a single in-flight
// batch, versioned metadata and account rows. Nothing is persisted to storage.
export function createPlanReadings(request, changed, hidden = () => false, clock = Date.now) {
    const make = () => ({rows:new Map(), views:new Map(), versions:new Map(), at:0, epoch:0});
    const plans = make(), items = make();
    let roster = [];
    const scopes = {plans,items};

    function invalidate(state) {
        state.epoch++;
        state.pending = undefined;
        state.at = 0;
        state.versions.clear();
    }

    async function batch(scope, names, force = false) {
        const state = scopes[scope];
        const wanted = [...new Set(names)];
        const startEpoch = state.epoch;
        if (!wanted.length) return;
        if (state.pending) {
            const covered = wanted.every(name => state.pendingNames.has(name));
            await state.pending;
            if (startEpoch !== state.epoch || covered) return;
            if (state.pending) return batch(scope,wanted,force);
        }
        if (!force && state.at && clock() - state.at < (scope === 'plans' ? 12000 : 30000) &&
            wanted.every(name => state.rows.has(name))) return;
        const epoch = state.epoch;
        const query = new URLSearchParams({view:'fleet-readings',scope,
            known:JSON.stringify(Object.fromEntries(wanted.filter(name => state.versions.has(name))
                .map(name => [name,state.versions.get(name)])))});
        for (const name of wanted) query.append('bot',name);
        if (state.catalogVersion) query.set('catalog',state.catalogVersion);
        if (state.sharedVersion) query.set('shared',state.sharedVersion);
        const pending = (async () => {
            try {
                const result = await request('/bots/activity?' + query);
                if (epoch !== state.epoch) return;
                if (!result?.versions || !result?.rows) throw Error('Fleet readings unavailable.');
                const metadataChanged = result.catalogVersion !== state.catalogVersion || result.sharedVersion !== state.sharedVersion;
                if (result.catalogVersion !== state.catalogVersion) {
                    if (!Object.hasOwn(result,'catalog')) throw Error('Fleet catalog unavailable.');
                    state.catalog = result.catalog;
                    state.catalogVersion = result.catalogVersion;
                }
                if (result.sharedVersion !== state.sharedVersion) {
                    if (!Object.hasOwn(result,'shared')) throw Error('Fleet metadata unavailable.');
                    state.shared = result.shared;
                    state.sharedVersion = result.sharedVersion;
                }
                for (const name of wanted) {
                    if (!Object.hasOwn(result.versions,name)) {
                        state.versions.delete(name);
                        // Keep a previously verified plan during transient failures;
                        // item availability must be re-established before use.
                        if (scope === 'items') state.rows.delete(name);
                        else if (!state.views.has(name)) {
                            state.views.set(name,{error:Error('Plan unavailable.')});
                            changed(name);
                        }
                        continue;
                    }
                    const updated = Object.hasOwn(result.rows,name);
                    if (updated) state.rows.set(name,result.rows[name]);
                    state.versions.set(name,result.versions[name]);
                    if (scope === 'plans' && (updated || metadataChanged)) {
                        const row = state.rows.get(name);
                        if (!row) continue;
                        state.views.set(name,{...row,data:{...state.shared,catalog:state.catalog,...row.data}});
                        changed(name);
                    }
                }
                state.at = state.observedAt = clock();
                if (scope === 'plans' && metadataChanged) for (const [name,row] of state.rows) {
                    if (wanted.includes(name)) continue;
                    state.views.set(name,{...row,data:{...state.shared,catalog:state.catalog,...row.data}});
                    changed(name);
                }
            } catch (error) {
                if (epoch !== state.epoch) return;
                if (scope === 'plans') for (const name of wanted) {
                    state.versions.delete(name);
                    if (!state.views.has(name)) {
                        state.views.set(name,{error});
                        changed(name);
                    }
                }
                else throw error;
            }
        })();
        state.pending = pending;
        state.pendingNames = new Set(wanted);
        try { await pending; } finally {
            if (state.pending === pending) state.pending = undefined;
        }
    }

    function retain(state,names) {
        for (const name of state.rows.keys()) if (!names.has(name)) state.rows.delete(name);
        for (const name of state.views.keys()) if (!names.has(name)) state.views.delete(name);
        for (const name of state.versions.keys()) if (!names.has(name)) state.versions.delete(name);
    }

    async function preload(names, force = false, priority) {
        const next = [...new Set(names)];
        const membership = new Set(next);
        if (next.length !== roster.length || roster.some(name => !membership.has(name))) {
            for (const state of Object.values(scopes)) {
                invalidate(state);
                retain(state,membership);
                if (!next.length) {
                    state.catalog = state.shared = state.catalogVersion = state.sharedVersion = undefined;
                }
            }
        }
        roster = next;
        if (!roster.length || (hidden() && !force)) return Promise.resolve();
        // Plans have priority over warming item panels. Subsequent calls share
        // the inflight batch and refresh warm item data at most every 30 seconds.
        // On the first visit, deliver the selected plan before waiting for
        // the rest of the roster. Subsequent refreshes remain one fleet batch.
        const first = !force && priority && membership.has(priority) && !plans.views.has(priority);
        if (first) {
            await batch('plans',[priority]);
            if (!roster.length || !roster.includes(priority) || hidden()) return;
        }
        await batch('plans',first ? roster.filter(name => name !== priority) : roster,force);
        if (roster.length && !hidden()) void batch('items',roster).catch(() => {});
    }

    function saved(name,plan) {
        invalidate(plans);
        const row = plans.rows.get(name);
        if (row && plans.views.get(name)?.data) {
            const data = {...plans.views.get(name).data,plan};
            plans.rows.set(name,{...row,data:{...row.data,plan}});
            plans.views.set(name,{...plans.views.get(name),data});
            delete plans.views.get(name).summary;
            changed(name);
        }
        if (roster.length) void batch('plans',roster,true);
    }

    function peekItems(names) {
        if (!items.shared || !names.every(name => items.rows.has(name))) return;
        return {metadata:{...items.shared,catalog:items.catalog},at:items.observedAt,
            rows:names.map(name => {
                const row = items.rows.get(name);
                return [row.pack,row.gear,{bank:row.bank}];
            })};
    }

    async function readItems(names,force = false) {
        await batch('items',names,force);
        return peekItems(names) ?? {metadata:{...items.shared,catalog:items.catalog},at:items.observedAt,
            rows:names.map(name => {
                const row = items.rows.get(name);
                return [row?.pack,row?.gear,{bank:row?.bank}];
            })};
    }

    return {get:name => plans.views.get(name), preload, refresh:async name => {
            // A tab switch or editor refresh needs a read that started after the
            // request. Wait out an older batch, then share the next one.
            const {pending, epoch} = plans;
            if (pending) await pending;
            if (epoch !== plans.epoch) return;
            await batch('plans',[name],true);
            if (!plans.versions.has(name)) throw Error('Plan refresh unavailable.');
        }, saved,
        peekItems, readItems, invalidateItems:() => invalidate(items)};
}
