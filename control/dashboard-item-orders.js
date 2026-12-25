// Share the queue size check between the tray and API. A single Collect can
// span the fleet, with repeat trips counted separately for each bank donor.
export function fitsCommandLimit(steps, maxSteps) {
    if (steps.length <= Math.max(1, maxSteps || 0)) return true;
    if (!maxSteps) return false;
    const rule = steps[0]?.transfer;
    if (rule?.reserve == null || !['bank', 'here'].includes(rule.destination)) return false;
    const item = steps[0].items?.[0]?.item;
    const trips = new Map();
    for (const step of steps) {
        if (!['trade', 'transfer'].includes(step?.action) || step.queueAtBank || step.manualRecipient ||
            step.transfer?.source !== 'bank' || step.transfer.destination !== rule.destination ||
            step.transfer.reserve !== rule.reserve || step.items?.[0]?.item !== item ||
            typeof step.partner !== 'string') return false;
        const worker = step.partner.trim().toLowerCase();
        const count = (trips.get(worker) || 0) + 1;
        if (count > (rule.destination === 'here' ? 1 : maxSteps)) return false;
        trips.set(worker, count);
    }
    return true;
}

// Compile a reviewed tray into independent Fleet Desk sequences. The runtime
// reserves a sender and managed partners; pure transfers release finished partners.
export function itemOrders(actions, names, maxSteps) {
    const owners = new Map(),
        orders = new Map();
    // Typed actions keep their own boundary, settings and wait-for-bank flag.
    const explicit = new Set();
    for (const a of actions) {
        const sender = names[a.b];
        for (const index of [a.b, ...(a.to ?? [])]) {
            const name = names[index];
            if (!name || !sender) throw Error('An account is unavailable. Refresh items.');
            if (owners.has(name) && owners.get(name) !== sender) {
                throw Error(name + ' participates in two queues. Send one queue first.');
            }
            owners.set(name, sender);
        }
        if (!orders.has(sender)) orders.set(sender, []);
        const steps = orders.get(sender);
        function add(action, quantity = a.n, partner) {
            const order = { item: String(a.k), quantity, noted: false };
            const last = steps.at(-1);
            if (
                (action === 'deposit' || action === 'withdraw') &&
                last?.action === action && !explicit.has(last) &&
                last.items.length < 28 &&
                !last.items.some((i) => i.item === order.item)
            ) {
                last.items.push(order);
            } else {
                steps.push({
                    action,
                    items: action === 'visit-bank' ? [] : [order],
                    ...(partner ? { partner, bankTransfer: true } : {}),
                });
            }
        }
        switch (a.kind) {
            case 'Custom': {
                const step = { ...a.step };
                // Old supervisors must reject these requests, never silently drop
                // a collection's direction or a protected stock threshold.
                if (step.transfer) step.action = 'transfer';
                if (step.items) step.items = step.items.map(({ item, quantity, noted }) => ({ item, quantity, noted }));
                explicit.add(step);
                steps.push(step);
                break;
            }
            case 'Transfer':
                for (const i of a.to) add('trade', a.n, names[i]);
                break;
            case 'Visit bank':
                add('visit-bank');
                break;
            case 'Equip':
                if (a.source === 'bank') add('withdraw');
                add('equip');
                break;
            case 'Deposit':
                if (a.source === 'gear') add('unequip');
                add('deposit');
                break;
            case 'Withdraw':
            case 'Eat':
            case 'Drop':
            case 'Unequip':
                add(a.kind.toLowerCase());
                break;
            default:
                throw Error('Unknown item action.');
        }
    }
    return Array.from(orders, ([bot, steps]) => {
        if (!fitsCommandLimit(steps, maxSteps)) {
            throw Error(bot + ' exceeds the command limit. Split the tray into smaller batches.');
        }
        return { bot, payload: steps.length === 1 ? steps[0] : { action: 'sequence', steps } };
    });
}


// The immediate action is deliberately one reviewed collection.
// Never interrupt other commands that happen to be staged in the tray.
export function immediateCollectionOrder(orders) {
    if (orders.length !== 1) return null;
    const { bot, payload } = orders[0];
    const steps = payload.action === 'sequence' ? payload.steps : [payload];
    if (!steps.length || !steps.every(step => step.action === 'transfer' && !step.queueAtBank && !step.manualRecipient &&
        step.transfer?.source === 'bank' && step.transfer.destination === 'here' && step.transfer.reserve != null) ||
        new Set(steps.map(step => step.partner.toLowerCase())).size !== steps.length) return null;
    return { bot, payload: { action: 'collect-now', steps } };
}
