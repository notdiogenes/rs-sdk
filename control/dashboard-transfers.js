const modes = ['Direct trade', 'Distribute', 'Collect', 'Restock'];
const limit = 2147483646;
const amount = (value, min = 0) => Number.isSafeInteger(value) && value >= min && value <= limit;
const qty = (f, k, source = 'bank') => f[source][k] || 0;

export function transferDraft(fleet, bot, item) {
    const managed = fleet.map((_, i) => i).filter((i) => fleet[i].managed);
    const owner = managed.includes(bot) ? bot : managed[0];
    const partner = managed.find((i) => i !== owner);
    const key = item ?? fleet[owner]?.bankOrder[0] ?? fleet.find((f) => f.bankOrder.length)?.bankOrder[0];
    return {
        mode: 0,
        owner,
        partner,
        key,
        source: 'bank',
        destination: 'bank',
        cart: [],
        search: '',
        selected: [],
        split: false,
        amount: 1,
        reserve: key === 995 ? 20000 : 1,
        target: 10,
        goals: {},
    };
}

// Use the same quantities for comparison rows and submitted orders.
export function allocations(d, fleet) {
    const share = d.split ? Math.floor(d.amount / Math.max(1, d.selected.length)) : d.amount;
    return fleet.flatMap((f, i) => {
        if (i === d.owner || !f.managed) return [];
        const selected = d.selected.includes(i);
        const stock = qty(f, d.key);
        const target = d.goals[i] ?? d.target;
        const n = d.mode === 1 ? share : d.mode === 2 ? Math.max(0, stock - d.reserve) : Math.max(0, target - stock);
        return [{ i, selected, stock, target, n: selected && f.known ? n : 0 }];
    });
}

