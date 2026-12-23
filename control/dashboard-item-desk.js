import { getItemSheet } from './dashboard-roster-art';
import { itemArt } from './dashboard-item-art';
import { groupParticipants, transferDraft, transferSteps, transferView } from './dashboard-transfers';
import { immediateCollectionOrder, itemOrders } from './dashboard-item-orders';
import { fleetActionIcon } from './dashboard-fleet-icons';
import { itemStyle } from './dashboard-item-style';
import { equipmentDisplaySlots } from './dashboard-roster-panes';

const slots = {
    hat: 'Head',
    back: 'Cape',
    front: 'Neck',
    righthand: 'Weapon',
    torso: 'Body',
    lefthand: 'Shield',
    legs: 'Legs',
    hands: 'Hands',
    feet: 'Feet',
    ring: 'Ring',
    quiver: 'Ammo',
};
const slotNumbers = {
    0: 'Head',
    1: 'Cape',
    2: 'Neck',
    3: 'Weapon',
    4: 'Body',
    5: 'Shield',
    7: 'Legs',
    9: 'Hands',
    10: 'Feet',
    12: 'Ring',
    13: 'Ammo',
};
const presets = [
    { name: 'Coal Trucks', gear: { Weapon: 1275, Feet: 1061 }, pack: { 385: 4 } },
    { name: 'Fishing Guild', gear: {}, pack: { 311: 1, 385: 2 } },
    { name: 'Cannonballs', gear: {}, pack: { 2347: 1, 2353: 12 } },
];

function category(name, slot) {
    if (slot) return 'Equipment';
    if (/rune$|essence$/i.test(name)) return 'Runes';
    if (/bar$|ore$|logs$|coal|flax|hide$|wool|leather|bow string/i.test(name)) return 'Materials';
    if (/hammer|chisel|tinderbox|harpoon|net$|pot$|rod$|spade|needle/i.test(name)) return 'Tools';
    return 'Supplies';
}

function readList(key) {
    try {
        let rows = JSON.parse(localStorage.getItem('fleet-items:' + key));
        return Array.isArray(rows) ? rows : [];
    } catch {
        return [];
    }
}