// Plan a bounded sequence. One queue owner reserves all partners, even when
// the owner receives items. The runtime checks each rule at the bank again.
export function transferSteps(d, fleet, stack, used, maxSteps) {
    const primary = fleet[d.owner];
    if (!primary?.managed) throw Error('Choose a managed account.');
    const steps = [];
    function handoff(i, orders, transfer) {
        const partner = fleet[i];
        if (d.delivery && partner?.manual) {
            if (i === d.owner || orders.some(([k,n]) => !amount(n, 1) || n > qty(primary, k, d.source)))
                throw Error('Check the supplier and available quantities.');
            steps.push({action:'trade', partner:partner.name, manualRecipient:true,
                items:orders.map(([k, quantity]) => ({item:String(k), quantity, noted:false}))});
            return;
        }
        if (d.chooseRecipient) throw Error('Choose a recipient.');
        if (!partner?.managed || i === d.owner) throw Error('Choose a different managed bot.');
        const [from, to] = transfer.reserve != null ? [partner, primary] : [primary, partner];
        const { source, destination } = transfer;
        for (const f of [from, to]) {
            if (!f.live) throw Error(f.name + ' needs a live backpack reading.');
            if (!f.known && (f === from ? source : destination) === 'bank')
                throw Error('Visit the bank with ' + f.name + ' first.');
        }
        let step, sendFree, receiveFree;
        const next = () => {
            if (steps.length >= Math.max(1, maxSteps || 0))
                throw Error('Too many handoffs for one queue. Reduce the quantity or select fewer bots.');
            step = { action: 'trade', partner: partner.name, transfer, items: [] };
            steps.push(step);
            sendFree = source === 'bank' ? 28 - used(from) : 28;
            receiveFree = 28 - used(to);
        };
        for (const [k, n] of orders) {
            if (!amount(n, 1)) throw Error('Enter positive whole quantities within the game limit.');
            if (n > qty(from, k, source))
                throw Error(
                    from.name + ' has only ' + qty(from, k, source).toLocaleString() + ' available for item ' + k + '.',
                );
            let remaining = n;
            while (remaining) {
                if (!step || step.items.length === 28) next();
                const sendsSlot = source === 'bank' && !(stack(k) && qty(from, k, 'pack'));
                const takesSlot = !(stack(k) && qty(to, k, 'pack'));
                let space = Math.min(sendsSlot ? sendFree : limit, takesSlot ? receiveFree : limit);
                if (!space) {
                    if (!step.items.length || destination !== 'bank')
                        throw Error(
                            'Free backpack space on ' + (sendsSlot && !sendFree ? from.name : to.name) + ' first.',
                        );
                    step = null;
                    continue;
                }
                const quantity = stack(k) ? remaining : Math.min(space, remaining);
                const slots = stack(k) ? 1 : quantity;
                if (sendsSlot) sendFree -= slots;
                if (takesSlot) receiveFree -= slots;
                step.items.push({ item: String(k), quantity, noted: false });
                remaining -= quantity;
            }
        }
    }
    if (!d.mode) {
        if (!d.cart.length) throw Error('Select items to add to the offer.');
        handoff(d.partner, d.cart, { source: d.source, destination: d.delivery ? 'here' : d.destination });
    } else {
        if (d.key == null) throw Error('Choose a banked item.');
        if (!d.selected.length) throw Error(d.mode === 2 ? 'Select workers.' : 'Select recipients.');
        if (
            (d.mode === 1 && !amount(d.amount, 1)) ||
            (d.mode === 2 && !amount(d.reserve)) ||
            (d.mode === 3 && !amount(d.target))
        )
            throw Error('Enter a whole number within the game limit.');
        let total = 0;
        for (const { i, selected, target, n } of allocations(d, fleet)) {
            if (!selected) continue;
            if (!fleet[i].known) throw Error('Visit the bank with ' + fleet[i].name + ' first.');
            if (d.mode === 3 && !amount(target)) throw Error('Check the target for ' + fleet[i].name + '.');
            if (!n) continue;
            total += n;
            handoff(i, [[d.key, n]], {
                source: 'bank',
                destination: 'bank',
                ...(d.mode === 2 && { reserve: d.reserve }),
                ...(d.mode === 3 && { target }),
            });
        }
        if (d.mode !== 2 && total > qty(primary, d.key))
            throw Error(
                'Short by ' + (total - qty(primary, d.key)).toLocaleString() + ' in ' + primary.name + '’s bank.',
            );
        if (!steps.length)
            throw Error(
                [
                    '',
                    'Allow at least one per recipient.',
                    'No selected worker is above reserve.',
                    'All selected targets are met.',
                ][d.mode],
            );
    }
    return steps;
}