export function createItemDesk({ host, roster, request, readings, submit, accept, busy, compose, inspect, label: describeStep, activity, timeline, countChanged, readingsChanged=()=>{}, selection = () => [], draftCount = () => {}, navigate }) {
    const root = host.firstElementChild.attachShadow({ mode: 'open' });
    root.innerHTML =
        '<style>' +
        itemStyle +
        '</style><div id="app"></div><section id="modal" hidden aria-labelledby="item-question"></section><div id="toast" class="toast" role="status"></div>';
    const $ = (s) => root.querySelector(s),
        app = $('#app'),
        modal = $('#modal');
    let focusedView, batchContext, origin;
    Object.defineProperty(modal,'open',{get:()=>!modal.hidden});
    modal.showModal=()=>{
        modal.hidden=false;
        app.hidden=true;
        host.classList.add('item-review');
        modal.querySelector('button')?.focus({preventScroll:true});
    };
    modal.close=()=>{
        if(modal.hidden)return;
        modal.hidden=true;
        host.classList.remove('item-review');
        app.hidden=false;
    };
    function closeReview(){
        modal.close();
        const wasReview=standalone;standalone=undefined;
        if(focusedView==='banking'&&wasReview&&batchContext)return bankSelection(batchContext);
        if(['action','tray','banking'].includes(focusedView))host.close();
        else {host.setAttribute('aria-label',app.querySelector('.brand')?.textContent||'Fleet Desk');app.querySelector('button')?.focus({preventScroll:true});}
    }
    let items = {},
        ids = [],
        names = [],
        accounts = [],
        fleet = [],
        q = [],
        history = [],
        stars = readList('stars').filter(Number.isSafeInteger),
        list = false,
        sort = 'Slot order',
        layouts = [...presets, ...readList('layouts').filter((l) => l?.name && l.gear && l.pack)];
    let bot, page, tab, src, id, qty, term, cat, marks, part, stockText, timer, edit;
    let version = 0,
        sending = false,
        caps = {},
        stacks = new Set(),
        baseId = {},
        twoHanded = new Set(),
        lastRead;
    const place = (k) => items[k]?.slot,
        stack = (k) => stacks.has(+k),
        N = (k) => esc(items[k]?.name || 'Item ' + k);
    const used = (f) => sum(Object.entries(f.pack).map(([k, v]) => (v ? (stack(k) ? 1 : v) : 0)));
    const amt = (f, k, s) => (s === 'gear' ? +(f.gear[place(k)] === k) * (f.worn[k] || 1) : f[s][k] || 0);
    const canWear = (k) => !!place(k);
    const groups = ['Equipment', 'Runes', 'Materials', 'Tools', 'Supplies'];
    function persist(key, data) {
        try {
            localStorage.setItem('fleet-items:' + key, JSON.stringify(data));
        } catch {
            notify('Browser storage unavailable. Changes last for this session.');
        }
    }
    let sheet, loadingArt;
    const artTargets = new Set();
    const blank = new Set(itemArt.blank);
    function img(k, w = 32) {
        return (
            '<span role="img" class="item-art" aria-label="' + N(k) + '" title="' + N(k) +
            '" style="width:' + w + 'px;height:' + w + 'px" data-art="' + Number(k) + '">' + I('bag', Math.min(w, 24)) + '</span>'
        );
    }
    // Paint in place so the asynchronous decode never resets focus, scroll, or a pending edit.
    function paintArt(container) {
        if (!sheet && loadingArt) return;
        for (const tile of container.querySelectorAll('[data-art]')) {
            const id = Number(tile.dataset.art);
            if (!Number.isSafeInteger(id) || id < 0 || blank.has(id)) continue;
            if (sheet && id < itemArt.count) {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 32;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(sheet, (id % itemArt.columns) * 32, Math.floor(id / itemArt.columns) * 32, 32, 32, 0, 0, 32, 32);
                    tile.replaceChildren(canvas);
                    continue;
                }
            }
            // Keep the individual sprite service for new items and unavailable sheets.
            const image = new Image();
            image.alt = '';
            image.loading = 'lazy';
            image.onerror = () => image.remove();
            image.onload = () => image.previousElementSibling?.remove();
            image.src = 'https://rs-sdk.maxbittker.com/sprite/item/' + id + (id === 995 ? '-10000' : '') + '.png';
            tile.append(image);
        }
    }
    async function loadArt() {
        if (sheet || loadingArt) return;
        loadingArt = true;
        try {
            sheet = await getItemSheet();
        } catch {
            // Retry the sheet when the workspace opens again.
        } finally {
            loadingArt = false;
            paintArt(root);
            for (const target of artTargets) if (target.isConnected) paintArt(target);
            artTargets.clear();
        }
    }
    function paintItems(target) {
        if (sheet) return paintArt(target);
        artTargets.add(target);
        void loadArt();
    }
    function snapshot(row, pack, worn, bank, previous) {
        let f = {
            ...row,
            pack: {},
            bank: {},
            gear: {},
            worn: {},
            slots: [],
            entries: [],
            controls: pack?.controls === true,
            capturedAt: pack?.capturedAt,
            availability: pack?.availability,
            edible: [],
            droppable: [],
            bankOrder: [],
            changed: [],
            live: pack?.availability === 'live',
            equipped: worn?.availability === 'live',
            known: Array.isArray(bank?.items),
            observed: bank?.at,
        };
        for (const [source, entries] of [
            ['pack', f.live ? pack.items : []],
            ['gear', f.equipped ? worn.items : []],
            ['bank', bank?.items || []],
        ]) {
            for (const item of entries.slice().sort((a, b) => a.slot - b.slot)) {
                const { id: k, count, name, slot: s } = item;
                if (!Number.isSafeInteger(k) || k < 0 || !Number.isSafeInteger(count) || count < 1) continue;
                const slot =
                    source === 'gear' ? slotNumbers[s] || 'Slot ' + s : items[k]?.slot || slots[caps.catalog?.worn?.[k]];
                items[k] = { name, slot, cat: category(name, slot) };
                if (source === 'gear') {
                    f.gear[slot] = k;
                    f.worn[k] = count;
                    continue;
                }
                if (source === 'pack') {
                    f.slots[s] = k;
                    f.entries[s] = item;
                    if (count > 1) stacks.add(k);
                    if (item.canEat) f.edible.push(k);
                    if (item.canDrop) f.droppable.push(k);
                } else if (!f.bank[k]) f.bankOrder.push(k);
                f[source][k] = (f[source][k] || 0) + count;
            }
        }
        if (f.known && previous?.known) f.changed = f.bankOrder.filter((k) => f.bank[k] !== previous.bank[k]);
        return f;
    }
    async function load(name, view = 'pack', refresh = false, context = {}) {
        if (sending) return;
        if(!refresh){
            modal.close();
            standalone=undefined;
            focusedView=view;
            const active=document.activeElement?.shadowRoot?.activeElement;
            if(active?.dataset.act)origin={root:active.getRootNode(),act:active.dataset.act};
        }
        const v = ++version;
        const next = roster();
        if (!next.length) return;
        const targets = [name, context.sender, ...(context.selection || [])].filter(n => n != null);
        if (targets.some(n => !next.some(row => row.name === n))) {
            if (!host.open) host.showModal();
            app.hidden = false;
            app.innerHTML = '<header>Account unavailable. Choose the accounts again. ' + B('exit','Close') + '</header>';
            return;
        }
        if (!refresh) {
            // Keep tray account indices stable across dashboard reordering.
            let order = names;
            if (!names.length) {
                try {
                    const previous = readWorkspace()?.roster;
                    if (Array.isArray(previous)) order = previous;
                } catch {}
            }
            next.sort((a,b) => order.indexOf(a.name) - order.indexOf(b.name));
            if (names.join('|') !== next.map((r) => r.name).join('|')) {
                restoreDrafts(next.map(r => r.name));
                q = [];
                history = [];
                fleet = [];
                items = {};
            }
            accounts = next;
            names = next.map((r) => r.name);
        }
        void loadArt();
        if (!refresh) {host.classList.remove('bank-overlay');host.classList.toggle('item-compact',['action','banking','tray'].includes(view));}
        if (!host.open) host.showModal();
        const force = refresh || ['action','banking'].includes(view);
        const cached = !force && readings?.peekItems(names);
        if (!refresh && !cached) app.innerHTML = '<header>Loading items… ' + B('exit', 'Close') + '</header>';
        else if (refresh) notify('Refreshing fleet…');
        let result;
        try {
            if(force&&view==='action'&&readings.peekItems(names)){
                await readings.readItems([name],true);
                result=readings.peekItems(names)||await readings.readItems(names);
            }else result = cached || await readings.readItems(names,force);
            readingsChanged();
        } catch {
            readingsChanged();
            if (v !== version || !host.open) return;
            if (refresh) notify('Refresh unavailable. Showing last reading.');
            else app.innerHTML = '<header>Items unavailable. ' + B('exit','Close') + '</header>';
            return;
        }
        const {metadata,rows,at} = result;
        if (v !== version || !host.open || sending || modal.open) return;
        caps = metadata;
        stacks = new Set(caps.catalog?.stackable || []);
        twoHanded = new Set(caps.catalog?.twoHanded || []);
        for (const note of Object.values(caps.catalog?.notes || {})) stacks.add(note);
        baseId = Object.fromEntries(Object.entries(caps.catalog?.notes || {}).map(([base, note]) => [note, +base]));
        fleet = rows.map(([p, w, b], i) => snapshot(accounts[i], p, w, b?.bank, fleet[i]));
        ids = Object.keys(items)
            .map(Number)
            .sort((a, b) => N(a).localeCompare(N(b)));
        lastRead = at ? new Date(at).toLocaleTimeString() : 'Unavailable';
        if (!refresh) {
            multi = false;
            switchBot(Math.max(0, names.indexOf(name)));
            if (view === 'gear') {
                tab = 'gear';
                src = 'gear';
                id = Object.values(fleet[bot].gear)[0] ?? null;
            }
            if (view === 'bank') {
                part = 'bank';
                src = 'bank';
                id = fleet[bot].bankOrder[0] ?? null;
            }
            if (context.focusItem != null) {
                const key = context.focusItem;
                bagTerm = term = '';
                const sameSlot = src !== 'pack' || fleet[bot].slots[context.slot] === key;
                id = sameSlot && amt(fleet[bot], key, src) ? key : null;
                if (src === 'pack' && id != null) selectedSlot = context.slot;
            }
            comparing = view === 'stock' ? context.selection : undefined;
            if (view === 'stock') {
                openStock();
                if (context.item != null) { stockText = ''; chooseStock(context.item); }
            }
            if (view === 'trade') openTransfers(context.fromCard ? {...context,owner:bot,mode:context.mode??0} :
                context.sender ? {...context, owner:names.indexOf(context.sender)} : context);
            if (view === 'collect') openTransfers({...context,owner:bot,mode:2,fromCard:true});
            if (view === 'deliver') openTransfers({delivery:bot});
        } else {
            if (page === 'items' && !amt(fleet[bot], id, src)) id = null;
            if (page === 'stock' && !fleet.some((f) => f.bank[id] || f.pack[id] || f.worn[id])) ensureStock();
            notify('Snapshots refreshed');
        }
        app.hidden = modal.open;
        if(view==='action'&&!refresh){
            render();
            rosterAction(context);
        }else{
            render(refresh);
            if (!refresh) host.scrollTo(0, 0);
            if (view === 'tray') review();
            if (view === 'banking' && !refresh) bankSelection(context);
        }
        if (cached && !modal.open) {
            const opened = v;
            void readings.readItems(names).then(fresh => {
                if (opened !== version || !host.open || sending || modal.open || fresh.at === cached.at) return;
                readingsChanged();
                caps = fresh.metadata;
                fleet = fresh.rows.map(([p,w,b],i) => snapshot(accounts[i],p,w,b?.bank,fleet[i]));
                ids = Object.keys(items).map(Number).sort((a,b) => N(a).localeCompare(N(b)));
                lastRead = fresh.at ? new Date(fresh.at).toLocaleTimeString() : 'Unavailable';
                render(true);
            }).catch(() => {});
        }

        return true;
    }
    function openStock() {
        page = 'stock';
        stockText = workspaceState.stockText || '';
        id = workspaceState.stockId ?? ids.find((k) => fleet[bot].bank[k]) ?? ids[0];
        ensureStock();
    }
    function top() {
        const title=page==='stock'?'Supplies':page==='transfers'?(tx?.mode===2?'Collect':'Trade'):page==='log'?'Command receipts':focusedView==='tray'?'Command tray':'Item actions';
        if(!modal.open)host.setAttribute('aria-label',title);
        return '<header><div class="brand">'+esc(title)+'</div><div class="grow"></div><small class="wide">Read at '+lastRead+'</small>'+
            B('refresh', I('reset')+' Refresh','plain')+B('exit','Close')+'</header>';
    }
    function heading() {
        const f = fleet[bot];
        return (
            '<div class="spread heading wrap"><div class="flex wrap"><h1>' +
            names[bot] +
            '</h1><p>' +
            esc([f.job, f.status].filter(Boolean).join(' · ')) +
            '</p></div><div class="flex wrap">' +
            select(
                'bot',
                names.map((n, i) => [i, n]),
                bot,
                'Choose account',
                'mobile',
            ) +
            B('loadouts', I('equipment') + ' Loadouts') +
            (f.managed ? B('compose:trade', 'Trade') + (caps.canTravel ? B('compose:travel', 'Travel') : '') : '') +
            B('inspect-order:' + bot, 'Manage queue', 'soft', false, busy(names[bot]) ? '' : 'hidden') +
            '</div></div>'
        );
    }
    function rosterPanel() {
        return (
            '<aside class="panel rail"><div class="head spread"><h2>Fleet</h2><span class="green sm">' +
            fleet.filter((f) => f.live).length +
            ' live</span></div>' +
            fleet
                .map((f, i) =>
                    B(
                        'bot:' + i,
                        '<span class="skill">' +
                            I('inventory') +
                            '</span><span class="grow"><b>' +
                            f.name +
                            '</b><small>' +
                            esc(f.job || f.status) +
                            '</small></span><i title="' +
                            esc(f.status) +
                            '" class="dot ' +
                            (f.live ? '' : 'paused') +
                            '"></i>',
                        i === bot ? 'selected' : '',
                    ),
                )
                .join('') +
            '</aside>'
        );
    }
    const fmt = (n) => n.toLocaleString('en-US'),
        sum = (a) => a.reduce((n, v) => n + v, 0),
        esc = (s) =>
            String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;').replaceAll('>', '&gt;');
    const glyph = {
        search: '<circle cx="8" cy="8" r="5.7"/><path d="M12 12l5 5"/>',
        reset: '<path d="M3 4v5h5 M3 9a7 7 0 1 1 2 6"/>',
        grid: '<rect x="3" y="3" width="5" height="5"/><rect x="12" y="3" width="5" height="5"/><rect x="3" y="12" width="5" height="5"/><rect x="12" y="12" width="5" height="5"/>',
        list: '<path d="M3 5h14M3 10h14M3 15h14"/>',
        swap: '<path d="M3 6h14l-4-4M17 14H3l4 4"/>',
        star: '<path d="m10 2 2.5 5 5.5 1-4 4 .9 5.5-4.9-2.6-4.9 2.6L6 12 2 8l5.5-1Z"/>',
        bag: '<path d="M3 6h14v11H3ZM7 6V3h6v3M3 11h14"/>',
        users: '<circle cx="8" cy="6" r="3"/><path d="M2 17v-2a6 4 0 0 1 12 0v2M14 4a3 3 0 0 1 0 5m1 3q4 1 3 5"/>',
        book: '<path d="M2 4q4-2 8 0 4-2 8 0v13q-4-2-8 0-4-2-8 0zM10 4v13"/>',
    };
    const I = (k, w = 17) =>
        !glyph[k]
            ? fleetActionIcon(k)
            : '<svg aria-hidden="true" width="' +
              w +
              '" height="' +
              w +
              '" viewBox="0 0 ' +
              '20 20' +
              '" fill="none" stroke="' +
              'currentColor' +
              '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
              (glyph[k] || glyph.bag) +
              '</svg>';
    const B = (a, t, c = '', off = false, attr = '') =>
        '<button type="button" data-a="' +
        a +
        '" class="' +
        c +
        '" ' +
        (off ? 'disabled ' : '') +
        attr +
        '>' +
        t +
        '</button>';
    const select = (id, rows, val, label, cl = '') =>
        '<select class="' +
        cl +
        '" id="' +
        id +
        '" aria-label="' +
        label +
        '">' +
        rows
            .map(([v, l]) => '<option value="' + v + '" ' + (v == val ? 'selected' : '') + '>' + esc(l) + '</option>')
            .join('') +
        '</select>';
    const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 10000 ? Math.floor(n / 1000) + 'K' : fmt(n));
    let selectedSlot, bagTerm = '';
    function switchBot(i) {
        selectedSlot = undefined;
        bagTerm = workspaceState.bags[i] || '';
        bot = i;
        src = 'pack';
        id = fleet[i].slots.find((k) => k != null) ?? null;
        qty = 1;
        page = 'items';
        part = 'pack';
        tab = 'pack';
        term = workspaceState.banks[i] || '';
        cat = 'All';
        marks = [];
    }
    function notify(msg) {
        clearTimeout(timer);
        $('#toast').textContent = msg;
        timer = setTimeout(() => ($('#toast').textContent = ''), 3000);
    }
    function dialog(title, body) {
        clearTimeout(timer);
        $('#toast').textContent = '';
        modal.innerHTML =
            '<div class="head spread"><h2 id="item-question">' +
            title +
            '</h2>' +
            B('close', 'Close', 'tiny') +
            '</div><div class="pad stack">' +
            body +
            '</div>';
        host.setAttribute('aria-label',modal.querySelector('h2').textContent);
        paintArt(modal);
        if (!modal.open) modal.showModal();
        else modal.querySelector('button')?.focus({preventScroll:true});
        host.scrollTo(0,0);
    }
    function cell(k, n, s, caption = '', index) {
        if (s !== 'bank' && bagTerm && (k == null || !matches(k, bagTerm))) return '<div class="slot blank"></div>';
        if (!n || k == null)
            return '<div class="slot blank">' + (caption ? '<small>' + caption + '</small>' : '') + '</div>';
        let label = N(k) + ' × ' + fmt(n),
            sel = s === src && id === k && (s !== 'pack' || index === selectedEntry()?.slot),
            mark = marks.includes(k) && s === 'pack';
        return B(
            'pick:' + s + ':' + k,
            img(k, 34) +
                (n > 1 ? '<span class="qty">' + short(n) + '</span>' : '') +
                (caption ? '<small>' + caption + '</small>' : '') +
                (mark
                    ? '<span class="qty green">✓</span>'
                    : s === 'bank' && stars.includes(k)
                      ? '<span class="fav">★</span>'
                      : ''),
            'slot ' + (sel ? 'selected ' : '') + (mark ? 'checked' : ''),
            false,
            (index == null ? '' : 'data-slot="' + index + '" ') + 'draggable="true" aria-pressed="' + sel + '" aria-label="' + label + '" title="' + label + '"',
        );
    }
    function backpack(f) {
        let slotsNow = f.slots;
        let worn = Object.entries(f.gear).filter(([, v]) => v).length;
        let gear =
            '<div class="spread"><b>Worn gear</b><small>' +
            worn +
            ' equipped</small></div><div class="gear">' +
            Object.values(slots)
                .map((s) => cell(f.gear[s], f.worn[f.gear[s]] || 0, 'gear', s))
                .join('') +
            '</div><small>Select worn gear to remove it. Choose a bank item to compare and swap.</small>' +
            B('loadouts', 'Manage loadouts', 'full');
        let bag =
            '<div class="spread sm"><b>' +
            used(f) +
            ' / 28 slots</b><small>' +
            (28 - used(f)) +
            ' free</small></div><div class="bar"><i style="width:' +
            (used(f) / 28) * 100 +
            '%"></i></div><div class="grid">' +
            Array.from({ length: 28 }, (_, j) =>
                cell(slotsNow[j], f.entries[j]?.count, 'pack', '', j),
            ).join('') +
            '</div><div class="spread">' +
            B(
                'multi',
                marks.length ? 'Clear ' + marks.length : multi ? 'Cancel selection' : 'Select multiple',
                'tiny',
                !used(f),
            ) +
            B(
                'bulk',
                marks.length ? 'Deposit ' + marks.length + ' types' : 'Deposit all',
                'tiny',
                !used(f) || (multi && !marks.length),
            ) +
            '</div>';
        return (
            '<section data-drop="' +
            tab +
            '" class="panel ' +
            (part === 'pack' ? '' : 'hideMob') +
            '"><div class="tabs">' +
            B('tab:pack', I('inventory') + ' Backpack', tab === 'pack' ? 'active' : '') +
            B('tab:gear', I('equipment') + ' Gear', tab === 'gear' ? 'active' : '') +
            '</div><div class="pad stack">' +
            '<input type="search" id="bagTerm" placeholder="Find carried or worn items" aria-label="Search backpack and gear" value="' + esc(bagTerm) + '">' +
            (bagTerm && !Object.keys(tab === 'pack' ? f.pack : f.worn).some(k => matches(k, bagTerm)) ? '<small>No matches in this tab.</small>' : '') +
            (tab === 'pack' ? (f.live ? bag : 'Backpack unavailable') : f.equipped ? gear : 'Equipment unavailable') +
            '</div><div class="foot spread"><small class="green">' +
            (f.live ? '● Live' + (f.capturedAt ? ' · ' + new Date(f.capturedAt).toLocaleTimeString() : '') :
                f.availability === 'offline' ? 'Offline' : 'No recent reading') +
            '</small><small>' +
            (tab === 'pack' ? '28 slots' : 'Equipment') +
            '</small></div></section>'
        );
    }
    function selectedEntry() {
        const entries = fleet[bot].entries;
        return entries[selectedSlot]?.id === id ? entries[selectedSlot] : entries.find(item => item?.id === id);
    }
    let immediate;
    function immediateButtons() {
        const item = selectedEntry();
        if (!item) return '';
        if (!fleet[bot].controls) return '<small>Immediate actions unavailable for this client.</small>';
        return '<div class="line stack"><small>Immediate · Slot ' + (item.slot + 1) + '</small><div class="flex wrap">' +
            (item.canEat ? B('now:eat', 'Eat now', 'tiny') : '') +
            (item.canDrop ? B('now:drop', 'Drop now…', 'tiny danger') : '') + '</div></div>';
    }
    function confirmImmediate(action) {
        const item = selectedEntry();
        if (!fleet[bot].controls || !(action === 'eat' ? item?.canEat : item?.canDrop)) return;
        const { slot, id: key, count } = item;
        immediate = { action, slot, id: key, count };
        if (action === 'eat') return runImmediate();
        dialog('Drop now?', '<p>' + names[bot] + ' · Slot ' + (slot + 1) + ' · ' + fmt(count) + ' × ' + N(key) +
            '</p><p>This drops the entire slot immediately, outside the tray.</p>' + B('execute', 'Confirm drop', 'danger'));
    }
    async function runImmediate() {
        if (sending || !immediate) return;
        const payload = immediate;
        immediate = null;
        const v = ++version;
        sending = true;
        modal.inert = true;
        let message = '';
        try {
            await request('/bots/activity?view=inventory&bot=' + encodeURIComponent(names[bot]), payload);
        } catch (error) {
            message = error.message;
        } finally {
            sending = false;
            modal.inert = false;
        }
        if (v !== version || !host.open) return;
        modal.close();
        await load(null, null, true);
        if (!host.open || v + 1 !== version) return;
        if (message) return dialog('Check inventory', '<p>' + esc(message) + '</p>');
        if(focusedView==='action')return dialog('Inventory updated','<p>'+esc((payload.action==='eat'?'Ate ':'Dropped '+fmt(payload.count)+' × ')+items[payload.id].name)+'</p>');
        notify((payload.action === 'eat' ? 'Ate ' : 'Dropped ' + fmt(payload.count) + ' × ') + items[payload.id].name);
    }
    function matches(k, text) {
        let t = text.trim().toLowerCase();
        return N(k).toLowerCase().includes(t) || String(k) === t;
    }
    function bankIds(f) {
        let rows = f.bankOrder.filter(
            (k) =>
                f.bank[k] &&
                matches(k, term) &&
                (cat === 'All' ||
                    cat === items[k].cat ||
                    (cat === '★ Favorites' && stars.includes(k)) ||
                    (cat === 'Changed' && f.changed.includes(k))),
        );
        if (sort === 'Name') rows.sort((a, b) => N(a).localeCompare(N(b)));
        if (sort === 'Quantity') rows.sort((a, b) => f.bank[b] - f.bank[a]);
        return rows;
    }
    function bank(f) {
        let rows = bankIds(f);
        return (
            '<section class="panel ' +
            (part === 'bank' ? '' : 'hideMob') +
            '" data-drop="bank"><div class="head spread"><h2>' +
            I('bank', 19) +
            ' Bank <span class="count">' +
            f.bankOrder.filter((k) => f.bank[k]).length +
            '</span></h2><small title="Last bank observation" class="' +
            (!f.known ? 'gold' : 'muted') +
            '">' +
            (f.known ? 'Observed ' + stamp(f) : 'Not observed') +
            '</small></div><div class="pad stack"><div class="flex gap"><div class="search grow">' +
            I('search') +
            '<input type="search" aria-label="Search bank" placeholder="Find an item or ID" id="term" value="' +
            esc(term) +
            '"></div>' +
            B('list', I(list ? 'grid' : 'list'), 'icon', false, 'title="Switch bank view" aria-label="Switch bank view"') +
            B(
                'starfilter',
                '★',
                'icon ' + (cat === '★ Favorites' ? 'active' : ''),
                false,
                'title="Favorites" aria-label="Favorites"',
            ) +
            '</div><div class="spread tools">' +
            select(
                'cat',
                ['All', '★ Favorites', ...groups, 'Changed'].map((c) => [c, c === 'All' ? 'All items' : c]),
                cat,
                'Category',
            ) +
            select(
                'sort',
                ['Slot order', 'Name', 'Quantity'].map((c) => [c, c]),
                sort,
                'Order',
            ) +
            '</div><div class="bankbody" id="bankBody">' +
            (rows.length
                ? '<div class="' +
                  (list ? '' : 'grid bank') +
                  '">' +
                  rows
                      .map((k) =>
                          list
                              ? B(
                                    'pick:bank:' + k,
                                    img(k, 25) + '<span class="grow">' + N(k) + '</span>' + fmt(f.bank[k]),
                                    'listitem ' + (src === 'bank' && id === k ? 'selected' : ''),
                                )
                              : cell(k, f.bank[k], 'bank'),
                      )
                      .join('') +
                  '</div>'
                : '<div class="empty">' +
                  (f.known ? 'No matching items.' : 'No saved bank snapshot.') +
                  '<br>' +
                  B('clearsearch', 'Clear filters', 'plain') +
                  '</div>') +
            '</div></div><div class="foot spread"><small>' +
            rows.length +
            ' stacks shown</small>' +
            B('visit', 'Visit bank & refresh', 'tiny') +
            '</div></section>'
        );
    }
    function balance(label, n, sub = '') {
        return (
            '<div class="spread sm"><span class="muted">' + label + '</span><b class="num">' + fmt(n) + sub + '</b></div>'
        );
    }
    function picker(n, max, field = 'qty') {
        return (
            '<div class="spread"><label for="' +
            field +
            '" class="sm">Quantity</label><input id="' +
            field +
            '" type="number" min="1" max="' +
            max +
            '" style="width:102px" value="' +
            (n || '') +
            '"></div><div class="segment">' +
            [1, 5, 10, 'All']
                .map((v) =>
                    B(
                        'amount:' + field + ':' + (v === 'All' ? max : v),
                        v,
                        n === (v === 'All' ? max : v) ? 'active' : '',
                        !max || (v !== 'All' && v > max),
                    ),
                )
                .join('') +
            '</div>'
        );
    }
    function inspector(f) {
        if (id == null)
            return (
                '<aside class="panel inspector ' +
                (part === 'item' ? '' : 'hideMob') +
                '"><div class="head"><h2>Selected item</h2></div><div class="empty">Select an item to inspect it.</div></aside>'
            );
        let n = amt(f, id, src),
            act = src === 'bank' ? 'Withdraw' : src === 'gear' ? 'Unequip' : 'Deposit',
            slot = place(id),
            old = f.gear[slot],
            invalid = qty > n || qty < 1 || !Number.isInteger(qty),
            issue = invalid
                ? 'Enter a whole quantity up to ' + fmt(n) + '.'
                : act === 'Withdraw' && used(f) + (stack(id) ? (f.pack[id] ? 0 : 1) : qty) > 28
                  ? 'Not enough free backpack slots.'
                  : '';
        let from = src === 'gear' ? 'Worn · ' + slot : src === 'pack' ? 'Backpack' : 'Bank';
        return (
            '<aside class="panel inspector ' +
            (part === 'item' ? '' : 'hideMob') +
            '"><div class="spread head"><h2>Selected item</h2><small>' +
            from +
            '</small></div><div class="stack pad"><div class="stack"><div class="preview">' +
            img(id, 72) +
            B(
                'fav',
                stars.includes(id) ? '★' : '☆',
                'plain gold',
                false,
                'aria-label="Toggle favorite" title="Toggle favorite"',
            ) +
            '</div><div><h2 class="name">' +
            N(id) +
            '</h2><small>' +
            items[id].cat +
            ' · ID ' +
            id +
            '</small></div><div class="stack gap line">' +
            balance('Backpack', f.live ? amt(f, id, 'pack') : '—') +
            balance('Bank', f.known ? amt(f, id, 'bank') : '—') +
            (slot ? balance('Worn', f.equipped ? amt(f, id, 'gear') : '—') : '') +
            '</div></div><div class="stack">' +
            (src === 'gear' ? '' : picker(qty, n)) +
            (issue ? '<small class="warn">' + issue + '</small>' : '') +
            B('stage:' + act, act + (src === 'gear' ? '' : ' ' + fmt(qty)) + ' →', 'main full', !!issue) +
            (slot && src !== 'gear'
                ? '<small>' +
                  slot +
                  ' · ' +
                  (old ? 'Replaces ' + N(old) : 'Empty slot') +
                  '</small>' +
                  (stack(id) && src === 'pack' && qty !== n
                      ? '<small class="warn">Select All to equip this stack.</small>'
                      : B('stage:Equip', src === 'bank' ? 'Withdraw & equip' : 'Equip', 'full soft', invalid))
                : '') +
            (src === 'pack'
                ? '<div class="flex gap">' +
                  (f.edible.includes(id) ? B('stage:Eat', 'Eat 1', 'grow') : '') +
                  B('drop', 'Drop…', 'danger grow', invalid || !f.droppable.includes(id) || (stack(id) && qty !== n)) +
                  '</div>'
                : '') +
            (src === 'gear' ? B('stage:Deposit', 'Remove & bank', 'full') : '') +
            (f.managed && src !== 'gear' ? B('options:' + act.toLowerCase(), src === 'bank' ? 'Withdraw options…' : 'Deposit options…', 'full') +
                B('options:trade', 'Trade this item…', 'full') : '') +
            (src === 'pack' ? immediateButtons() : '') +
            B('find', I('swap') + ' Find across fleet', 'full') +
            '<small>Tray actions wait for review. Immediate actions run separately.</small></div></div></aside>'
        );
    }
    function workspace() {
        let f = fleet[bot];
        return (
            heading() +
            '<div class="mobile mobtabs">' +
            ['pack', 'bank', 'item']
                .map((v, i) => B('part:' + v, ['Bag & gear', 'Bank', 'Selected'][i], v === part ? 'active' : ''))
                .join('') +
            '</div><div class="board">' +
            rosterPanel() +
            backpack(f) +
            bank(f) +
            inspector(f) +
            '</div>'
        );
    }
    function stockPage() {
        const group = fleet.filter(f => !comparing || comparing.includes(f.name));
        const supply = ids.filter(
                (k) => matches(k, stockText) && group.some((f) => amt(f, k, 'pack') + amt(f, k, 'bank') + amt(f, k, 'gear')),
            ),
            valid = supply.includes(id);
        const counts = (f) => amt(f, id, 'pack') + amt(f, id, 'gear') + amt(f, id, 'bank');
        let left =
            '<section class="panel"><div class="pad stack"><h2>All items</h2><div class="search">' +
            I('search') +
            '<input id="stockText" aria-label="Search all bots" type="search" value="' +
            esc(stockText) +
            '" placeholder="Search all bots"></div></div><div class="itemslist" id="stockList">' +
            supply
                .map((k) =>
                    B(
                        'stockitem:' + k,
                        img(k, 27) +
                            '<span class="grow">' +
                            N(k) +
                            '</span><small>' +
                            short(sum(group.map((f) => amt(f, k, 'pack') + amt(f, k, 'gear') + amt(f, k, 'bank')))) +
                            '</small>',
                        'listitem ' + (k === id ? 'selected' : ''),
                    ),
                )
                .join('') +
            '</div></section>';
        let title =
            '<div class="heading spread wrap"><h1>Fleet stock</h1><p>' +
            group.length +
            ' accounts · Observed totals · — unavailable</p>' + (comparing ? B('everyone','Show all') : '') +
            '</div>';
        if (!valid)
            return (
                title +
                '<div class="stock">' +
                left +
                '<div class="panel empty">No matching stock. ' +
                B('clearstock', 'Clear search', 'plain') +
                '</div></div>'
            );
        let balances =
            '<section class="balances panel"><div class="head flex">' +
            img(id, 43) +
            '<div class="grow"><h2 class="name">' +
            N(id) +
            '</h2><small>' +
            fmt(sum(group.map((f) => amt(f, id, 'bank')))) +
            ' banked · ' +
            fmt(sum(group.map((f) => amt(f, id, 'pack')))) +
            ' carried · ' +
            sum(group.map((f) => amt(f, id, 'gear'))) +
            ' worn</small></div><strong class="total gold">' +
            fmt(sum(group.map(counts))) +
            '</strong></div><div class="scroll"><table><thead><tr><th>Account</th><th>Bank</th><th>Pack</th><th>Worn</th><th>Send</th></tr></thead><tbody>' +
            group
                .map(f => {
                    const i = fleet.indexOf(f);
                    const n = amt(f, id, 'bank');
                    const source = n ? 'bank' : 'pack';
                    return (
                        '<tr><td>' +
                        B('inspect-stock:' + i, esc(f.name), 'plain gold') +
                        '<small>' +
                        (f.known ? stamp(f) : 'Not observed') +
                        '</small></td><td>' +
                        (f.known ? n?B('inspect-stock:'+i+':bank',fmt(n),'plain',false,'aria-label="Inspect bank for '+esc(f.name)+'"'):fmt(n) : '—') + '</td><td>' +
                        (f.live ? amt(f,id,'pack')?B('inspect-stock:'+i+':inventory',fmt(amt(f,id,'pack')),'plain',false,'aria-label="Inspect backpack for '+esc(f.name)+'"'):0 : '—') +
                        '</td><td>' +
                        (f.equipped ? amt(f,id,'gear')?B('inspect-stock:'+i+':equipment',fmt(amt(f,id,'gear')),'plain',false,'aria-label="Inspect gear for '+esc(f.name)+'"'):0 : '—') +
                        '</td><td><div class="stock-actions">' +
                        B('inspect-stock:' + i, 'Inspect', 'tiny plain', !counts(f), 'aria-label="Inspect item for ' + esc(f.name) + '"') +
                        B('supply:' + i + ':' + source, 'Trade', 'tiny', !f.managed || !amt(f,id,source)) +
                        '</div></td></tr>'
                    );
                })
                .join('') +
            '</tbody></table></div><div class="foot"><small>Select an account to inspect its items or transfer from its bank or backpack.</small></div></section>';
        return title + '<div class="stock">' + left + balances + '</div>';
    }
    function addMenu() {
        const options = names.map((name, i) => [i, name]).filter(([i]) => fleet[i].managed);
        if (!options.length) return dialog('Add action', '<p>No managed accounts.</p>');
        const sender = fleet[bot].managed ? bot : options[0][0];
        dialog('Add action', select('sender', options, sender, 'Sender') +
            (caps.canTravel ? B('compose:travel', 'Travel') : '') + B('compose:deposit', 'Deposit') +
            B('compose:withdraw', 'Withdraw') + B('compose:trade', 'Trade') +
            '<small>Choose items directly from the backpack, bank or gear to add equipment and supplies.</small>');
    }
    function custom(step, b) {
        const a = { kind: 'Custom', step, n: 1, b };
        if (step.action === 'trade') {
            const partner = names.findIndex(name => name.toLowerCase() === step.partner.toLowerCase());
            if (partner === b) throw Error('Choose a different recipient.');
            if (!step.manualRecipient) {
                if (partner < 0 || !fleet[partner].managed) throw Error('Choose a managed bot or select a manual recipient.');
                a.to = [partner];
                step.partner = names[partner];
            }
        }
        return a;
    }
    function editStep(step, b, index, scope) {
        modal.close();
        const name = names[b];
        compose(name, { ...step, revising: index != null, reviewOnly: !!scope }, command => {
            if (!host.open || name !== names[b]) throw Error('Reopen Items to refresh the account.');
            const a = custom(command, b);
            if (index == null) return stage([a]);
            (scope?.actions ?? q)[index] = a;
            render(true);
            review(scope);
        });
    }
    function rosterAction(context) {
        const {kind,source,focusItem:k,slot,count,quantity,noted,defer}=context;
        const f=fleet[bot];
        const reject=msg=>dialog('Check item', '<p>'+esc(msg)+'</p>');
        if(!f?.managed && !['eat','drop'].includes(kind))return reject('This account is not managed.');
        if(kind==='loadouts')return loadouts();
        if(kind==='deposit-all'){
            const actions=Object.entries(f.pack).filter(([,n])=>n>0).map(([id,n])=>action('Deposit',+id,n,'pack'));
            if(!actions.length)return reject('No live backpack items are available.');
            return review({title:'deposit backpack · '+esc(f.name),actions});
        }
        if(kind==='withdraw-selected'){
            // The roster already showed the review. Validate its exact snapshot
            // against this forced read before handing it to the shared tray.
            if(!f.known||(!defer&&!f.live))return reject('Refresh bank and backpack readings.');
            if(!Array.isArray(context.rows)||!context.rows.length||context.rows.length>28)
                return reject('Select between 1 and 28 bank items.');
            const seen=new Set(), lines=[];
            for(const row of context.rows){
                const {id,count,quantity,noted}=row;
                if(!Number.isSafeInteger(id)||seen.has(id)||!count||amt(f,id,'bank')!==count)
                    return reject('Bank stock changed. Remove and reselect changed items.');
                if(!Number.isSafeInteger(quantity)||quantity<1||quantity>Math.min(count,2147483646))
                    return reject('Choose a valid quantity for each item.');
                if(noted&&!caps.catalog?.notes?.[id])return reject('An item can no longer be noted.');
                seen.add(id);
                lines.push({item:String(id),label:items[id].name,quantity,noted:!!noted});
            }
            const step={action:'withdraw',items:lines,...(defer&&{queueAtBank:true})};
            standalone={title:'withdrawal · '+esc(f.name),actions:[custom(step,bot)],accepted:context.accepted};
            const check=simulate(standalone.actions);
            if(check.blocked)return reject(check.rows.find(row=>row.error).text);
            if(context.stage)return stageReview();
            app.innerHTML='<header role="status">Sending withdrawal…</header>';
            return complete();
        }
        if(kind==='deposit-selected'||kind==='deposit-others'){
            const selected=context.slots,protectedSlots=context.protectedSlots??[];
            if(!f.live||!Array.isArray(selected)||!selected.length||!Array.isArray(protectedSlots))
                return reject('No live selected backpack items are available.');
            const seen=new Set(),totals=new Map();
            for(const row of [...selected,...protectedSlots]){
                if(!Number.isInteger(row.slot)||row.slot<0||row.slot>=28||seen.has(row.slot)||
                    f.entries[row.slot]?.id!==row.id||f.entries[row.slot]?.count!==row.count)
                    return reject('A selected backpack slot changed. Select the items again.');
                seen.add(row.slot);
            }
            for(const {id,count} of selected)totals.set(id,(totals.get(id)||0)+count);
            const actions=[...totals].map(([id,n])=>action('Deposit',id,n,'pack'));
            return review({title:(kind==='deposit-others'?'deposit other backpack items':'deposit selected backpack items')+' · '+esc(f.name),actions});
        }
        if(source==='pack'&&(f.entries[slot]?.id!==k||f.entries[slot]?.count!==count))return reject('That backpack slot changed. Select the item again.');
        if(source==='gear'&&(amt(f,k,source)!==count||!f.equipped||f.gear[slotNumbers[equipmentDisplaySlots[slot]]]!==k))return reject('Equipment changed. Select the item again.');
        if(source==='bank'&&(!f.known||!amt(f,k,source)||context.dragged&&amt(f,k,source)!==count))return reject('Bank stock changed. Select the item again.');
        src=source;id=k;selectedSlot=slot;qty=quantity;
        if(kind==='eat'||kind==='drop'){
            const entry=f.entries[slot];
            if(!f.controls||!(kind==='eat'?entry?.canEat:entry?.canDrop))return reject('This immediate action is no longer available.');
            // Let the explicit action use the exact slot, never a fallback matching item.
            return confirmImmediate(kind);
        }
        if(kind==='trade'){
            focusedView='trade';
            host.classList.remove('item-compact');
            openTransfers({owner:bot,mode:0,item:k,source,quantity});render();return;
        }
        let n=quantity;
        if(kind==='Equip'){
            if(context.dragged&&source==='pack'&&stack(k)&&amt(f,k,source)!==count)
                return reject('The carried equipment stack changed. Select the item again.');
            n=stack(k)?(source==='pack'?amt(f,k,source):quantity):1;
        }
        if(source==='gear')n=count;
        let a=action(kind,k,n,source);
        if((kind==='Deposit'||kind==='Withdraw')&&source!=='gear'&&(defer||noted&&kind==='Withdraw')){
            a=custom({action:kind.toLowerCase(),items:[{item:String(k),label:items[k]?.name,quantity:n,noted:kind==='Withdraw'&&!!noted}],...(defer&&{queueAtBank:true})},bot);
        }
        return review({title:esc(kind==='Equip'&&source==='bank'?'withdraw & equip':kind==='Deposit'&&source==='gear'?'unequip & bank':kind.toLowerCase())+' · '+esc(f.name),actions:[a]});
    }
    function editCustom(row,index,scope){
        const step=structuredClone(row.step);
        if(step.action==='travel'){
            const name=names[row.b],actions=scope?.actions??q;
            host.close();
            compose(name,{...step,revising:true,reviewOnly:!!scope},command=>{
                if(actions[index]!==row||names[row.b]!==name)throw Error('The tray changed. Reopen the action.');
                actions[index]=custom(command,row.b);
                queueMicrotask(()=>{void load(name,'tray').then(loaded=>{if(loaded&&scope)review(scope)})});
            });
            return;
        }
        if(!step.items?.length)return dialog('Edit action','<p>'+describe(row)+'</p>'+B('remaining','Back to review'));
        const banking=['deposit','withdraw'].includes(step.action);
        dialog('Edit action · '+esc(names[row.b]),step.items.map((it,i)=>
            '<div class="line flex">'+img(Number(it.item),24)+'<label class="grow">'+esc(it.label||items[Number(it.item)]?.name||it.item)+
            '<input type="number" aria-label="Quantity for '+esc(it.label||it.item)+'" id="custom-qty-'+i+'" value="'+it.quantity+'" min="1" max="2147483646" step="1" required></label>'+
            (banking&&caps.catalog?.notes?.[Number(it.item)]?'<label><input type="checkbox" id="custom-note-'+i+'" '+(it.noted?'checked':'')+'> Notes</label>':'')+'</div>').join('')+
            (banking&&caps.canQueueAtBank?'<label><input type="checkbox" id="custom-defer" '+(step.queueAtBank?'checked':'')+'> Wait for bank</label>':'')+
            '<div class="flex">'+B('remaining','Back to review')+'<button class="main" id="custom-save">Update</button></div>');
        $('#custom-save').onclick=()=>{
            for(const [i,it] of step.items.entries()){
                const input=$('#custom-qty-'+i);if(!input.reportValidity())return;
                it.quantity=input.valueAsNumber;
                if($('#custom-note-'+i))it.noted=$('#custom-note-'+i).checked;
            }
            if($('#custom-defer'))step.queueAtBank=$('#custom-defer').checked;
            (scope?.actions??q)[index]=custom(step,row.b);
            render(true);review(scope);
        };
    }
    function action(kind, k = id, n = qty, source = src) {
        return { kind, k, n, source, b: bot };
    }
    function describe(a) {
        if (a.step) return esc(describeStep(names[a.b], a.step)) +
            (a.step.queueAtBank ? ' · Wait for bank' : '') +
            (a.step.manualRecipient ? ' · Manual recipient' : a.step.bankRecipientItems ? ' · Bank recipient items if needed' : '');
        let label =
            a.kind === 'Transfer'
                ? a.to.length > 1
                    ? 'Distribute'
                    : 'Transfer'
                : a.kind === 'Equip' && a.source === 'bank'
                  ? 'Withdraw & equip'
                  : a.kind === 'Deposit' && a.source === 'gear'
                    ? 'Unequip & bank'
                    : a.kind;
        return label + (a.k != null ? ' ' + fmt(a.n) + ' × ' + N(a.k) : '') + (a.to?.length > 1 ? ' each' : '');
    }
    function who(a) {
        return names[a.b] + (!a.step && a.to ? ' → ' + a.to.map((i) => names[i]).join(', ') : '');
    }
    function change(f, s, k, n) {
        let v = amt(f, k, s) + n;
        if (v < 0)
            throw Error(
                f.name + ' needs ' + fmt(-v) + ' more ' + N(k) + ' in ' + (s === 'pack' ? 'the backpack' : 'the bank') + '.',
            );
        f[s][k] = v;
        if (s === 'bank') {
            if (!f.bankOrder.includes(k)) f.bankOrder.push(k);
            if (!f.changed.includes(k)) f.changed.push(k);
        }
        if (used(f) > 28)
            throw Error(f.name + ' needs ' + (used(f) - 28) + ' more free backpack slots. Deposit something first.');
    }
    function stamp(f) {
        return f.observed
            ? new Date(f.observed).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
            : 'Time unknown';
    }
    // Project changes on a copy. Only fresh readings can update the visible balances.
    function projectStep(fs, { step, b, to }) {
        const f = fs[b];
        if (step.transfer) return projectTransfer(fs, b, to[0], step);
        if (step.action === 'travel') {
            if (!caps.canTravel) throw Error('Travel is unavailable.');
            return 'Checks the bank for travel supplies. No teleport jewellery.';
        }
        if (step.queueAtBank && !caps.canQueueAtBank) throw Error('Waiting for bank is unavailable.');
        if (step.bankTransfer && !caps.canUseDailyCommands) throw Error('Bank transfers unavailable.');
        const deferred = 'The runtime checks balances and space at execution.';
        if (!f.live || !f.known || step.bankRecipientItems) return deferred;
        if (step.bankTransfer && (!fs[to[0]].live || !fs[to[0]].known)) return deferred;
        const rows = step.items.map(row => {
            if (/^[0-9]+$/.test(row.item)) return { ...row, key: Number(row.item) };
            const matches = ids.filter(k => !baseId[k] && items[k].name.toLowerCase() === row.item.toLowerCase());
            return { ...row, key: matches.length === 1 ? matches[0] : undefined };
        });
        if (rows.some(row => !items[row.key])) return deferred;
        // The backpack can change before the next bank visit. Never require
        // future stock to be on hand at the time a deferred action is drafted.
        if (step.queueAtBank) {
            const projected = structuredClone(f);
            try {
                projectStep({ [b]: projected }, { b, step: { ...step, queueAtBank: false } });
                fs[b] = projected;
            } catch { /* No reliable projection until a bank is reached. */ }
            return deferred;
        }
        for (const { key, quantity, noted } of rows) {
            const base = baseId[key] ?? key;
            const carried = noted ? caps.catalog?.notes?.[base] : key;
            if (carried == null) throw Error(N(key) + ' cannot be noted.');
            if (step.action === 'trade' && !step.bankTransfer) {
                // Ordinary trades can fetch a shortfall at the meeting bank.
                const fromPack = Math.min(quantity, amt(f, carried, 'pack'));
                change(f, 'pack', carried, -fromPack);
                if (quantity > fromPack) change(f, 'bank', base, fromPack - quantity);
                if (to && fs[to[0]].live) change(fs[to[0]], 'pack', carried, quantity);
            } else if (step.bankTransfer) {
                apply(fs, { kind: 'Transfer', b, k: key, n: quantity, to });
            } else if (step.action === 'withdraw') {
                change(f, 'bank', base, -quantity);
                change(f, 'pack', carried, quantity);
            } else {
                change(f, 'pack', carried, -quantity);
                change(f, 'bank', base, quantity);
            }
        }
        return 'Backpack after action · ' + used(f) + '/28';
    }
    function apply(fs, a) {
        const { kind, k, n, source, b, to = [] } = a,
            f = fs[b],
            slot = place(k),
            old = f.gear[slot];
        if (!Number.isSafeInteger(n) || n <= 0 || n > 2147483646)
            throw Error('Enter a positive whole quantity within the game limit.');
        for (const i of [b, ...to]) {
            const account = fs[i];
            if (!account?.managed || busy(account.name))
                throw Error(names[i] + ' is unavailable or has a command in progress.');
            if (!a.step && !account.live) throw Error(names[i] + ' needs a live backpack reading.');
        }
        if (a.step) return projectStep(fs, a);
        if (['Equip', 'Unequip', 'Drop', 'Eat', 'Visit bank'].includes(kind) && !caps.canUseItemCommands)
            throw Error('Update the bot runtime for item commands.');
        if (kind === 'Visit bank') return 'Travel to a nearby bank and observe its contents.';
        if (kind === 'Transfer' && !caps.canUseDailyCommands) throw Error('Update the bot runtime for transfers.');
        if ((source === 'bank' || to.length) && [b, ...to].some((i) => !fs[i].known))
            throw Error('Visit the bank to obtain a snapshot first.');
        const before = used(f),
            bankId = baseId[k] ?? k,
            bal = amt(f, bankId, 'bank');
        if (kind === 'Transfer') {
            if (!to.length || to.includes(b)) throw Error('Choose a different recipient.');
            if (n * to.length > bal) throw Error('Not enough ' + N(k) + ' in ' + names[b] + '’s bank.');
            let result = [];
            for (const i of to) {
                const r = fs[i],
                    v = amt(r, k, 'bank');
                change(f, 'bank', k, -n);
                change(f, 'pack', k, n);
                change(f, 'pack', k, -n);
                change(r, 'pack', k, n);
                change(r, 'pack', k, -n);
                change(r, 'bank', k, n);
                result.push(r.name + ' ' + fmt(v) + ' → ' + fmt(v + n));
            }
            return [f.name + ' ' + fmt(bal) + ' → ' + fmt(f.bank[k]), ...result].join(' · ');
        }
        if (kind === 'Unequip' || (source === 'gear' && kind === 'Deposit')) {
            if (!f.equipped || old !== k) throw Error('Gear has changed. Select the equipped item again.');
            const count = f.worn[k] || 1;
            if (count !== n) throw Error('Select the full equipment stack.');
            delete f.gear[slot];
            delete f.worn[k];
            change(f, 'pack', k, count);
            if (kind === 'Deposit') {
                change(f, 'pack', k, -n);
                change(f, 'bank', bankId, n);
            }
        } else if (kind === 'Equip') {
            if (!canWear(k) || !f.equipped) throw Error('Check equipment availability and the item slot for ' + N(k) + '.');
            if (old === k && !stack(k)) throw Error(N(k) + ' is already equipped.');
            if (source === 'bank') {
                change(f, 'bank', k, -n);
                change(f, 'pack', k, n);
            }
            if ((stack(k) && f.pack[k] !== n) || (!stack(k) && n !== 1))
                throw Error('Equip the entire carried stack or bank it first.');
            change(f, 'pack', k, -n);
            const displaced = old === k ? [] : [slot];
            if (twoHanded.has(k)) displaced.push('Shield');
            if (slot === 'Shield' && twoHanded.has(f.gear.Weapon)) displaced.push('Weapon');
            for (const s of displaced) {
                const prior = f.gear[s];
                if (prior != null) {
                    change(f, 'pack', prior, f.worn[prior] || 1);
                    delete f.worn[prior];
                    delete f.gear[s];
                }
            }
            f.gear[slot] = k;
            f.worn[k] = (f.worn[k] || 0) + n;
        } else if (kind === 'Withdraw') {
            change(f, 'bank', k, -n);
            change(f, 'pack', k, n);
        } else {
            if (kind === 'Drop' && (!f.droppable.includes(k) || (stack(k) && n !== f.pack[k])))
                throw Error('Select a full droppable stack.');
            if (kind === 'Eat' && !f.edible.includes(k)) throw Error('This item has no Eat action.');
            change(f, 'pack', k, -n);
            if (kind === 'Deposit') change(f, 'bank', bankId, n);
        }
        return (
            (kind === 'Equip' ? slot + ' · ' + (old ? N(old) : 'Empty') + ' → ' + N(k) + ' · ' : '') +
            'Backpack ' +
            before +
            ' → ' +
            used(f) +
            '/28' +
            (f.known && bal !== amt(f, bankId, 'bank') ? ' · Bank ' + fmt(bal) + ' → ' + fmt(amt(f, bankId, 'bank')) : '')
        );
    }
    function simulate(actions = q) {
        let fs = structuredClone(fleet),
            blocked = false;
        let rows = actions.map((a) => {
            if (blocked) return { text: 'Waiting for previous action' };
            try {
                return { text: apply(fs, a) };
            } catch (e) {
                blocked = true;
                return { error: true, text: e.message };
            }
        });
        return { fs, blocked, rows };
    }
    function stage(actions) {
        if (!actions.length) return;
        q.push(...actions);
        marks = [];
        multi = false;
        modal.close();
        render();
        notify(actions.length === 1 ? describe(actions[0]) + ' staged' : actions.length + ' actions staged');
    }
    // A review owns either the tray or a fresh operation. Never merge implicitly.
    let standalone;
    function finishDraft(draft) {
        if (!draft) return;
        draft.edited = false;
        if (draft.mode) draft.selected = [];
        else draft.cart = [];
    }
    function transferSummary(actions) {
        const totals = new Map();
        const routes = new Set();
        for (const {step, b} of actions) {
            if (step?.action !== 'trade' || !step.transfer) continue;
            const route = step.transfer.reserve != null ? [step.partner, names[b]] : [names[b], step.partner];
            routes.add(route.join(' → '));
            for (const row of step.items) {
                const k = Number(row.item);
                totals.set(k, (totals.get(k) || 0) + row.quantity);
            }
        }
        if (!totals.size) return '';
        return '<strong class="gold">' + [...totals].map(([k,n]) => fmt(n) + ' × ' + N(k)).join(' · ') +
            ' · ' + (routes.size === 1 ? esc([...routes][0]) : routes.size + ' routes') + '</strong>';
    }
    function review(scope) {
        standalone = scope;
        const actions = scope?.actions ?? q;
        let { rows, blocked } = simulate(actions);
        let issue = '', immediate;
        try {
            const orders = itemOrders(actions, names, caps.maxCommandSteps);
            immediate = caps.canRunCollectionNow && immediateCollectionOrder(orders);
        } catch (error) {
            issue = esc(error.message);
            blocked = true;
        }
        dialog(
            scope ? 'Review ' + scope.title : 'Command tray',
            actions.length
                ? transferSummary(actions) + (scope && q.length ? '<p>' + q.length + ' staged in tray · excluded from this review</p>' : '') + '<small>Estimated changes in order for each sender. Bots pause their work for commands. Completed actions stay applied if a later step fails.</small><p class="warn">' +
                      issue +
                      '</p>' +
                      actions
                          .map(
                              (a, i) =>
                                  '<div class="line stack gap"><div class="flex">' +
                                  (a.k != null ? img(a.k) : I('bank')) +
                                  '<div class="grow"><b>' +
                                  describe(a) +
                                  '</b><small>' +
                                  who(a) +
                                  '</small></div></div><p class="sm ' +
                                  (rows[i].error ? 'warn' : 'green') +
                                  '">' +
                                  rows[i].text +
                                  '</p>' + (scope ? (a.step && !a.step.coalPlanRevision ? B('revise:' + i, 'Edit action', 'tiny') : '') : '<div class="flex gap">' +
                                  B('up:' + i, '↑', 'tiny', !i, 'aria-label="Move up"') +
                                  B('down:' + i, '↓', 'tiny', i === actions.length - 1, 'aria-label="Move down"') +
                                  (caps.canQueueAtBank && ['Deposit', 'Withdraw'].includes(a.kind) && a.source !== 'gear'
                                      ? B('bank-options:' + i, 'Options', 'tiny') : '') +
                                  (a.step && !a.step.coalPlanRevision ? B('revise:' + i, 'Edit action', 'tiny') : '') +
                                  (['Deposit', 'Withdraw', 'Transfer'].includes(a.kind) && a.source !== 'gear'
                                      ? B('edit:' + i, 'Edit quantity', 'tiny')
                                      : '') +
                                  B('remove:' + i, 'Remove', 'tiny plain danger') +
                                  '</div>') + '</div>',
                          )
                          .join('') +
                      (immediate ? '<p class="sm">Run now interrupts the collector and all workers, who withdraw their reviewed items and follow the collector’s current location together.</p>' : '') +
                      '<div class="spread wrap">' +
                      (scope ? B('clear', 'Cancel', 'plain') + B('stage-review', 'Add to tray', 'soft', blocked) : B('clear', 'Clear tray', 'plain')) +
                      '<div class="flex gap wrap">' +
                      (immediate ? B('run-now', 'Run now · ' + actions.length + (actions.length === 1 ? ' worker' : ' workers'), 'main', blocked) : '') +
                      B('run', immediate ? 'Wait for safe checkpoints' : 'Send · ' + actions.length + ' action' + (actions.length === 1 ? '' : 's'), immediate ? 'soft' : 'main', blocked) + '</div>' +
                      '</div>'
                : '<p>Your tray is empty. Select an item or action on the roster to add it here.</p>' + B('close', 'Return to roster', 'main'),
        );
    }
    function stageReview() {
        const combined = q.concat(standalone.actions);
        try {
            itemOrders(combined, names, caps.maxCommandSteps);
            const check = simulate(combined);
            if (check.blocked) throw Error(check.rows.find(row => row.error).text);
        } catch (error) {
            return dialog('Cannot combine actions', '<p>' + esc(error.message) + '</p>' + B('remaining', 'Back to review'));
        }
        finishDraft(standalone.draft);
        stage(standalone.actions);
        standalone.accepted?.();
        host.close();
    }
    async function complete(immediate = false) {
        const scope = standalone, actions = scope?.actions ?? q;
        if (sending || !actions.length) return;
        if (simulate(actions).blocked) return review(scope);
        let orders = itemOrders(actions, names, caps.maxCommandSteps);
        if (immediate) {
            const order = caps.canRunCollectionNow && immediateCollectionOrder(orders);
            if (!order) return review(scope);
            orders = [order];
        }
        sending = true;
        modal.inert = true;
        let problem = '';
        try {
            for (const { bot: name, payload } of orders) {
                const { command } = await submit(name, payload);
                const accepted = actions.filter((a) => names[a.b] === name);
                const remaining = actions.filter((a) => names[a.b] !== name);
                actions.splice(0, actions.length, ...remaining);
                finishDraft(scope?.draft);
                scope?.accepted?.();
                const time = new Date().toLocaleTimeString();
                for (const a of accepted)
                    history.unshift({
                        ...a,
                        at:Date.now(), time,
                        command: command.sequence?.id ?? command.id,
                        status: command.status,
                        message: command.message,
                    });
                history.length = Math.min(history.length, 150);
                accept(command);
            }
        } catch (error) {
            problem = error.message;
        } finally {
            sending = false;
            modal.inert = false;
        }
        if (problem) {
            render(true);
            return dialog(
                'Check command status',
                '<p>' +
                    esc(problem) +
                    '</p><p>Accepted actions were removed. Check command history before sending any remaining actions again.</p>' +
                    B('history', 'Command history') + (actions.length ? B('remaining', 'Review remaining') : ''),
            );
        }
        host.classList.remove('bank-overlay');
        app.hidden = false;
        modal.close();
        page = 'log';
        accountLog = -1;
        render();
        host.scrollTo(0, 0);
        void readings.readItems(names,true).then(readingsChanged).catch(readingsChanged);
    }
    function logPage() {
        const shown = history.filter((a) => accountLog === -1 || a.b === accountLog || a.to?.includes(accountLog));
        return (
            '<div class="heading spread wrap"><h1>Command receipts</h1>' +
            select('logfilter', [[-1, 'All accounts'], ...names.map((n, i) => [i, n])], accountLog, 'Filter activity') +
            B('history', 'Command history') +
            '</div>' + names.map((name, i) => busy(name) && (accountLog === -1 || accountLog === i)
                ? '<div class="panel pad spread"><b>' + name + '</b>' + B('inspect-order:' + i, 'Manage queue') + '</div>' : '').join('') +
            '<div class="panel pad"><div class="spread line"><h2>Sent this session</h2><small>Check command history for outcomes.</small></div>' +
            (!shown.length
                ? '<div class="empty">Sent item actions will appear here.</div>'
                : shown
                      .map(
                          (a) =>
                              '<div class="row">' +
                              (a.k != null ? img(a.k) : I('bank')) +
                              '<div class="grow"><small>' +
                              who(a) +
                              '</small><b>' +
                              describe(a) +
                              '</b><small>' +
                              esc(a.status) +
                              ' · ' +
                              a.time +
                              '</small>' +
                              (a.message ? '<small>' + esc(a.message) + '</small>' : '') +
                              '</div>' +
                              (busy(names[a.b]) ? B('inspect-order:' + a.b, 'Manage queue', 'tiny') : B('past:' + a.b, 'History', 'tiny')) +
                              '</div>',
                      )
                      .join('')) +
            '</div>'
        );
    }
    function loadouts() {
        dialog(
            'Loadouts · ' + names[bot],
            '<small>Equip the listed gear and top up backpack supplies from this bank. Other items stay in place.</small>' +
                layouts
                    .map(
                        (l, i) =>
                            '<div class="row"><div class="grow stack gap"><b>' +
                            esc(l.name) +
                            '</b><div class="flex wrap gap">' +
                            [...Object.values(l.gear), ...Object.keys(l.pack)]
                                .filter(Boolean)
                                .map((k) => img(k, 24))
                                .join('') +
                            '</div></div>' +
                            B('preset:' + i, 'Compare', 'tiny') +
                            (i >= presets.length ? B('delete-layout:' + i, 'Remove', 'tiny danger') : '') +
                            '</div>',
                    )
                    .join('') +
                B('savepreset', 'Save current gear & backpack', '', !fleet[bot].live || !fleet[bot].equipped),
        );
    }
    let pending = [],
        multi = false,
        accountLog = -1;
    function compare(i) {
        let l = layouts[i],
            f = simulate().fs[bot];
        pending = [];
        for (let k of Object.values(l.gear)) {
            const deficit = (l.worn?.[k] || 1) - amt(f, k, 'gear');
            if (deficit > 0) {
                if (stack(k) && f.pack[k] && f.pack[k] < deficit)
                    pending.push(action('Withdraw', k, deficit - f.pack[k], 'bank'));
                pending.push(action('Equip', k, deficit, f.pack[k] ? 'pack' : 'bank'));
            }
        }
        for (let [key, n] of Object.entries(l.pack)) {
            let k = +key,
                needed =
                    n -
                    amt(f, k, 'pack') +
                    sum(
                        pending
                            .filter((a) => a.k === k)
                            .map((a) => (a.source === 'pack' ? a.n : a.kind === 'Withdraw' ? -a.n : 0)),
                    );
            if (needed > 0) pending.push(action('Withdraw', k, needed, 'bank'));
        }
        pending.forEach((a) => (a.preset = l.name));
        let { rows, blocked } = simulate([...q, ...pending]);
        dialog(
            esc(l.name) + ' · ' + names[bot],
            '<small>Only missing supplies and gear changes are staged.</small>' +
                pending
                    .map(
                        (a, j) =>
                            '<div class="row">' +
                            img(a.k) +
                            '<div><b>' +
                            describe(a) +
                            '</b><small class="' +
                            (rows[j + q.length].error ? 'warn' : '') +
                            '">' +
                            rows[j + q.length].text +
                            '</small></div></div>',
                    )
                    .join('') +
                (!pending.length ? '<p class="green">Already equipped and supplied.</p>' : '') +
                '<div class="spread">' +
                B('loadouts', 'Back') +
                B('applypreset', 'Stage loadout', 'main', blocked || !pending.length) +
                '</div>',
        );
    }
    function tray() {
        return (
            '<div class="tray"><div class="traybody flex"><span class="gold wide">' +
            I('command', 22) +
            '</span><div class="grow"><div class="flex"><b>Command tray</b><span class="count">' +
            q.length +
            '</span></div><small>' +
            (q.length ? who(q.at(-1)) + ' · ' + describe(q.at(-1)) : 'Stage actions, then review before sending') +
            '</small></div>' +
            B('add', '+ Action', 'soft') +
            (q.length ? B('undo', 'Undo', 'plain') : '') +
            B('review', 'Review actions' + (q.length ? ' (' + q.length + ')' : '') + ' →', 'main', !q.length) +
            '</div></div>'
        );
    }
    let tx, draggedTransfer, workspaceState, comparing;
    const storageKey = 'fleet-desk:workspace:1';
    let persisted = false;
    const dirty = draft => !!(draft && (draft.edited || draft.cart?.length || draft.selected?.length));
    const draftTotal = state => Object.values(state?.drafts ?? {}).filter(dirty).length;
    function readWorkspace() {
        try { return JSON.parse(localStorage.getItem(storageKey) || sessionStorage.getItem(storageKey)); }
        catch { try { return JSON.parse(sessionStorage.getItem(storageKey)); } catch {} }
    }
    function draftBadge() {
        const state = workspaceState || readWorkspace();
        if (state?.roster?.slice().sort().join('|') === roster().map(r => r.name).sort().join('|')) draftCount(draftTotal(state));
        else draftCount(0);
    }
    function restoreDrafts(roster) {
        tx = undefined;
        workspaceState = { roster, drafts:{}, bags:{}, banks:{} };
        try {
            const saved = readWorkspace();
            if (JSON.stringify(saved?.roster) === JSON.stringify(roster) && saved?.drafts && saved.bags && saved.banks)
                workspaceState = saved;
        } catch {}
    }
    function remember() {
        if (!workspaceState) return;
        if (page === 'stock') Object.assign(workspaceState, {stockText, stockId:id});
        if (page === 'items') {
            workspaceState.bags[bot] = bagTerm;
        }
        persisted = false;
        const encoded = JSON.stringify(workspaceState);
        try { localStorage.setItem(storageKey, encoded); persisted = true; } catch {}
        try {
            if (persisted) sessionStorage.removeItem(storageKey);
            else sessionStorage.setItem(storageKey, encoded);
        } catch {}
        draftBadge();
    }
    function openTransfers(context = {}) {
        page = 'transfers';
        const { delivery, item, selection, source, quantity } = context;
        const group = selection && groupParticipants(fleet, selection);
        const owner = group?.owner ?? context.owner;
        if ((selection && !group) || (owner != null && !fleet[owner]?.managed)) {
            switchBot(bot);
            dialog('Transfers unavailable', '<p>Choose managed accounts for this transfer.</p>');
            return;
        }
        let key = context.mode ?? (owner == null ? workspaceState.last ?? 0 : 0);
        if([1,3].includes(Number(key)))key=0;
        if (delivery != null) {
            // A shortcut may have been edited to point to another recipient.
            const prefix = 'deliver-' + delivery;
            key = prefix;
            for (let n = 1; dirty(workspaceState.drafts[key]) && workspaceState.drafts[key].partner !== delivery; n++)
                key = prefix + '-' + n;
        }
        const saved = workspaceState.drafts[key];
        if (!context.replace && dirty(saved) && (item != null || selection || owner != null && saved.owner !== owner)) {
            tx = saved;
            workspaceState.last = key;
            const title = saved.cart.length ? saved.cart.map(([id,n]) => fmt(n) + ' × ' + N(id)).join(', ') : N(saved.key);
            dialog('Keep your draft?', '<p>' + esc(names[saved.owner]) + ' · ' + title + '</p>' +
                '<p>Starting this transfer will replace the draft in this mode.</p>' +
                '<div class="flex wrap gap"><button id="keep-offer">Open saved draft</button>' +
                '<button id="replace-offer">Replace draft</button></div>');
            $('#keep-offer').onclick = () => { modal.close(); render(); };
            $('#replace-offer').onclick = () => {
                modal.close();
                delete workspaceState.drafts[key];
                openTransfers({...context,replace:true});
                render();
            };
            return;
        }
        const recipient = delivery;
        const start = owner ?? (recipient == null ? bot : fleet.findIndex((f,i) => f.managed && i !== recipient));
        tx = !group && saved && fleet[saved.owner]?.managed && (owner == null || saved.owner === owner) &&
            (fleet[saved.partner]?.managed || fleet[saved.partner]?.manual || saved.mode)
            ? saved : transferDraft(fleet, start, item);
        tx.mode = Number(key) || 0;
        if (!tx.mode) workspaceState.direct = key;
        if (recipient != null && fleet[recipient] && (fleet[recipient].managed || fleet[recipient].manual)) {
            Object.assign(tx, { delivery:true, partner:recipient, chooseRecipient:false });
        } else if (tx !== saved || item != null) {
            tx.chooseRecipient = !tx.mode;
        }
        if (item != null) Object.assign(tx, {cart:[[item, quantity ?? 1]], source, search:'', key:item});
        if (group) tx.selected = group.selected;
        if(tx.mode===2&&tx===saved&&context.owner!=null&&!group&&tx.owner!==context.owner)tx.selected=[];
        workspaceState.last = key;
        workspaceState.drafts[key] = tx;
    }
    function projectTransfer(fs, b, to, step) {
        const { source, destination:requested, reserve, target } = step.transfer;
        if (requested === 'here' && !caps.catalog?.deliverHere) throw Error('Update the bot runtime to enable Deliver to.');
        if (requested === 'here' && (target != null || reserve != null) && !caps.catalog?.deliveryRules)
            throw Error('Update the bot runtime to enable delivery with reserves or targets.');
        const destination = requested === 'here' ? 'pack' : requested;
        if (!caps.catalog?.transfers) throw Error('Update the bot runtime to enable Transfers.');
        const [from, recipient] = reserve != null ? [fs[to], fs[b]] : [fs[b], fs[to]];
        if (!from.live || !recipient.live) throw Error('Refresh both backpacks first.');
        if ((source === 'bank' && !from.known) || (destination === 'bank' && !recipient.known))
            throw Error('Visit the bank to obtain a snapshot first.');
        const seen = new Set(),
            results = [];
        if ((target != null || reserve != null) && step.items.length !== 1) throw Error('Choose one protected item.');
        // Keep every stack in both temporary backpacks until the whole offer fits.
        for (const row of step.items) {
            const k = Number(row.item),
                n = row.quantity,
                dest = destination === 'bank' ? (baseId[k] ?? k) : k;
            if (
                !/^\d+$/.test(row.item) ||
                !items[k] ||
                seen.has(k) ||
                row.noted ||
                !Number.isSafeInteger(n) ||
                n < 1 ||
                n > 2147483646
            )
                throw Error('Choose distinct item IDs and positive whole quantities.');
            seen.add(k);
            const start = amt(from, k, source),
                end = amt(recipient, dest, destination);
            if (reserve != null && start - n < reserve)
                throw Error('This would reduce ' + from.name + ' below reserve.');
            if (target != null && end + n > target)
                throw Error('This would exceed the target for ' + recipient.name + '.');
            if (end + n > 2147483647) throw Error('Recipient stack limit exceeded.');
            if (source === 'bank') {
                change(from, 'bank', k, -n);
                change(from, 'pack', k, n);
            }
            if (amt(from, k, 'pack') < n) throw Error('Not enough ' + N(k) + ' in the backpack.');
            change(recipient, 'pack', k, n);
            results.push(
                N(k) +
                    ' · ' +
                    from.name +
                    ' ' +
                    fmt(start) +
                    ' → ' +
                    fmt(start - n) +
                    ' · ' +
                    recipient.name +
                    ' ' +
                    fmt(end) +
                    ' → ' +
                    fmt(end + n),
            );
        }
        for (const { item, quantity } of step.items) {
            const k = Number(item);
            change(from, 'pack', k, -quantity);
            if (destination === 'bank') {
                change(recipient, 'pack', k, -quantity);
                change(recipient, 'bank', baseId[k] ?? k, quantity);
            }
        }
        return results.join(' / ');
    }
    function planTransfers() {
        try {
            if (!caps.catalog?.transfers) throw Error('Update the bot runtime to enable Transfers.');
            if (tx.delivery && (tx.mode || !fleet[tx.partner]?.manual) && !caps.catalog.deliverHere)
                throw Error('Update the bot runtime to enable Deliver to.');
            const actions = transferSteps(tx, fleet, stack, used, caps.maxCommandSteps).map((step) => {
                step.items.forEach((row) => (row.label = items[row.item]?.name));
                return custom(step, tx.owner);
            });
            itemOrders(actions, names, caps.maxCommandSteps);
            const check = simulate(actions);
            if (check.blocked) return { fleet, issue: check.rows.find((row) => row.error).text };
            return { fleet, actions };
        } catch (err) {
            return { fleet, issue: esc(err.message) };
        }
    }
    function transferPage() {
        if (tx.owner == null)
            return (
                '<div class="heading"><h1>Transfers</h1><p>Select two managed bots for fleet transfers.</p></div>' +
                (tx.owner != null ? '' : '')
            );
        const p = planTransfers();
        return transferView(tx, p.fleet, {
            B,
            I,
            select,
            img,
            N,
            esc,
            fmt,
            short,
            used,
            stamp,
            baseId,
            issue: p.issue,
            count: p.actions?.length,
            staged: q.length, dirty, drafts:workspaceState.drafts, draftKey:workspaceState.last, persisted, selectedCount:selection().length,
        });
    }
    function transferAction([key, x, y]) {
        const i = Number(x);
        if (key === 'discard') {
            dialog('Discard this draft?', '<p>Other drafts and staged actions will stay in place.</p>' +
                '<button id="discard-offer" class="danger">Discard draft</button>');
            $('#discard-offer').onclick = () => {
                modal.close();
                const context = {mode:tx.mode,owner:tx.owner};
                delete workspaceState.drafts[workspaceState.last];
                openTransfers(context);
                render();
            };
            return;
        }
        if (key === 'unselect') tx.chooseRecipient = true;
        if (key === 'use') {
            const selected = selection();
            const group = groupParticipants(fleet, selected);
            if (!group) return dialog('Selection unavailable', '<p>Choose managed accounts in the roster.</p>');
            if (tx.mode!==2&&selected.includes(names[tx.owner])) tx.owner = group.owner;
            tx.selected = fleet.flatMap((f,i) => i !== tx.owner && selected.includes(f.name) ? [i] : []);
            tx.edited = true;
            return render(true);
        }
        if(key==='advanced'){
            const offer=tx,name=names[tx.owner],draft={action:'trade',manualRecipient:true,items:tx.cart.map(([k,quantity])=>({item:String(k),label:items[k]?.name,quantity,noted:false}))};
            if(!draft.items.length)return;
            host.close();
            compose(name,draft,command=>{queueMicrotask(()=>{void addStep(name,command).then(added=>{if(added){finishDraft(offer);remember();}})})});
            return;
        }
        if (key === 'review') {
            const p = planTransfers();
            if (p.issue) return render(true);
            return review({title:tx.mode===2?'collection':'trade', actions:p.actions, draft:tx});
        }
        if (key === 'mode' && ![0,2].includes(i)) return;
        if (key === 'mode') {
            const previous = tx;
            const mode = i || workspaceState.direct || 0;
            const fresh = !dirty(workspaceState.drafts[mode]);
            openTransfers({mode});
            if (fresh) tx.delivery = !!previous.delivery;
            if (fresh && i && !previous.mode && previous.cart.length === 1) {
                const [[item, quantity]] = previous.cart;
                Object.assign(tx, {owner:previous.owner, key:item, amount:quantity, reserve:item === 995 ? 20000 : 1});
            }
        }
        if (key === 'delivery') {
            tx.delivery = !tx.delivery;
            tx.edited = true;
            render(true);
            $('[data-a="tx:delivery"]')?.focus({preventScroll:true});
            return;
        }
        if (['source','destination','swap','apply','split','each'].includes(key)) tx.edited = true;
        if (key === 'source' && tx.source !== x) {
            tx.source = x;
            tx.cart = [];
            tx.search = '';
        }
        if (key === 'destination') tx.destination = x;
        if(key==='key'){tx.key=i;tx.goals={};tx.reserve=i===995?20000:1;tx.edited=true;}
        if (key === 'pick') {
            const row = tx.cart.find(([k]) => k === i);
            if (row) row[1] = (row[1] || 0) + 1;
            else tx.cart.push([i, 1]);
        }
        if (key === 'amount') tx.cart.find(([k]) => k === i)[1] = Number(y);
        if (key === 'remove') tx.cart = tx.cart.filter(([k]) => k !== i);
        if (key === 'swap') {
            [tx.owner, tx.partner] = [tx.partner, tx.owner];
            [tx.source, tx.destination] = [tx.destination, tx.source];
            tx.cart = [];
            tx.search = '';
            tx.selected = tx.selected.filter((j) => j !== tx.owner);
        }
        if (key === 'apply') tx.goals = {};
        if (key === 'all') tx.selected = fleet.flatMap((f, j) => (j !== tx.owner && f.managed ? [j] : []));
        if (key === 'none') tx.selected = [];
        if ((key === 'split' || key === 'each') && tx.split !== (key === 'split')) {
            const n = Math.max(1, tx.selected.length);
            tx.split = key === 'split';
            tx.amount = tx.split ? tx.amount * n : Math.floor(tx.amount / n);
        }
        render(true);
    }
    // Number inputs have no selectionStart. Keep the actual editor mounted so
    // the browser retains the caret, selection and undo history while typing.
    function refreshAround(field, html) {
        const next = document.createElement('template');
        next.innerHTML = html;
        let updated = next.content.getElementById(field.id);
        const path = [];
        for (; field !== app; field = field.parentNode, updated = updated.parentNode) {
            if (!updated || updated.nodeName !== field.nodeName || updated.id !== field.id) return false;
            path.push([field, updated]);
        }
        if (updated !== next.content) return false;
        for (const [current, replacement] of path) {
            const siblings = [...replacement.parentNode.childNodes];
            const index = siblings.indexOf(replacement);
            while (current.previousSibling) current.previousSibling.remove();
            while (current.nextSibling) current.nextSibling.remove();
            current.before(...siblings.slice(0, index));
            current.after(...siblings.slice(index + 1));
        }
        return true;
    }
    function render(keep = false, field) {
        remember();
        countChanged(q.length);
        let pos = keep ? ['bankBody', 'stockList', 'tx-grid'].map((s) => $('#' + s)?.scrollTop || 0) : [];
        const html =
            top() +
            '<main>' +
            (!caps.canUseItemCommands ? '<p class="warn">Update the bot runtime for gear and backpack actions.</p>' : '') +
            (page === 'items' ? '<div class="empty">Choose items in the roster to issue commands.</div>' : page === 'stock' ? stockPage() : page === 'transfers' ? transferPage() : logPage()) +
            '</main>' +
            '';
        if (field?.type !== 'number' || root.activeElement !== field || !refreshAround(field, html))
            app.innerHTML = html;
        paintArt(app);
        if (keep)
            ['bankBody', 'stockList', 'tx-grid'].forEach((s, i) => {
                if ($('#' + s)) $('#' + s).scrollTop = pos[i];
            });
    }
    function ensureStock() {
        let avail = ids.filter(
            (k) => fleet.some((f) => (!comparing || comparing.includes(f.name)) && (amt(f, k, 'bank') + amt(f, k, 'pack') + amt(f, k, 'gear'))) && matches(k, stockText),
        );
        if (!avail.includes(id)) id = avail[0] ?? null;
        if (id != null) chooseStock(id);
    }
    function chooseStock(k) {
        id = k;
    }
    // Check each account independently of any saved tray.
    function bankSelection({selection, source = 'pack', query = '', item:chosen, quantity=1}) {
        batchContext={selection,source,query,item:chosen,quantity};
        const group = names.map((name,i) => selection.includes(name) ? i : -1).filter(i => i >= 0);
        dialog('Bank · ' + group.length + (group.length === 1 ? ' account' : ' accounts'),
            '<label>Action<select id="batch-direction"><option value="pack">Deposit from backpack</option>' +
            '<option value="bank">Withdraw from bank</option></select></label>' +
            '<label>Search<input type="search" id="batch-search"></label><label>Item<select id="batch-item"></select></label>' +
            '<div id="batch-grid" class="tx-stock-grid"></div>'+
            '<label>Quantity per bot<input id="batch-count" type="number" min="1" max="2147483646" value="1"></label>'+
            '<div id="batch-amounts" class="flex wrap gap"></div>'+
            '<div id="batch-checks" aria-live="polite"></div><button id="batch-stage" class="main">Review</button>');
        const direction = $('#batch-direction'), filter = $('#batch-search'), choice = $('#batch-item');
        const count = $('#batch-count'), submit = $('#batch-stage');
        direction.value = source;
        filter.value = query;count.value=String(quantity);
        let all=quantity==='all';if(all)count.value='1';
        function check() {
            const k = Number(choice.value);
            const checks = $('#batch-checks');
            const actions = [];
            const selectedGrid=$('#batch-grid');selectedGrid.querySelectorAll('button').forEach(b=>{
                b.classList.toggle('active',Number(b.dataset.key)===k);
                b.setAttribute('aria-pressed',String(Number(b.dataset.key)===k));
            });
            checks.replaceChildren();
            for (const i of group) {
                const available = amt(fleet[i],k,direction.value);
                const n=all?available:count.valueAsNumber;
                const a = { ...action(direction.value === 'pack' ? 'Deposit' : 'Withdraw', k, n, direction.value), b:i };
                let problem = !choice.value ? 'Choose an item' : !fleet[i].live ? 'Missing backpack reading' :
                    direction.value === 'bank' && !fleet[i].known ? 'Missing bank reading' :
                    !Number.isSafeInteger(n)||n<1?'No valid quantity':n > available ? 'Insufficient stock' : '';
                if (!problem) {
                    const result = simulate([a]);
                    if (result.blocked) problem = result.rows.at(-1).text;
                }
                const line = document.createElement('p');
                line.textContent = names[i] + ' · ' + fmt(available) + ' available · ' + (problem ? 'Skip – ' + problem : 'Ready');
                checks.append(line);
                if (!problem) actions.push(a);
            }
            const max=Math.max(0,...group.map(i=>amt(fleet[i],k,direction.value)));
            const presets=[1,5,10,50].filter(n=>n<=max).concat(max?['all']:[]);
            $('#batch-amounts').replaceChildren(...presets.map(n=>{
                const b=document.createElement('button');b.textContent=n==='all'?'All per bot':String(n);
                b.setAttribute('aria-pressed',String(n==='all'?all:!all&&n===count.valueAsNumber));
                b.onclick=()=>{all=n==='all';count.disabled=all;if(!all)count.value=String(n);check();};return b;
            }));
            count.disabled=all;
            submit.disabled = !actions.length;
            submit.textContent = 'Review ' + actions.length + ' of ' + group.length + ' accounts';
            submit.onclick = () => {batchContext={selection,source:direction.value,query:filter.value,item:k,quantity:all?'all':count.valueAsNumber};review({title:'banking', actions})};
        }
        function options() {
            const matching = ids.filter(k => matches(k,filter.value) && group.some(i => amt(fleet[i],k,direction.value)));
            choice.replaceChildren(...matching.map(k => new Option(items[k].name, String(k))));
            const grid=$('#batch-grid');
            grid.innerHTML=matching.map(k=>'<button class="tx-stock-cell" data-key="'+k+'">'+img(k,28)+'<span>'+N(k)+'</span><small>'+fmt(group.reduce((n,i)=>n+amt(fleet[i],k,direction.value),0))+'</small></button>').join('');
            paintArt(grid);
            for(const b of grid.querySelectorAll('button'))b.onclick=()=>{choice.value=b.dataset.key;check()};
            if (!matching.length) choice.add(new Option('No matching items', ''));
            check();
        }
        direction.onchange = filter.oninput = options;
        count.oninput = ()=>{all=false;check()};choice.onchange=check;
        options();if(chosen!=null){choice.value=String(chosen);check();}
    }

    function bulk(except = false) {
        let keys = Object.keys(fleet[bot].pack)
            .map(Number)
            .filter((k) => fleet[bot].pack[k] && (!marks.length || marks.includes(k) !== except));
        pending = keys.map((k) => action('Deposit', k, fleet[bot].pack[k], 'pack'));
        dialog(
            'Deposit · ' + names[bot],
            pending.map((a) => '<div class="flex">' + img(a.k, 24) + describe(a) + '</div>').join('') +
                (marks.length
                    ? B(
                          except ? 'bulk' : 'except',
                          except ? 'Deposit selected instead' : 'Deposit all except selected',
                          'plain',
                      )
                    : '') +
                B('applypreset', 'Stage deposits', 'main', !pending.length),
        );
    }
    function pick(s, k, mark = false) {
        if ((multi || mark) && s === 'pack') {
            marks = marks.includes(k) ? marks.filter((x) => x !== k) : [...marks, k];
            multi = !!marks.length;
            part = 'pack';
            render(true);
            return;
        }
        src = s;
        id = k;
        qty = 1;
        part = 'item';
        render(true);
        if (matchMedia('(max-width:700px)').matches) $('.inspector').scrollIntoView({ block: 'nearest' });
    }
    function stageKind(kind) {
        if (src === 'gear') qty = fleet[bot].worn[id] || 1;
        stage([action(kind, id, kind === 'Eat' || (kind === 'Equip' && !stack(id)) ? 1 : qty)]);
    }
    function menu(s, k) {
        src = s;
        id = k;
        qty = 1;
        render(true);
        let kinds = s === 'pack' ? ['Deposit'] : s === 'gear' ? ['Unequip', 'Deposit'] : ['Withdraw'];
        if (place(k) && s !== 'gear' && canWear(k)) kinds.push('Equip');
        if (fleet[bot].edible.includes(k) && s === 'pack') kinds.push('Eat');
        dialog(
            N(k),
            '<small>Stage one item or inspect it to choose a quantity.</small>' +
                kinds.map((t) => B('stage:' + t, t + ' 1')).join('') +
                B('inspect', 'Inspect item', 'main') +
                B('find', 'Find across fleet'),
        );
    }
    function handle(v, e) {
        let [a, x, y] = v.split(':'),
            i = +x,
            j = +y;
        if (sending) return;
        if (a === 'tx') return transferAction(v.split(':').slice(1));
        if (a === 'close') return closeReview();

        if (a === 'pick' && x === 'pack') selectedSlot = Number(e.target.closest('[data-a]').dataset.slot);
        if (a === 'now') return confirmImmediate(x);
        if (a === 'execute') return runImmediate();
        if (a === 'add') return addMenu();
        if (a === 'bank-options') {
            const row=q[i];return editCustom(custom({action:row.kind.toLowerCase(),items:[{item:String(row.k),label:items[row.k].name,quantity:row.n,noted:false}]},row.b),i);
        }
        if (a === 'revise') {
            const row = (standalone?.actions ?? q)[i];
            return editCustom(row,i,standalone);
        }
        if (a === 'supply' || (x === 'trade' && (a === 'options' || a === 'compose'))) {
            const owner = a === 'supply' ? i : modal.open && $('#sender') ? +$('#sender').value : bot;
            modal.close();
            openTransfers({owner, ...(a !== 'compose' && {item:id, source:a === 'supply' ? y : src, quantity:a === 'supply' ? 1 : qty})});
            host.scrollTo(0, 0);
            return render();
        }
        if (a === 'compose' || a === 'options') {
            const row = a === 'options' ? { label: items[id].name, item: String(id), quantity: qty, noted: false } : { item: '' };
            return editStep({ action: x, items: [row] }, modal.open && $('#sender') ? +$('#sender').value : bot);
        }
        if (a === 'exit') return host.close();
        if (a === 'timeline') {
            host.close();
            return timeline();
        }
        if (a === 'history') {
            host.close();
            return activity(accountLog === -1 ? names[bot] : names[accountLog]);
        }
        if (a === 'past') {host.close();return activity(names[i]);}
        if (a === 'inspect-order') {host.close();return inspect(names[i]);}
        if (a === 'refresh') return load(null, null, true);
        if (a === 'visit') return stage([action('Visit bank', null, 1)]);
        if (a === 'page') {
            clearTimeout(timer);
            $('#toast').textContent = '';
            if (x === page) return;
            if (x === 'map' || x === 'fleet') { host.close(); return navigate(x, names[page === 'transfers' ? tx.owner : bot]); }
            if (x === 'stock') openStock();
            else if (x === 'transfers') openTransfers({owner:bot, mode:0});
            else if (x === 'items') switchBot(bot);
            else page = 'log';
            multi = false;
            accountLog = -1;
            host.scrollTo(0, 0);
            return render();
        }
        if (a === 'inspect-stock') {
            const f = fleet[i];
            const view = y || (f.bank[id] ? 'bank' : f.pack[id] ? 'inventory' : f.worn[id] ? 'equipment' : 'bank');
            host.close();
            return navigate('inspect', f.name, view, id);
        }
        if (a === 'bot' || a === 'locate') {
            host.scrollTo(0, 0);
            let k = id;
            multi = false;
            switchBot(i);
            if (a === 'locate' && k != null) {
                id = k;
                src = fleet[i].bank[k] ? 'bank' : fleet[i].pack[k] ? 'pack' : amt(fleet[i], k, 'gear') ? 'gear' : 'bank';
                tab = src === 'gear' ? 'gear' : 'pack';
                part = src === 'bank' ? 'bank' : 'pack';
                if (!amt(fleet[i], k, src)) id = null;
                else if (src === 'bank') term = N(k);
            }
            return render();
        }
        if (a === 'tab') {
            tab = x;
            marks = [];
            multi = false;
            if (src !== 'bank') {
                id = null;
                src = tab;
            }
        }
        if (a === 'part') part = x;
        if (a === 'pick') return pick(x, j, e.shiftKey);
        if (a === 'inspect') {
            modal.close();
            part = 'item';
        }
        if (a === 'multi') {
            if (marks.length || multi) {
                marks = [];
                multi = false;
            } else {
                multi = true;
                notify('Choose backpack items, then use Deposit.');
            }
        }
        if (a === 'bulk' || a === 'except') return bulk(a === 'except');
        if (a === 'list') list = !list;
        if (a === 'starfilter') cat = cat === '★ Favorites' ? 'All' : '★ Favorites';
        if (a === 'fav') {
            stars = stars.includes(id) ? stars.filter((k) => k !== id) : [...stars, id];
            persist('stars', stars);
        }
        if (a === 'clearsearch') {
            workspaceState.banks[bot] = term = '';
            cat = 'All';
        }
        if (a === 'amount') {
            if (x === 'qty') qty = j;

        }
        if (a === 'stage') return stageKind(x);
        if (a === 'drop')
            return dialog(
                'Drop ' + fmt(qty) + ' × ' + N(id) + '?',
                '<p>This removes the items from ' +
                    names[bot] +
                    '’s backpack. They will not go to the bank.</p>' +
                    B('stage:Drop', 'Stage drop', 'danger'),
            );
        if (a === 'find') {
            modal.close();
            page = 'stock';
            stockText = '';
            host.scrollTo(0, 0);
            return render();
        }
        if (a === 'everyone') { comparing = undefined; ensureStock(); }
        if (a === 'stockitem') chooseStock(i);
        if (a === 'clearstock') {
            stockText = '';
            ensureStock();
        }
        if (a === 'loadouts') return loadouts();
        if (a === 'preset') return compare(i);
        if (a === 'applypreset') {if(focusedView==='action')return review({title:'loadout · '+esc(names[bot]),actions:pending});return stage(pending);}
        if (a === 'delete-layout') {
            layouts.splice(i, 1);
            persist('layouts', layouts.slice(presets.length));
            return loadouts();
        }
        if (a === 'savepreset')
            return dialog(
                'Save current loadout',
                '<small>Saved on this browser for all bots.</small><label class="stack">Name<input id="presetName" maxlength="36" placeholder="My loadout"></label>' +
                    B('save', 'Save loadout', 'main'),
            );
        if (a === 'save') {
            let name = $('#presetName').value.trim();
            if (!name) return $('#presetName').focus();
            let f = fleet[bot];
            layouts.push({ name, pack: { ...f.pack }, gear: { ...f.gear }, worn: { ...f.worn } });
            persist('layouts', layouts.slice(presets.length));
            return loadouts();
        }
        if (a === 'undo') {
            q.pop();
            notify('Last staged action removed');
        }
        if (a === 'remaining') return review(standalone);
        if (a === 'clear' && standalone) return closeReview();
        if (a === 'stage-review' && standalone) return stageReview();
        if (a === 'review') return review();
        if (a === 'run') return complete();
        if (a === 'run-now') return complete(true);
        if (a === 'edit') {
            edit = i;
            return dialog(
                'Change quantity',
                '<p>' +
                    who(q[i]) +
                    ' · ' +
                    N(q[i].k) +
                    '</p><input id="editQty" aria-label="Quantity" type="number" min="1" required value="' +
                    q[i].n +
                    '">' +
                    B('update', 'Update', 'main'),
            );
        }
        if (a === 'update') {
            if (!$('#editQty').reportValidity()) return;
            q[edit].n = +$('#editQty').value;
            render(true);
            return review();
        }
        if (['remove', 'up', 'down', 'clear'].includes(a)) {
            if (a === 'clear') q = [];
            else if (a === 'remove') q.splice(i, 1);
            else q.splice(i + (a === 'up' ? -1 : 1), 0, q.splice(i, 1)[0]);
            render(true);
            if (!q.length) return closeReview();
            return review();
        }
        if (src === 'bank' && page === 'items' && !bankIds(fleet[bot]).includes(id)) id = null;
        render(true);
    }
    root.addEventListener('click', (e) => {
        let b = e.target.closest('[data-a]');
        if (b && !b.disabled) handle(b.dataset.a, e);
    });
    root.addEventListener('keydown', e => {
        const current = e.target.closest('[data-slot]');
        if (!current || e.altKey || e.ctrlKey || e.metaKey) return;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 4, ArrowUp: -4 }[e.key];
        if (!step) return;
        e.preventDefault();
        const from = Number(current.dataset.slot);
        for (let j = from + step; j >= 0 && j < 28; j += step) {
            if (Math.abs(step) === 1 && Math.floor(j / 4) !== Math.floor(from / 4)) break;
            const next = $('[data-slot="' + j + '"]');
            if (next) return next.focus();
        }
    });
    root.addEventListener('input', (e) => {
        let { id: key, value, selectionStart } = e.target;
        if (key.startsWith('tx-')) {
            const name=key.slice(3), n=e.target.valueAsNumber;
            if (!['search','item-filter'].includes(name)) tx.edited = true;
            if (name==='search') tx.search=value;
            else if(name==='item-filter')tx.itemFilter=value;
            else if (name.startsWith('qty-')) tx.cart.find(([k])=>k===+name.slice(4))[1]=n;
            else if (name.startsWith('goal-')) tx.goals[+name.slice(5)]=n;
            else if (['amount','target','reserve'].includes(name)) tx[name]=n;
            else return;
            render(true, e.target);
            const field=$('#'+key);
            field.focus({preventScroll:true});
            if (selectionStart!=null) field.setSelectionRange(selectionStart,selectionStart);
            return;
        }
        if (!['bagTerm', 'term', 'stockText', 'qty'].includes(key)) return;
        if (key === 'bagTerm') bagTerm = value;
        if (key === 'term') {
            // Fleet stock applies a temporary filter. Only persist deliberate searches.
            workspaceState.banks[bot] = term = value;
            if (src === 'bank' && !bankIds(fleet[bot]).includes(id)) id = null;
        }
        if (key === 'stockText') {
            stockText = value;
            ensureStock();
        }
        if (key === 'qty') qty = Number(value);
        render(key === 'qty', e.target);
        let el = $('#' + key);
        if (el) {
            el.focus({ preventScroll: true });
            if (selectionStart != null) el.setSelectionRange(selectionStart, selectionStart);
        }
    });
    root.addEventListener('change', (e) => {
        let el = e.target,
            v = el.value;
        if (el.dataset.recipient != null && el.checked) {
            const i = Number(el.dataset.recipient);
            if (i === tx.owner || !(fleet[i]?.managed || tx.delivery && fleet[i]?.manual)) return;
            Object.assign(tx, { partner:i, chooseRecipient:false, edited:true });
            render(true);
            $('[data-recipient="' + i + '"]')?.focus({preventScroll:true});
            return;
        }
        if (el.dataset.worker!=null) {
            const i=+el.dataset.worker;
            tx.selected=el.checked?[...tx.selected,i]:tx.selected.filter(j=>j!==i);
            return render(true);
        }
        if (el.id.startsWith('tx-') && el.tagName==='SELECT') {
            const key=el.id.slice(3);
            if (key==='draft') { openTransfers({mode:v}); return render(true); }
            tx.edited = true;
            if (+v >= 0) tx[key]=+v;
            if (key==='key') { tx.goals={};tx.reserve=tx.key===995?20000:1; }
            if (key==='owner') {
                tx.cart=[];tx.search='';
                tx.selected=tx.selected.filter(i=>i!==tx.owner);
                if (tx.owner===tx.partner) tx.partner=fleet.findIndex((f,i)=>f.managed&&i!==tx.owner);
            }
            return render(true);
        }
        if (el.id === 'bot') return handle('bot:' + v, e);
        if (el.id === 'cat') {
            cat = v;
            if (src === 'bank' && !bankIds(fleet[bot]).includes(id)) id = null;
        } else if (el.id === 'sort') sort = v;
        else if (el.id === 'logfilter') accountLog = +v;
        else return;
        render(true);
    });
    root.addEventListener('dragstart',e=>{
        const cell=e.target.closest('.tx-cell');
        if (!cell) return;
        draggedTransfer=+cell.dataset.a.split(':')[2];
        e.dataTransfer.setData('text/plain',N(draggedTransfer));
    });
    root.addEventListener('dragover',e=>{
        if (draggedTransfer!=null && e.target.closest('.tx-offer')) e.preventDefault();
    });
    root.addEventListener('drop',e=>{
        if (draggedTransfer==null || !e.target.closest('.tx-offer')) return;
        e.preventDefault();
        transferAction(['pick',draggedTransfer]);
        draggedTransfer=null;
    });
    root.addEventListener('dragend',()=>{draggedTransfer=null;});
    let drag, hold;
    const cellAt = (e) => e.target.closest('.slot[data-a]');
    root.addEventListener('contextmenu', (e) => {
        let c = cellAt(e);
        if (!c) return;
        e.preventDefault();
        let [, s, k] = c.dataset.a.split(':');
        menu(s, +k);
    });
    root.addEventListener('dragstart', (e) => {
        let c = cellAt(e);
        if (!c) return;
        let [, s, k] = c.dataset.a.split(':');
        drag = { s, k: +k };
        e.dataTransfer.setData('text/plain', N(k));
    });
    root.addEventListener('dragover', (e) => {
        let t = e.target.closest('[data-drop]');
        if (t && drag && t.dataset.drop !== drag.s) {
            e.preventDefault();
            t.classList.add('dropzone');
        }
    });
    root.addEventListener('dragleave', (e) => {
        let t = e.target.closest('[data-drop]');
        if (t && !t.contains(e.relatedTarget)) t.classList.remove('dropzone');
    });
    root.addEventListener('dragend', () => {
        drag = null;
        root.querySelectorAll('.dropzone').forEach((el) => el.classList.remove('dropzone'));
    });
    root.addEventListener('drop', (e) => {
        let z = e.target.closest('[data-drop]')?.dataset.drop;
        if (!drag || !z) return;
        e.preventDefault();
        let { k, s } = drag;
        if (z === s) return;
        if (z === 'gear' && !place(k)) return notify('That item cannot be worn.');
        stage([
            action(
                z === 'bank' ? 'Deposit' : z === 'gear' ? 'Equip' : s === 'gear' ? 'Unequip' : 'Withdraw',
                k,
                s === 'gear' ? fleet[bot].worn[k] : z === 'gear' && stack(k) && s === 'pack' ? fleet[bot].pack[k] : 1,
                s,
            ),
        ]);
    });
    root.addEventListener('pointerdown', (e) => {
        let c = cellAt(e);
        if (!c || e.pointerType !== 'touch') return;
        let [, s, k] = c.dataset.a.split(':');
        hold = setTimeout(() => menu(s, +k), 550);
    });
    for (let ev of ['pointermove', 'pointerup', 'pointercancel']) root.addEventListener(ev, () => clearTimeout(hold));

    host.addEventListener('cancel', (e) => {
        if (sending) e.preventDefault();
        else if(modal.open){e.preventDefault();closeReview();}
    });
    host.addEventListener('close', () => {
        if (host.open) return;
        host.classList.remove('bank-overlay','item-compact','item-review');
        app.hidden = false;
        standalone=undefined;
        version++;
        modal.close();
        clearTimeout(timer);
        $('#toast').textContent = '';
        app.replaceChildren();
        if(origin&&!document.querySelector('dialog[open]')){
            origin.root.querySelector('[data-act="'+CSS.escape(origin.act)+'"]')?.focus({preventScroll:true});
        }
        origin=undefined;
    });
    let activeAccounts = '';
    function sync(records) {
        const key = names.filter(busy).join('|');
        const queueChanged = key !== activeAccounts;
        activeAccounts = key;
        let changed = false,
            finished = false;
        for (const entry of history) {
            const record = records.get(names[entry.b]);
            if (!record || entry.command !== (record.sequence?.id ?? record.id) || entry.status === record.status) continue;
            entry.status = record.status;
            entry.message = record.message;
            changed = true;
            if (!busy(names[entry.b])) finished = true;
        }
        if (!host.open || sending || modal.open) return;
        if ((changed || queueChanged) && page === 'log') render(true);
        const monitor = app.querySelector('[data-a="inspect-order:' + bot + '"]');
        if (page === 'items' && monitor) monitor.hidden = !busy(names[bot]);
        if (finished) void load(null, null, true);
    }
    function clear() {
        version++;
        workspaceState = tx = undefined;
        try { sessionStorage.removeItem(storageKey); } catch {}
        try { localStorage.removeItem(storageKey); } catch {}
        draftCount(0);
        host.close();
        q = [];
        history = [];
        fleet = [];
        items = {};
        names = [];
        countChanged(0);
    }
    async function addStep(name, step) {
        if (!await load(name,'tray')) return;
        if (names[bot] !== name) return notify('Account unavailable. Choose another bot.');
        try {
            stage([custom(step, bot)]);
            review();
            return true;
        } catch (error) { notify(error.message); }
    }
    function receipts() {
        return history.map(a => ({
            names:a.step?.transfer?.reserve != null ? [a.step.partner, names[a.b]] :
                [names[a.b], ...(a.to || []).map(i => names[i]), ...(a.step?.manualRecipient ? [a.step.partner] : [])],
            exact:true, item:a.k ?? a.step?.items?.[0]?.item,
            at:a.at, status:a.status, id:a.command, kind:a.step?.action || a.kind.toLowerCase(),
            label:a.step ? describeStep(names[a.b], a.step) : a.kind + (a.k != null ? ' · ' + fmt(a.n) + ' × ' + (items[a.k]?.name || a.k) : '')
        }));
    }
    return { draftBadge, paintItems, receipts, count:()=>q.length, open(name,view='tray',context={}){
        if(['pack','bank','gear'].includes(view)){
            navigate('inspect',name,{pack:'inventory',bank:'bank',gear:'equipment'}[view],context.focusItem);return;
        }
        return load(name,view,false,context);
    }, sync, clear, addStep };
}