export function transferView(
    d,
    fleet,
    { B, I, select, img, N, esc, fmt, short, used, stamp, baseId, issue, count, staged, dirty = () => false, drafts = {}, persisted, selectedCount },
) {
    const btn = (a, ...args) => B('tx:' + a, ...args);
    const field = (key, value, label, min = 0) =>
        '<input type="number" id="tx-' +
        key +
        '" min="' +
        min +
        '" step="1" max="' +
        limit +
        '" value="' +
        (Number.isNaN(value) ? '' : value) +
        '" aria-label="' +
        label +
        '">';
    const owners = fleet.flatMap((f, i) => (f.managed ? [[i, f.name]] : []));
    const account = (key, label, except) => {
        const f = fleet[d[key]];
        return (
            '<div class="stack gap"><small>' +
            label +
            '</small>' +
            select(
                'tx-' + key,
                [...(key === 'partner' && d.chooseRecipient ? [[-1, 'Choose recipient…']] : []),
                    ...owners.filter(([i]) => i !== except || (key === 'owner' && d.chooseRecipient)),
                    ...(key === 'partner' && d.delivery ? fleet.flatMap((r, i) => r.manual ? [[i, r.name + ' · manual']] : []) : [])],
                key === 'partner' && d.chooseRecipient ? -1 : d[key],
                label,
            ) +
            '<small>' +
            (key === 'partner' && d.chooseRecipient ? 'Select a destination' : (f.live ? (28 - used(f)) : '—') +
            ' free slots · ' +
            (f.known ? 'Bank ' + stamp(f) : 'Bank unknown')) +
            '</small></div>'
        );
    };
    const panel = (title, body, cl = '') =>
        '<section class="panel ' +
        cl +
        '"><div class="head spread"><h2>' +
        title +
        '</h2></div><div class="pad stack">' +
        body +
        '</div></section>';
    const side = (key) =>
        '<div class="tx-choice">' +
        [
            ['bank', 'Bank'],
            ['pack', 'Backpack'],
        ]
            .map(([s, t]) =>
                btn(key + ':' + s, t, d[key] === s ? 'soft' : 'plain', false, 'aria-pressed="' + (d[key] === s) + '"'),
            )
            .join('') +
        '</div>';
    const from = fleet[d.owner],
        to = fleet[d.partner];
    const rows = allocations(d, fleet),
        total = rows.reduce((s, r) => s + r.n, 0);
    const bank = qty(from, d.key);
    const flags = (i, selected) =>
        '<input type="checkbox" data-worker="' +
        i +
        '" aria-label="Include ' +
        esc(fleet[i].name) +
        '" ' +
        (selected ? 'checked' : '') +
        '>';
    const group =
        '<div class="spread wrap"><h2>' +
        (d.mode === 2 ? 'Workers' : 'Recipients') +
        ' · ' +
        d.selected.length +
        '</h2><div class="flex gap">' +
        btn('use', 'Use selection (' + (selectedCount || 0) + ')', 'tiny', !selectedCount) +
        btn('all', 'Select all', 'tiny') +
        btn('none', 'Clear', 'tiny') +
        '</div></div>';
    const options = [...new Set(fleet.flatMap((f) => f.bankOrder))].sort((a, b) => N(a).localeCompare(N(b)));
    if (d.key != null && !options.includes(d.key)) options.unshift(d.key);
    const item =
        '<div class="flex">' +
        (d.key != null ? img(d.key, 36) : '') +
        '<label class="grow"><small>Item</small>' +
        select(
            'tx-key',
            options.map((k) => [k, N(k) + ' · ' + k]),
            d.key,
            'Bank item',
        ) +
        '</label></div>';
    function direct() {
        const keys = Object.keys(from[d.source])
            .map(Number)
            .filter(
                (k) =>
                    qty(from, k, d.source) > 0 &&
                    (N(k).toLowerCase().includes(d.search.toLowerCase()) || String(k) === d.search),
            );
        const grid = keys
            .map((k) => {
                const n = qty(from, k, d.source),
                    label = N(k) + ' · ' + fmt(n);
                return btn(
                    'pick:' + k,
                    img(k) + '<span>' + short(n) + '</span>',
                    'tx-cell' + (d.cart.some(([id]) => id === k) ? ' chosen' : ''),
                    false,
                    'draggable="true" aria-label="' + label + '" title="' + label + '"',
                );
            })
            .join('');
        const offer = d.cart
            .map(([k, n]) => {
                const have = qty(from, k, d.source);
                return (
                    '<div class="line stack gap"><div class="flex">' +
                    img(k) +
                    '<div class="grow"><b>' +
                    N(k) +
                    '</b><small>' +
                    fmt(have) +
                    ' available</small></div>' +
                    btn('remove:' + k, '×', 'plain', false, 'aria-label="Remove ' + N(k) + '"') +
                    '</div><div class="flex">' +
                    btn('amount:' + k + ':' + (n - 1), '−', '', !(n > 1)) +
                    field('qty-' + k, n, 'Quantity of ' + N(k), 1) +
                    btn('amount:' + k + ':' + (n + 1), '+', '', !(n < have)) +
                    '</div>' +
                    '<div class="tx-choice">' +
                    [
                        [1, '1'],
                        [10, '10'],
                        [50, '50'],
                        [Math.floor(have / 2), 'Half'],
                        [have, 'All'],
                    ]
                        .map(([v, l]) => btn('amount:' + k + ':' + v, l, 'tiny', !v || v > have))
                        .join('') +
                    '</div><small>Left with sender · ' +
                    fmt(have - (n || 0)) +
                    '</small></div>'
                );
            })
            .join('');
        if (!d.delivery) {
            // Several offered stacks can resolve to one bank item (notes and originals).
            const totals = new Map();
            for (const [k, n] of d.cart) {
                const id = d.destination === 'bank' ? baseId[k] ?? k : k;
                totals.set(id, (totals.get(id) || 0) + (n || 0));
            }
            const compare = [...totals];
            if (!compare.length && keys.length) compare.push([keys.includes(d.key) ? d.key : keys[0], 0]);
            const recipients = owners.filter(([i]) => i !== d.owner).map(([i, name]) => {
                const f = fleet[i], active = !d.chooseRecipient && i === d.partner;
                const known = d.destination === 'bank' ? f.known : f.live;
                const lines = compare.map(([k, n]) => {
                    const current = qty(f,k,d.destination);
                    return '<span class="tx-values">' +
                        (compare.length > 1 ? '<span class="tx-kind">' + img(k,20) + N(k) + '</span>' : '') +
                        '<span>' + (known ? fmt(current) : '—') + '</span><b class="green">' +
                        (active && n ? '+' + fmt(n) : '—') + '</b><b>' +
                        (known ? fmt(current + (active ? n : 0)) : '—') + '</b></span>';
                }).join('');
                return '<label class="tx-line tx-recipient ' + (active ? 'tx-on' : '') +
                    '"><span class="flex gap"><input type="radio" name="tx-to" data-recipient="' + i +
                    '" aria-label="Send to ' + esc(name) + '" ' + (active ? 'checked' : '') +
                    '><span>' + esc(name) + '</span></span><span class="tx-balances">' + lines + '</span></label>';
            }).join('');
            const source = account('owner', 'Send from', d.partner) + side('source') +
                '<input type="search" placeholder="Find an item or ID" aria-label="Search sender" id="tx-search" value="' +
                esc(d.search) + '"><div id="tx-grid">' + (grid || '<small>No matching items</small>') +
                '</div><small>Click or drag stacks to add them to the offer.</small>';
            const target = d.destination === 'bank' ? 'Banked' : 'Carried';
            return '<div class="tx-direct tx-matrix"><div class="stack">' +
                panel('Send items',source) +
                panel('Offer · ' + d.cart.length, (offer || '<small>Choose a stack to set its quantity.</small>') +
                    (d.chooseRecipient ? '' : btn('swap', I('swap') + ' Swap bots', 'tiny')), 'tx-offer') +
                '</div><section class="panel tx-workers"><div class="pad stack">' +
                '<div class="spread wrap"><h2>Recipients · ' + (d.chooseRecipient ? 0 : 1) + '</h2>' +
                btn('unselect','Clear','tiny',d.chooseRecipient) + '</div>' +
                '<div class="spread wrap"><span>' + (compare.length === 1 ? img(compare[0][0],24) + ' ' + N(compare[0][0]) : 'Destination') +
                '</span>' + side('destination') + '</div></div>' +
                '<div class="tx-line muted"><span>Account</span><span>' + target + '</span><span>Receive</span><span>After</span></div>' +
                recipients + '<div class="foot"><small>' + (d.chooseRecipient ? 'Choose one recipient.' :
                    esc(to.name) + ' · ' + (to.live ? (28 - used(to)) + ' free slots' : 'Backpack unknown') +
                    ' · ' + (to.known ? stamp(to) : 'Bank unknown')) + ' ' +
                    (d.destination === 'bank' ? 'Deposit each delivery after trading.' : 'Keep the delivery in the backpack.') +
                    '</small></div></section></div>';
        }
        const changes = d.cart
            .map(([k, n]) => {
                const dest = d.destination === 'bank' ? (baseId[k] ?? k) : k;
                const before = qty(to, dest, d.destination);
                return (
                    '<div class="row">' +
                    img(k, 24) +
                    '<span class="grow">' +
                    N(k) +
                    '</span>' +
                    fmt(before) +
                    ' → <b class="green">' +
                    fmt(before + (n || 0)) +
                    '</b></div>'
                );
            })
            .join('');
        return (
            '<div class="tx-direct">' +
            panel(
                'From',
                account('owner', 'Sender', d.partner) +
                    side('source') +
                    '<input type="search" placeholder="Find an item or ID" aria-label="Search sender" id="tx-search" value="' +
                    esc(d.search) +
                    '"><div id="tx-grid">' +
                    (grid || '<small>No matching items</small>') +
                    '</div><small>Click or drag a stack into the offer.</small>',
            ) +
            panel(
                'Offer · ' + d.cart.length,
                offer || '<p>Choose a stack from ' + esc(from.name) + '.</p>',
                'tx-offer',
            ) +
            panel(
                'To',
                account('partner', 'Recipient', d.owner) +
                    '<strong>Backpack · stay here</strong>' +
                    '<div><small>Recipient balance</small>' +
                    (d.chooseRecipient || to.manual ? '—' : changes) +
                    '</div><p class="muted">' +
                    (to.manual ? 'Accept manually. The supplier uses carried items first, then the bank.' :
                        'Only the supplier travels. If the recipient moves or lacks space, the handoff stops.') +
                    '</p>',
            ) +
            '</div>'
        );
    }

    function groupView() {
        const collect = d.mode === 2,
            restock = d.mode === 3;
        const balance =
            '<div class="spread"><small>' +
            (collect ? 'After collection' : 'After delivery') +
            '</small><b class="gold">' +
            (from.known ? fmt(bank) + ' → ' + fmt(bank + (collect ? total : -total)) : 'Unknown') +
            '</b></div>';
        const settings = account('owner', collect ? 'Collector' : 'Supply from') + item + balance;
        const members = rows
            .map(({ i, stock, target, n, selected }) => {
                const f = fleet[i],
                    current = f.known ? fmt(stock) : 'Unknown';
                const who =
                    '<label class="flex gap">' + flags(i, selected) + '<span>' + esc(f.name) + '</span></label>';
                const goal = restock ? field('goal-' + i, target, 'Target for ' + esc(f.name)) : '';
                return (
                    '<div class="tx-line ' + (restock ? 'tx-target ' : '') +
                    (selected ? 'tx-on' : '') +
                    '">' +
                    who +
                    '<span>' +
                    current +
                    '</span>' + goal + '<b class="green">' +
                    (n ? (collect ? '−' : '+') + fmt(n) : '—') +
                    '</b><b>' +
                    (f.known ? fmt(stock + (collect ? -n : n)) : '—') +
                    '</b></div>'
                );
            })
            .join('');
        const list =
            '<div class="panel tx-workers"><div class="pad">' +
            group +
            '</div><div class="tx-line muted ' + (restock ? 'tx-target' : '') +
            '"><span>Account</span><span>Banked</span>' + (restock ? '<span>Target</span>' : '') + '<span>' +
            (collect ? 'Send' : 'Receive') +
            '</span><span>' +
            'After' +
            '</span></div>' +
            members +
            '</div>';
        if (restock) return '<div class="tx-dist">' +
            panel('Top up to a target', settings + '<label>Default target' +
                field('target', d.target, 'Default target') + '</label>' +
                btn('apply', 'Set all', 'tiny') + '<small>Override a target in any row. Only the shortfall is sent.</small>') +
            list + '</div>';
        if (collect) {
            const paths = rows
                .map(
                    ({ n }, i) =>
                        '<path d="M0 ' +
                        (i + 0.5) +
                        ' C55 ' +
                        (i + 0.5) +
                        ' 45 ' +
                        rows.length / 2 +
                        ' 100 ' +
                        rows.length / 2 +
                        '" fill="none" stroke="' +
                        (n ? '#edc485' : '#35403f') +
                        '" stroke-width="' +
                        (n ? 2 + 4 * Math.sqrt(n / total) : 1) +
                        '" vector-effect="non-scaling-stroke"/>',
                )
                .join('');
            return (
                '<div class="tx-collect">' +
                panel('Collect into one bank', settings + '<label>Keep on each worker' +
                    field('reserve', d.reserve, 'Keep on each worker') +
                    '</label><small>Only the excess moves. Each reserve is checked at withdrawal.</small><h2 class="gold">Incoming · ' +
                    fmt(total) + '</h2>', 'tx-hub') +
                '<div class="tx-flow"><svg viewBox="0 0 100 ' +
                rows.length +
                '" preserveAspectRatio="none" aria-hidden="true">' +
                paths +
                '</svg></div>' +
                list +
                '</div>'
            );
        }
        return (
            '<div class="tx-dist">' +
            panel(
                'Distribute',
                settings +
                    '<div class="tx-choice">' +
                    btn('each', 'Send each', !d.split ? 'soft' : 'plain') +
                    btn('split', 'Split total', d.split ? 'soft' : 'plain') +
                    '</div><label>' +
                    (d.split ? 'Total to split' : 'Per recipient') +
                    field('amount', d.amount, 'Distribution quantity', 1) +
                    '</label><small>' +
                    (d.split
                        ? fmt((d.amount || 0) - total) + ' left with the sender.'
                        : 'Each selected bot gets the same quantity.') +
                    '</small>',
            ) +
            list +
            '</div>'
        );
    }
    return (
        '<div class="tx stack"><div class="heading spread wrap"><h1>Transfers</h1>' +
        (dirty(d) ? '<small class="gold">' + (persisted ? '✓ Draft saved on this device' : 'Draft kept for this session') +
            '</small>' + btn('discard','Discard draft','tiny') : '') +
        '<div class="flex gap">' + B('page:stock', I('inventory') + ' Check fleet stock', 'tiny') +
        (d.delivery ? '' : btn('advanced', 'Advanced trade', 'tiny')) + '</div>' +
        '</div><div class="tabs">' +
        modes
            .map((label, i) =>
                btn(
                    'mode:' + i,
                    I(['swap', 'users', 'bank', 'grid'][i]) + label + (dirty(drafts[i]) ? ' •' : ''),
                    !d.delivery && i === d.mode ? 'active' : '',
                    false,
                    'aria-pressed="' + (!d.delivery && i === d.mode) + '"',
                ),
            )
            .join('') +
        btn('delivery', 'Deliver to' + (Object.values(drafts).some(row => row.delivery && dirty(row)) ? ' •' : ''), d.delivery ? 'active' : '', false, 'aria-pressed="' + !!d.delivery + '"') +
        '</div>' +
        (d.delivery ? '<h2>Deliver to ' + esc(to.name) + ' · ' + esc(to.location || 'Current location') + '</h2>' : '') +
        (d.mode ? groupView() : direct()) +
        '<div class="tray"><div class="traybody flex"><div class="grow"><b role="status" class="' +
        (issue ? 'warn' : 'gold') +
        '">' +
        (issue ||
            (d.mode ? fmt(total) + ' × ' + N(d.key) : d.cart.map(([k,n]) => fmt(n) + ' × ' + N(k)).join(', ') +
                ' · ' + esc(from.name) + ' → ' + esc(to.name)) +
                ' · ' +
                count +
                ' handoff' +
                (count === 1 ? '' : 's')) +
        '</b><small>Bank balances are snapshots. Review includes all staged actions.</small></div>' +
        (staged ? B('review', 'Tray (' + staged + ')', issue ? 'main' : 'soft') : B('add', '+ Action', 'soft')) +
        (!issue || !staged
            ? btn(
                  'review',
                  'Review ' + (d.delivery ? 'delivery' : ['trade', 'distribution', 'collection', 'restock'][d.mode]) + ' →',
                  'main',
                  !!issue,
              )
            : '') +
        '</div></div></div>'
    );
}
