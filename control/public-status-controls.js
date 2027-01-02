import { monitorTerminal } from './dashboard-terminal';
import { castleMonitor } from '../castle-wars/monitor';
import { createRoster } from './dashboard-roster-view';
import { progress } from './dashboard-roster-plan';
import { createGoalDetail } from './dashboard-goal-detail';
import { compactGoals, explainGoals } from './dashboard-goal-work';
import { activeAction, sharedPrerequisites, planMilestones, queueChildren } from './dashboard-plan-stages';
import { createPlanReadings } from './dashboard-plan-readings';
import { cycleLabel, progressLines } from './dashboard-progress';
import { fleetSkillIcon, fleetActionIcon } from './dashboard-fleet-icons';
import { createItemDesk } from './dashboard-item-desk';
import { createLocationResolver } from '../sdk/location-resolver';

(() => {
    const controlsScript = document.currentScript;
    const refreshMs = Number(controlsScript.dataset.refresh) * 1000;
    const diagnosticClock = new Intl.DateTimeFormat('en-US', {
        timeZone: controlsScript.dataset.timeZone,
        year: 'numeric', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
    });
    const dialog = document.querySelector('[aria-labelledby="activity-title"]');
    const form = dialog.querySelector('form');
    const account = document.querySelector('#dashboard-account');
    const signIn = document.querySelector('#dashboard-sign-in');
    const signInForm = signIn.querySelector('form');
    const password = signInForm.querySelector('#dashboard-password');
    const signInMessage = signInForm.querySelector('[role="status"]');
    const signInSubmit = signInForm.querySelector('[type="submit"]');
    const title = form.querySelector('h2');
    const message = form.querySelector('[role="status"]');
    const submit = form.querySelector('button[type="submit"]');
    const close = form.querySelector('#activity-close');
    let refresh;
    let fleetRefresh;
    let requestedSnapshot;
    let selected;
    let signedIn = false;
    let configured = true;
    let pendingButton;
    let setupCode = /^#setup=([a-f0-9]{64})$/.exec(window.location.hash)?.[1];
    if (setupCode) history.replaceState(null, '', window.location.pathname + window.location.search);

    const { rows: initialRoster, skills, questCatalog, miningLocations } = JSON.parse(document.querySelector('#fleet-roster').textContent);
    let roster = initialRoster;
    const tabs = [...document.querySelectorAll('#fleet-tab, #stats-tab, #quests-tab')];
    const search = document.querySelector('#search');
    const filterFields = [search];
    const monitorButton = document.querySelector('#monitor-open');
    const monitorDialog = document.querySelector('#monitor-dialog');
    const updatesButton = document.querySelector('#updates-open');
    const updatesDialog = document.querySelector('#updates-dialog');
    const runtimeDialog = document.querySelector('#runtime-dialog');
    const updatesCount = document.querySelector('#updates-count');
    const updatesSummary = document.querySelector('#updates-summary');
    const updatesStatus = document.querySelector('#updates-status');
    const updatesAll = document.querySelector('#updates-all');
    const updatesList = document.querySelector('#updates-list');
    const workerRestart = document.querySelector('#worker-restart');
    const workerRestartButtons = [...workerRestart.querySelectorAll('[data-restart-target]')];
    const workerRestartStatus = document.querySelector('#worker-restart-status');
    const auto = document.querySelector('#auto');
    const banks = document.querySelector('#banks');
    const banksDialog = document.querySelector('#banks-dialog');
    const banksPanel = document.querySelector('#banks-panel');
    const banksStatus = document.querySelector('#banks-status');
    const bankTitle = document.querySelector('#bank-title');
    let banksOverviewVersion = 0;
    const skillStatsDialog = document.querySelector('#skill-stats-dialog');
    const skillStatsTitle = document.querySelector('#skill-stats-title');
    const skillStatsStatus = document.querySelector('#skill-stats-status');
    const skillStatsGrid = document.querySelector('#skill-stats-grid');
    const skillStatsTotal = document.querySelector('#skill-stats-total');
    let skillStatsVersion = 0;
    const commandDialog = document.querySelector('#action-editor');
    const fleetPanel = document.querySelector('#fleet-panel');
    const refreshStatus = document.querySelector('#fleet-refresh-status');
    let cards = [...fleetPanel.querySelectorAll('[data-bot-row]')];
    let groupElements = [...fleetPanel.querySelectorAll('[data-group]')];
    const fleetEmpty = document.querySelector('#fleet-empty');
    const num = new Intl.NumberFormat('en-US');
    const escape = value => String(value).replace(/[&<>"']/g, character => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
    ));
    const number = value => Number.isFinite(value) ? num.format(value) : '—';
    const table = (headers, rows, label) => `<div class="table-wrap" tabindex="0" aria-label="${label}">
      <table><thead><tr>${headers.map(header => `<th scope="col">${header}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row => '<tr>' + `<th scope="row">${row[0]}</th>` +
        row.slice(1).map(cell => `<td>${cell}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
    const skillTotal = snapshot => snapshot && skills.every(([name]) => Number.isFinite(snapshot.levels[name]) ||
        (name === 'Slayer' && !Object.hasOwn(snapshot.levels, name)))
        ? Object.values(snapshot.levels).reduce((total, level) => total + level, 0) : null;
    let stats = new Map();
    let quests = {};
    let journals = {};
    let questsLoading = false;
    let questsError = '';
    const questMarks = {
        complete: { symbol: '✓', label: 'Complete' },
        'in-progress': { symbol: '▶', label: 'In progress' },
        'not-started': { symbol: '·', label: 'Not started' },
        unknown: { symbol: '—', label: 'Unreported' },
    };
    let dataError = '';
    let updating = false;
    let dataVersion = 0;
    let fleetDataReady = Promise.resolve();
    let sort = { key: 0, direction: 1 };
    let view = 'fleet-panel';
    let shownQuestColumns = 0;

    // Keep one live action surface per account. Switching views changes layout,
    // never ownership, control mode, or the command/plan state machines.
    const desk = document.querySelector('#desk-fleet');
    const deskRows = document.querySelector('#desk-rows');
    const deskDetail = document.querySelector('#desk-detail');
    const deskOrder = document.querySelector('#desk-order');
    const deskLayout = document.querySelector('#desk-layout');
    const deskBack = document.querySelector('#desk-back');
    const deskWide = window.matchMedia('(min-width: 1280px)');
    const deskMobile = window.matchMedia('(max-width: 950px)');
    const deskFilters = [...document.querySelectorAll('[data-status-filter]')];
    const questSearch = document.querySelector('#quest-search');
    const questScope = document.querySelector('#quest-scope');
    const skillPreset = document.querySelector('#skill-preset');
    let deskSelected, deskStatus = 'all', deskCards = false;
    let mapIndex;
    function readMapIndex() {
        return mapIndex ??= request('/bots/activity?view=travel-map').catch(error => {
            mapIndex = undefined;
            throw error;
        });
    }

    const mines = miningLocations.map(mine => ({ ...mine, level: 0 }));
    let bookmarks = [], mapLandmarks = [], bookmarkRevision = 0;
    let locations = createLocationResolver({ landmarks: mines });
    const descriptions = new Map();
    const deskPosition = card => roster.find(row => row.name === card.dataset.name)?.position;
    function refreshPlaces() {
        locations = createLocationResolver({ bookmarks, landmarks: [...mines, ...mapLandmarks] });
        descriptions.clear();
        if (view === 'fleet-panel') renderView();
    }
    function useBookmarks(next) {
        bookmarkRevision++;
        bookmarks = next;
        refreshPlaces();
    }
    async function loadPlaces() {
        const revision = bookmarkRevision;
        void readMapIndex().then(world => {
            if (!signedIn) return;
            // Larger labels identify towns and regions, not individual landmarks.
            mapLandmarks = world.labels.filter(label => label.size === 0).map(({ name, x, z }) => ({ name, x, z, level: 0 }));
            refreshPlaces();
        }).catch(() => {}); // Built-in places work without map sheets.
        const data = await request('/bots/activity?view=map-bookmarks').catch(() => null);
        if (signedIn && revision === bookmarkRevision && Array.isArray(data?.bookmarks)) useBookmarks(data.bookmarks);
    }
    function describe(tile) {
        const place = locations.resolve(tile);
        return place.kind === 'coordinates' ? place.coordinates : place.label + ' · ' + place.coordinates;
    }
    function showPosition(button, name) {
        const place = descriptions.get(name);
        const fallback = roster.find(row => row.name === name)?.rawLocation || 'Location unavailable';
        const label = place?.label ?? fallback;
        const detail = place && place.kind !== 'coordinates' ? place.coordinates : '';
        button.disabled = !place;
        const compact = button.classList.contains('desk-position') && place?.kind === 'nearby';
        setText(button.firstElementChild, compact ? 'Near ' + place.group : label);
        setText(button.lastElementChild, detail);
        button.title = place ? 'Locate ' + name + ' on map · ' + [label, detail].filter(Boolean).join(' · ') : fallback;
        button.setAttribute('aria-label', button.title);
    }

    // The overview uses exactly the same map sheets as the travel picker.
    // Load only sheets touching the small viewport and let the browser cache them.
    let miniRead;
    async function paintMini(card) {
        const name = card?.dataset.name;
        const position = card && deskPosition(card);
        const key = card && JSON.stringify([name, position, descriptions.get(name)?.label]);
        if (card && miniRead?.card === card && miniRead.key === key &&
            (position && miniRead.painted || Date.now() - miniRead.at < 15000)) return;
        miniRead?.abort();
        miniRead = undefined;
        if (!card || !signedIn) return;
        const button = card.querySelector('.desk-map');
        const canvas = button.querySelector('canvas');
        const label = button.querySelector('.mini-place span');
        const read = miniRead = Object.assign(new AbortController(), { card, key, at: Date.now() });
        const caption = (text, detail = text) => {
            setText(label, text);
            button.title = detail;
            button.setAttribute('aria-label', 'Locate ' + name + ' on fleet map · ' + detail);
        };
        button.hidden = false;
        button.classList.remove('located');
        caption('Reading map…');
        try {
            const [data, live] = await Promise.all([readMapIndex(), position ? null :
                request('/bots/activity?view=fleet-positions', undefined, read.signal).catch(() => null)]);
            if (read.signal.aborted) return;
            const p = position || live?.bots?.find(bot => bot.name === name)?.position;
            // A regional overview without a marker is useful even when no client has a live tile.
            const center = p ?? { x: 2900, z: 3420, level: 0 };
            const scale = p ? 6 : .5;
            const tiles = data.sheets.filter(s => s.level === center.level && s.size === (p ? 256 : 1024) &&
                s.x <= center.x + 360 / scale && s.x + s.size > center.x - 360 / scale &&
                s.z <= center.z + 114 / scale && s.z + s.size > center.z - 114 / scale);
            if (!tiles.length) throw Error('No map coverage');
            const buffer = document.createElement('canvas');
            buffer.width = canvas.width;
            buffer.height = canvas.height;
            const context = buffer.getContext('2d');
            await Promise.all(tiles.map(async s => {
                const response = await fetch('/bots/activity?view=travel-map&sheet=' + s.id, { signal: read.signal });
                if (!response.ok) throw Error('Map unavailable');
                const image = await createImageBitmap(await response.blob());
                if (!read.signal.aborted) context.drawImage(image, Math.round(360 + (s.x - center.x - .5) * scale),
                    Math.round(114 + (center.z + .5 - s.z - s.size) * scale), s.size * scale, s.size * scale);
                image.close();
            }));
            if (read.signal.aborted) return;
            const target = canvas.getContext('2d');
            target.clearRect(0, 0, canvas.width, canvas.height);
            target.drawImage(buffer, 0, 0);
            read.painted = true;
            button.classList.toggle('located', !!p);
            if (p) caption(locations.resolve(p).label, describe(p));
            else caption('Fleet map · Location unavailable');
        } catch {
            if (read.signal.aborted) return;
            canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
            caption(position ? describe(position) : 'Location unavailable · Open fleet map');
        }
    }

    const detailViews = {plan:'Plan', inventory:'Backpack', bank:'Bank', equipment:'Equipment'};
    let detailView = 'plan', detailRead, stockLookup;
    function deskState(card) {
        const {controlMode, status, planState} = card.dataset;
        if (controlMode !== 'managed') return 'control';
        if (commandIsActive(latestCommands.get(card.dataset.name))) return 'busy';
        if (planState === 'paused') return 'paused';
        if (planState === 'blocked' || status === 'attention') return 'attention';
        if (status === 'offline') return 'offline';
        if (planState === 'running' || card.querySelector('.card-task').dataset.managedRunning === 'true') return 'active';
        return 'idle';
    }
    function inspectView(next) {
        if (next === 'plan' && detailView !== next && signedIn && deskSelected) void planReadings.refresh(deskSelected).catch(() => {});
        detailView = next;
        detailRead?.abort();
        detailRead = undefined;
        renderDesk();
    }
    function stepIcon(meta, item = false) {
        const icon = node('span', '', 'step-icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = fleetSkillIcon(meta?.trains?.[0] || meta?.category) || '◆';
        if (item && meta?.bankStockIds?.length) icon.dataset.art = String(meta.bankStockIds[0]);
        return icon;
    }

    function showGoals(row, lines, account) {
        for (const goal of lines) {
            const line = node('span', '', account ? 'roster-goal' : 'step-goal');
            const info = [goal.label, goal.detail, goal.at && (goal.carriedAt ? 'Bank ' : 'Observed ') + labelTime(goal.at),
                goal.carriedAt && 'Backpack ' + labelTime(goal.carriedAt),
                goal.milestones?.join(' · ')].filter(Boolean).join(' · ');
            line.title = info;
            if (!account && goal.item) line.append(stepIcon({ bankStockIds:[goal.item] }, true));
            line.append(node('span', account ? goal.compact : goal.label));
            if (goal.percent) {
                const bar = node('progress');
                bar.max = goal.max;
                bar.value = goal.value;
                bar.setAttribute('aria-label', (account ? account + ' · ' : '') + goal.label);
                line.append(node('b', goal.percent), bar);
            }
            if (!account && goal.detail) line.append(node('small', goal.detail));
            if (!account && goal.milestones?.length > 1) {
                const log = node('details');
                log.append(node('summary', 'Completed milestones'));
                for (const text of goal.milestones) log.append(node('small', text));
                line.append(log);
            }
            row.append(line);
        }
    }

    function inspectItems(content, card, tab, reading) {
        const name = card.dataset.name;
        const source = { inventory:'pack', bank:'bank', equipment:'gear' }[tab];
        const bank = tab === 'bank';
        const snapshot = bank ? reading.bank : reading;
        if (!snapshot?.items || !bank && snapshot.availability !== 'live') {
            content.textContent = 'No current reading.';
            return;
        }
        const byId = new Map();
        for (const item of snapshot.items) {
            const prev = byId.get(item.id);
            byId.set(item.id, {...item, count:(prev?.count || 0) + item.count});
        }
        const summary = node('small', byId.size + (byId.size === 1 ? ' item type' : ' item types · A–Z') +
            (snapshot.at ? ' · Observed ' + labelTime(snapshot.at) : ''));
        const searchBox = node('input');
        searchBox.type = 'search';
        searchBox.placeholder = 'Search ' + detailViews[tab].toLowerCase();
        searchBox.setAttribute('aria-label', searchBox.placeholder);
        if (stockLookup?.name === name && stockLookup.tab === tab) {
            searchBox.value = stockLookup.query;
            stockLookup = undefined;
        }
        const list = node('div', '', 'inspection-items');
        const sorted = [...byId.values()].sort((a,b) => a.name.localeCompare(b.name));
        const canAct = !!card.querySelector('[data-command-bot]');
        const empty = node('small', byId.size ? 'No matching items.' : 'Empty');
        function draw() {
            const term = searchBox.value.trim().toLowerCase();
            const rows = [];
            for (const item of sorted) {
                if (term && !item.name.toLowerCase().includes(term) && String(item.id) !== term) continue;
                const row = node('div', '', 'inspect-item');
                const art = stepIcon({bankStockIds:[item.id]}, true);
                const lookup = planButton('', () => itemDesk.open(name,'stock',{item:item.id}), 'Find ' + item.name + ' across fleet');
                lookup.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
                row.append(art, node('span',item.name), node('b', number(item.count)), lookup);
                if (bank && canAct) row.append(planButton('⇄', () => itemDesk.open(name, 'trade',
                    {sender:name, item:item.id, source:'bank'}), 'Transfer ' + item.name));
                rows.push(row);
            }
            list.replaceChildren(...(rows.length ? rows : [empty]));
            if (list.isConnected && rows.length) itemDesk.paintItems(list);
        }
        searchBox.oninput = draw;
        content.append(summary,searchBox,list);
        draw();
        if (source === 'gear') content.append(planButton('Check bank', () => inspectView('bank')));
        else if (canAct && byId.size) content.append(planButton(bank ? 'Withdraw items' : 'Deposit items', () =>
            itemDesk.open(name, 'banking', {selection:[name], source, query:searchBox.value})));
    }

    function stageIcon(image) {
        if (typeof image === 'number') return stepIcon({ bankStockIds:[image] }, true);
        const glyph = stepIcon({ category:image });
        if (image === 'bank' || image === 'inventory') glyph.innerHTML = fleetActionIcon(image);
        return glyph;
    }

    const goalDetail = createGoalDetail({node,planButton,request,labelTime,mobile:deskMobile,openAudit,
        refresh(name) {
            if (showRoster()) {
                scheduleRoster();
                return;
            }
            if (!signedIn || detailView !== 'plan' || deskSelected !== name) return;
            const card = cards.find(c => c.dataset.name === name && c.classList.contains('inspected'));
            if (!card) return;
            detailRead?.abort();
            detailRead = undefined;
            void inspectCard(card);
        },
    });

    function stageChild(child,view,path) {
        const li = node('li', '', 'child-row');
        const body = node('span', '', 'child-title');
        if (child.stageNumber) {
            li.dataset.stageNumber = String(child.stageNumber);
            if (child.currentStage) li.setAttribute('aria-current','step');
            if (child.status === 'Planned') li.classList.add('stage-future');
        }
        body.append(node('strong', child.title));
        if (child.currentStage && child.stageNumber)
            body.append(node('small', 'Stage ' + child.stageNumber + ' of ' + child.stageCount, 'stage-position'));
        if (child.status && child.detail && !child.percent) body.append(node('small', child.detail, 'stage-position'));
        li.append(stageIcon(child.image), body);
        if (child.status) {
            const done = child.status === 'Complete';
            const status = node('span', '', 'badge-state' + (done ? ' done' : ''));
            const mark = node('span', done ? '✓' : '', 'child-state-mark');
            mark.setAttribute('aria-hidden', 'true');
            status.append(mark, child.status);
            li.append(status);
        }
        if (child.status === 'Running') li.classList.add('goal-running');
        if (child.status === 'Planned') li.classList.add('stage-future');
        goalDetail.attach(li,child,view,path);
        if (child.percent) showGoals(body, [child]);
        else if (!child.status) body.append(node('span', child.detail, 'step-goal'));
        if (child.children?.length) {
            const list = node('ul', '', 'breakdown');
            list.setAttribute('aria-label', child.title);
            for (const item of child.children) list.append(stageChild(item,view,path + '/' + (item.key || item.title)));
            li.classList.add('has-children');
            const details = node('details', '', 'child-details');
            details.open = view.open.has(path);
            const summary = node('summary', child.stageSummary || child.children.length + (child.children.length === 1 ? ' milestone' : ' milestones'));
            if (child.stageCount) {
                const track = node('span', '', 'stage-track');
                track.setAttribute('aria-hidden','true');
                for (const stage of child.children) {
                    if (!stage.stageNumber) continue;
                    track.append(node('i','',stage.currentStage ? 'current' :
                        stage.state === 'Completed' ? 'verified' : 'pending'));
                }
                summary.append(track);
            }
            details.append(summary,list);
            details.ontoggle = () => {
                if (!details.isConnected) return;
                if (details.open) view.open.add(path);
                else view.open.delete(path);
            };
            li.append(details);
        }
        return li;
    }

    // Keep disclosures across a background refresh, never across a different plan revision.
    const queueViews = new Map();
    let disclosureId = 0;
    function renderQueue(content, name, plan, stages, queued) {
        const key = JSON.stringify([plan.revision, plan.index]);
        const saved = queueViews.get(name);
        // Progression starts open one level deep. Keep manual choices separate
        // from the queued step editor, which still opens one step at a time.
        const view = saved?.key === key ? saved : { key, all:true, closed:new Set(), open:new Set() };
        view.name = name;
        view.run = plan.history?.[plan.index]?.cursor?.run;
        queueViews.set(name, view);
        let queuedEditor;
        const entries = [];
        const collapsible = entry => !entry.childActive && !['Running','Blocked','Paused'].includes(entry.state);
        function append(entry, group, index) {
            const forecast = group === 'forecast';
            const leaf = !entry.children.length && !entry.edit;
            const row = leaf ? node('div') : planButton('', () => {
                const open = list.hidden;
                if (forecast) {
                    if (open) view.closed.delete(entry.key);
                    else view.closed.add(entry.key);
                } else {
                    queuedEditor?.toggle(false);
                    queuedEditor = open ? entry : undefined;
                    view.editor = queuedEditor?.key;
                }
                entry.toggle(open);
            }, entry.title);
            row.className = 'plan-next';
            if (entry.state) row.dataset.milestone = entry.state;
            const details = node('span');
            details.append(node('strong', entry.title));
            if (entry.state && entry.state !== 'Completed') {
                const state = node('span', entry.state, 'milestone-status');
                details.append(state);
            }
            if (entry.lines || entry.label || entry.detail)
                showGoals(details, entry.lines?.map(({milestones,...line}) => entry.summary ? {...line,label:entry.summary} : line) || [entry.label ? entry : { label:entry.detail }]);
            const arrow = node('span', '›');
            arrow.setAttribute('aria-hidden', 'true');
            row.append(entry.meta ? stepIcon(entry.meta, true) : stageIcon(entry.image), details, arrow);
            const list = node('ul', '', 'breakdown');
            list.id = 'queue-children-' + ++disclosureId;
            list.setAttribute('aria-label', entry.title);
            row.setAttribute('aria-controls', list.id);
            list.hidden = true;
            row.setAttribute('aria-expanded', 'false');
            if (leaf) {
                arrow.textContent = '';
                row.removeAttribute('aria-controls');
                row.removeAttribute('aria-expanded');
                row.classList.add('leaf');
            }
            entry.toggle = open => {
                row.setAttribute('aria-expanded', String(open));
                list.hidden = !open;
                if (open && !list.childElementCount) {
                    for (const child of entry.children)
                        list.append(stageChild(child,view,entry.key + '/' + (child.key || child.title)));
                    if (entry.edit) {
                        const edit = planButton('Edit finish', entry.edit, entry.editLabel);
                        edit.className = 'queue-edit';
                        const action = node('li', '', 'queue-action');
                        action.append(edit);
                        list.append(action);
                    }
                    if (list.isConnected && list.querySelector('[data-art]')) itemDesk.paintItems(list);
                }
            };
            if (forecast && index >= 3 && collapsible(entry)) {
                entries.push({ row, list });
                row.hidden = !view.all;
            }
            content.append(row, list);
            if (!leaf && (forecast ? !view.closed.has(entry.key) : view.editor === entry.key)) {
                if (!forecast) queuedEditor = entry;
                entry.toggle(true);
                if (row.hidden) list.hidden = true;
            }
        }
        if (stages.length) {
            const label = node('b', 'Goal progression', 'queue-label');
            if (stages.slice(3).some(collapsible)) {
                // Keep the active target visible if the user shortens the list.
                const target = stages.slice(3).find(s => s.key === 'active-' + plan.index && s.state === 'Planned' && collapsible(s));
                const compact = target && node('div');
                if (compact) {
                    showGoals(compact,target.lines);
                    content.append(compact);
                }
                const more = planButton('', () => {
                    view.all = !view.all;
                    update();
                    for (const { row, list } of entries) {
                        row.hidden = !view.all;
                        list.hidden = row.hidden || row.getAttribute('aria-expanded') !== 'true';
                    }
                });
                function update() {
                    if (compact) compact.hidden = view.all;
                    const text = view.all ? 'Show fewer' : 'Show all ' + stages.length;
                    more.textContent = more.title = text;
                    more.setAttribute('aria-label', text);
                    more.setAttribute('aria-expanded', String(view.all));
                }
                more.dataset.more = '';
                update();
                label.append(more);
            }
            content.append(label);
            stages.forEach((stage, i) => append(stage, 'forecast', i));
        }
        if (queued.length) {
            content.append(node('b', 'Queued steps · ' + queued.length, 'queue-label'));
            queued.forEach((entry, i) => append(entry, 'saved', i));
        }
    }

    async function inspectCard(card) {
        const tab = detailView;
        const name = card?.dataset.name;
        const key = name && JSON.stringify([name, tab, card.dataset.planState, card.querySelector('.task-line')?.textContent, card.querySelector('.last-activity')?.textContent,
            !!card.querySelector('.last-activity[data-live-phase]')]);
        const reading = tab === 'plan' && name ? planReadings.get(name) : undefined;
        if (key && detailRead?.key === key && (tab === 'plan' ? detailRead.reading === reading :
            Date.now() - detailRead.at < 15000 || card.querySelector('.desk-inspector :focus, .desk-inspector input:not(:placeholder-shown)') ||
            card.querySelector('.inspection-items')?.scrollTop)) return;
        detailRead?.abort();
        detailRead = undefined;
        if (!signedIn || !card || tab !== 'plan' || !reading?.data?.plan) goalDetail.reset();
        if (!signedIn || !card) return;
        const read = detailRead = Object.assign(new AbortController(), {key, reading, at: Date.now()});
        const panel = card.querySelector('.desk-inspector');
        for (const button of card.querySelectorAll('.card-links button')) {
            const id = button.dataset.planBot ? 'plan' : Object.keys(detailViews).find(k => button.dataset[k]);
            if (id) button.setAttribute('aria-pressed', String(id === tab));
        }
        card.querySelector('.card-footer .assign-plan')?.remove();
        const isPlan = tab === 'plan';
        panel.dataset.tab = tab;
        let focusStep;
        const open = planButton(isPlan ? 'Edit plan' : 'Manage items', () => isPlan ? openPlan(name, undefined, focusStep) :
            itemDesk.open(name, {inventory:'pack',equipment:'gear',bank:'bank'}[tab]));
        if (!isPlan) open.title = 'Open the full Backpack & bank workspace';
        const heading = node('div', '', 'daily-flex');
        heading.append(node('b', detailViews[tab]), open);
        const content = node('div', 'Reading…', 'inspection-body');
        panel.hidden = false;
        if (panel.dataset.key !== key && !reading) panel.replaceChildren(heading, content);
        panel.dataset.key = key;
        const get = view => request('/bots/activity?view=' + view + '&bot=' + encodeURIComponent(name), undefined, read.signal);
        try {
            if (isPlan && !reading) return; // The shared preload repaints this card when it arrives.
            if (reading?.error) throw reading.error;
            const itemReading = !isPlan && (planReadings.peekItems([name]) ||
                await planReadings.readItems(cards.map(c => c.dataset.name)).then(() => planReadings.peekItems([name])).catch(() => undefined));
            const data = isPlan ? reading.data : itemReading?.rows[0]?.[{inventory:0,equipment:1,bank:2}[tab]] || await get(tab);
            if (read.signal.aborted) return;
            content.replaceChildren();
            if (isPlan) {
                const p = data.plan;
                const upcoming = p?.status === 'complete' ? [] : p?.steps.slice(p.index) || [];
                const catalog = new Map(data.catalog?.map(entry => [entry.id, entry]));
                heading.firstChild.textContent = upcoming.length ?
                    ({ paused:'Paused step', blocked:'Blocked step' }[p.status] || 'Current step') : 'Plan';
                if (!upcoming.length) {
                    content.append(node('strong', p ? 'Plan completed' : 'Available for work', 'step-title'),
                        node('small', 'Assign a new activity or include this bot in a group.', 'step-reason'));
                    const assign = planButton('＋ Assign plan', () => openPlan(name, undefined, { newPlan:true }));
                    assign.className = 'card-action assign-plan';
                    if (!card.querySelector('.card-primary-actions')) card.querySelector('.card-footer').prepend(assign);
                    else content.append(assign);
                    open.hidden = !p;
                }
                const { bank } = reading;
                const rules = JSON.parse(controlsScript.dataset.magicRules);
                const shared = sharedPrerequisites(data, rules);
                const phase = card.querySelector('.last-activity[data-live-phase] strong')?.textContent;
                const input = {...reading,rules,phase,audit:goalDetail.evidence(name,p)};
                const stages = planMilestones(data, input, conditionLabel, shared);
                try { explainGoals(stages,data,input); }
                catch (error) { console.error('Step details unavailable',error); }
                const queued = [];
                for (const [i, step] of upcoming.entries()) {
                    const meta = catalog.get(step.task);
                    const label = meta?.label || step.task;
                    const focus = { revision:p.revision, index:p.index + i, task:step.task };
                    if (!i) {
                        focusStep = focus;
                        const title = node('strong', '', 'step-title');
                        title.append(stepIcon(meta), node('span', label));
                        content.append(title);
                        const last = card.querySelector('.last-activity');
                        const child = p.work?.inserted && catalog.get(p.work.task)?.label;
                        const action = activeAction(p.history?.[p.index]);
                        const reason = p.message || p.evidenceWait || card.querySelector('.reason')?.textContent;
                        const current = node('div', '', 'plan-action');
                        const live = last?.querySelector('strong')?.textContent;
                        const fresh = last?.hasAttribute('data-live-phase') ||
                            last?.querySelector('span')?.textContent === 'Current activity';
                        const now = p.status === 'running' && !reason && (fresh && live || action || child);
                        current.append(node('b', now ? 'Now' : reason ? 'Status' : p.status === 'running' && live ?
                            'Last activity' : 'Status'), node('span', now || reason ||
                            (p.status === 'running' ? live || 'Running' : p.status === 'paused' ? 'Paused' : 'Blocked')));
                        if (p.work?.reason || child || action) {
                            const provider = child || action;
                            const parent = now && provider !== now && provider !== label && provider;
                            current.append(node('small', [p.work?.reason, parent, 'For ' + label].filter(Boolean).join(' · ')));
                        }
                        content.append(current);
                        const cycle = cycleLabel(data);
                        if (cycle) content.append(node('small', cycle, 'step-cycle'));
                        continue;
                    }
                    const lines = progressLines(data, p.index + i, bank, conditionLabel);
                    queued.push({
                        key:'step-' + focus.index, title:label, meta, lines, state:'Planned',
                        children:queueChildren(data, step, meta, lines, shared, rules),
                        editLabel:'Edit step ' + (focus.index + 1) + ' · ' + label,
                        edit:() => openPlan(name, undefined, {...focus, finishOnly:true}),
                    });
                }
                if (p) renderQueue(content, name, p, stages, compactGoals(queued));
                if (upcoming.length === 1) content.append(planButton('＋ Queue next activity', () =>
                    openPlan(name, undefined, {...focusStep, append:true})));
            } else {
                inspectItems(content, card, tab, data);
            }
        } catch (error) { content.textContent = error.message; }
        if (!read.signal.aborted) {
            const focused = isPlan && panel.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
            panel.replaceChildren(heading, content);
            if (focused) [...panel.querySelectorAll('button')].find(button =>
                button.getAttribute('aria-label') === focused)?.focus({preventScroll:true});
            if (isPlan && !panel.querySelector('.goal-inspect[aria-pressed=true]')) goalDetail.clear();
            if (panel.querySelector('[data-art]')) itemDesk.paintItems(panel);
        }
    }

    function chooseBot(name) {
        if (signedIn && planReadings.get(name)?.error) void planReadings.refresh(name).catch(() => {});
        deskSelected = name;
        desk.classList.toggle('show-detail', deskMobile.matches);
        renderDesk();
        saveView();
        if (deskMobile.matches) deskBack.focus();
    }

    function closeDetail() {
        desk.classList.remove('show-detail');
        const selected = deskRows.querySelector('[aria-pressed=true]');
        (selected ?? search).focus({ preventScroll: true });
        selected?.scrollIntoView({ block: 'nearest' });
    }

    // Refresh just the affected account, leaving open item views and editor drafts alone.
    const planReadings = createPlanReadings(request, name => {
        if (!signedIn) return;
        const card = cards.find(card => card.dataset.name === name);
        if (!card || card.hidden) return;
        const row = !deskCards && [...deskRows.children].find(row => row.dataset.account === name);
        if (row || deskCards) showRowGoal(row || null, card, card.querySelector('[data-command-monitor]:not([hidden])'));
        if (showRoster()) {
            scheduleRoster();
            return;
        }
        if (detailView === 'plan' && card.classList.contains('inspected')) void inspectCard(card);
    }, () => document.hidden);

    function showRowGoal(row, card, monitor) {
        const name = card.dataset.name;
        const job = row?.querySelector('.desk-job');
        const glyph = job?.querySelector('i');
        const goals = row ? row.querySelector('.roster-goals') : card.querySelector('.card-goals');
        const fallback = monitor ? 'travel' : card.dataset.planState ? 'plan' : 'inventory';
        const paint = result => {
            const icon = fleetSkillIcon(result?.skill) || fleetActionIcon(fallback);
            if (glyph && glyph.dataset.icon !== icon) { glyph.innerHTML = icon; glyph.dataset.icon = icon; }
            if (goals.reading === result) return;
            goals.removeAttribute('title');
            goals.reading = result;
            goals.replaceChildren();
            if (!result) return;
            if (!row) {
                showGoals(goals, result.lines);
                itemDesk.paintItems(goals);
                if (result.cycle) goals.append(node('span', result.cycle, 'step-cycle'));
                return;
            }
            // One reading per account. Preserve every finish in the inspector
            // and in the accessible summary, without combining unrelated units.
            const lines = result.lines;
            if (lines.length === 1) showGoals(goals, lines, name);
            else if (lines.length > 1) {
                const summary = node('span', '', 'roster-goal');
                summary.append(node('span', lines.length + (result.anyOf ? ' ways to finish' : ' targets')));
                goals.append(summary);
            }
            goals.title = [...lines.map(line => [line.label,line.percent,line.detail].filter(Boolean).join(' · ')),
                result.cycle].filter(Boolean).join('\n');
        };
        const reading = signedIn && !monitor && planReadings.get(name);
        const data = reading?.data;
        const current = data?.plan?.steps[data.plan.index];
        if (current && !reading.summary) {
            const meta = data.catalog.find(a => a.id === current.task);
            reading.summary = {task:meta?.label, anyOf:current.finish.anyOf?.length,
                skill:meta?.trains?.[0] || meta?.category, cycle:cycleLabel(data),
                lines:progressLines(data, data.plan.index, reading.bank, conditionLabel)};
        }
        paint(current ? reading.summary : undefined);
        if (row) {
            const select = row.querySelector('[data-select-bot]');
            const planned = !job.dataset.task && current && reading.summary.task;
            setText(job.querySelector('b'), job.dataset.task || (planned ? 'Plan · ' + planned : 'No task reported'));
            select.title = [select.getAttribute('aria-label'), planned || '', goals.title].filter(Boolean).join('\n');
        }
    }

    function updateDeskRows() {
        if (deskCards || view !== 'fleet-panel') return;
        const previous = new Map([...deskRows.children].map(row => [row.dataset.account, row]));
        const visible = cards.filter(card => !card.hidden);
        const focused = deskRows.contains(document.activeElement) ? document.activeElement : null;
        if (deskOrder.value === 'name') visible.sort((a, b) => a.dataset.name.localeCompare(b.dataset.name));
        const groupOf = card => descriptions.get(card.dataset.name)?.group ?? 'Location unavailable';
        const grouped = deskOrder.value === 'location';
        const counts = new Map();
        if (grouped) {
            for (const card of visible) counts.set(groupOf(card), (counts.get(groupOf(card)) ?? 0) + 1);
            visible.sort((a, b) => groupOf(a).localeCompare(groupOf(b)) || a.dataset.name.localeCompare(b.dataset.name));
        }
        let lastGroup;
        if (!visible.some(card => card.dataset.name === deskSelected)) {
            deskSelected = visible[0]?.dataset.name;
            desk.classList.remove('show-detail');
        }
        let point = deskRows.firstElementChild;
        for (const card of visible) {
            const { name, status } = card.dataset;
            let row = previous.get(name);
            if (!row) {
                row = document.createElement('div');
                row.dataset.account = name;
                row.innerHTML = '<div class="desk-district" hidden></div><div class="desk-row">' +
                    '<span class="desk-identity"><button type="button" aria-controls="desk-detail"><strong></strong></button>' +
                    '<span class="desk-state"></span></span>' +
                    '<span class="desk-job"><i aria-hidden="true"></i><b></b><small></small></span>' +
                    '<span class="roster-goals"></span>' +
                    '<button type="button" class="desk-position"><b></b><small></small></button></div>';
                row.querySelector('strong').textContent = name;
                row.querySelector('button').dataset.selectBot = name;
                row.querySelector('.desk-position').dataset.showPosition = name;
                const check = node('input');
                check.type = 'checkbox';
                check.dataset.groupName = name;
                check.checked = selectedPlans.has(name);
                check.setAttribute('aria-label', 'Include ' + name + ' in group plan');
                check.onchange = () => {
                    if (check.checked) selectedPlans.add(name);
                    else selectedPlans.delete(name);
                    syncSelection();
                };
                row.querySelector('.desk-row').append(check);
            }
            const heading = row.firstElementChild;
            const group = groupOf(card);
            heading.hidden = !grouped || lastGroup === group;
            if (!heading.hidden) setText(heading, group + ' · ' + counts.get(group) + (counts.get(group) === 1 ? ' bot' : ' bots'));
            lastGroup = group;
            previous.delete(name);
            const monitor = card.querySelector('[data-command-monitor]:not([hidden])');
            const label = monitor?.querySelector('[data-command-label]') ?? card.querySelector('.task-line');
            const detail = monitor?.querySelector('[data-command-detail]') ?? card.querySelector('.reason, .last-activity strong');
            const category = deskState(card);
            const state = {busy:'Busy', active:'Running', paused:'Paused', idle:'Available', attention:'Attention',
                control:card.dataset.controlMode === 'manual' ? 'Manual' : 'Agent', offline:'Offline'}[category];
            const cardStatus = card.querySelector('.bot-status');
            if (card.dataset.controlMode === 'managed') setText(cardStatus, state);
            row.lastElementChild.dataset.status = category;
            const liveAction = monitor?.querySelector('[data-command-state]')?.textContent;
            const readings = [...card.querySelectorAll('.facts dd')];
            const connection = readings[3]?.textContent || card.dataset.client;
            const game = readings[4]?.textContent;
            const clientIssue = connection === 'Offline' && game === 'Online' ? 'Client offline · In game' : '';
            const select = row.querySelector('[data-select-bot]');
            select.setAttribute('aria-pressed', String(name === deskSelected));
            row.lastElementChild.classList.toggle('selected', name === deskSelected);
            const badge = row.querySelector('.desk-state');
            if (!monitor && card.querySelector('[data-resume-plan]')) {
                if (badge.firstElementChild?.textContent !== state + ' · ▶') {
                    const resume = node('button', state + ' · ▶');
                    resume.type = 'button';
                    resume.dataset.resumePlan = name;
                    resume.setAttribute('aria-label', 'Resume plan for ' + name);
                    badge.replaceChildren(resume);
                }
            } else {
                if (badge.firstElementChild) badge.replaceChildren();
                setText(badge, state);
            }
            const route = card.querySelector('.desk-journey').textContent;
            const travelling = monitor && latestCommands.get(name)?.command.action === 'travel' && route;
            const task = label?.textContent?.replace(/^Paused · /, '');
            const job = row.querySelector('.desk-job');
            const title = travelling ? 'Travel' : task || '';
            const action = clientIssue || route || detail.textContent;
            job.dataset.task = title;
            setText(job.querySelector('small'), action === title || action === 'No activity observed' ? '' : action);
            job.querySelector('small').classList.toggle('travel', !!route);
            showPosition(row.querySelector('.desk-position'), name);
            const description = [name,state,task,route,detail.textContent,clientIssue || connection,liveAction].filter(Boolean).join(' · ');
            select.setAttribute('aria-label',description);
            showRowGoal(row, card, monitor);
            if (row !== point) deskRows.insertBefore(row, point);
            point = row.nextElementSibling;
        }
        for (const row of previous.values()) row.remove();
        if (focused && document.activeElement !== focused) {
            (focused.isConnected ? focused : deskRows.querySelector('[data-select-bot]') ?? search).focus({ preventScroll: true });
        }
        syncSelection();
    }

    let modern, refreshFrame;
    const backToRoster = document.createElement('button');
    backToRoster.textContent = 'Roster';
    backToRoster.type = 'button';
    backToRoster.hidden = true;
    document.querySelector('.toolbar').prepend(backToRoster);
    backToRoster.onclick = () => {
        deskCards = false;
        deskStatus = 'all';
        search.value = '';
        if (view !== 'fleet-panel') document.querySelector('#fleet-tab').click();
        renderView();
        saveView();
    };
    const showRoster = () => signedIn && view === 'fleet-panel' && !!cards.length;
    function scheduleRoster() {
        if (!showRoster() || refreshFrame) return;
        refreshFrame = requestAnimationFrame(() => {
            refreshFrame = 0;
            if (showRoster()) modern?.update();
        });
    }
    function rosterRows() {
        const jobs = new Map([...deskRows.children].map(row => [row.dataset.account,row.querySelector('.desk-job')]));
        return cards.map(card => {
            const {name, planState, controlMode} = card.dataset;
            const reading = planReadings.get(name);
            const summary = reading?.summary;
            const job = jobs.get(name);
            const client = card.querySelector('[data-open-game]');
            const managed = controlMode === 'managed';
            const pos = deskPosition(card);
            const state = deskState(card);
            const first = summary?.lines[0];
            const task = job?.querySelector('b')?.textContent || summary?.task || card.querySelector('.card-task').textContent;
            const detail = job?.querySelector('small')?.textContent;
            return {
                searchText:descriptions.get(name)?.search,
                name, state:({active:'Running',paused:'Paused',attention:'Attention',idle:'Idle',
                    busy:'Busy',offline:'Offline',control:controlMode==='agent'?'Agent':'Manual'})[state],
                managed, travelStop:travelStopState(name), browser:client?.textContent, browserDisabled:client?.disabled,
                paused:state==='paused', resume:['paused','blocked'].includes(planState),
                canPause:managed && state!=='busy' && ['running','paused','blocked'].includes(planState),
                task, icon:summary?.skill, action:card.querySelector('.last-activity[data-live-phase] strong')?.textContent ||
                    detail || reading?.data?.plan?.message || '',
                pos, loc:descriptions.get(name)?.label || (pos ? locations.resolve(pos).label : 'Location unavailable'),
                progress:summary?.lines.length>1 ? summary.lines.length+' targets' : first?.compact || first?.label || '—',
                pct:summary?.lines.length===1 ? progress(first) : null,
                snapshot:reading?.data?.observed ?? stats.get(name)?.skills,
            };
        });
    }
    function rosterPlan(name) {
        const reading = planReadings.get(name), data = reading?.data, plan = data?.plan;
        if (!plan) return {groups:[], message:reading?.error?'Plan unavailable':data?'Available for work':'Reading…'};
        const card = cards.find(c=>c.dataset.name===name);
        const phase = card?.querySelector('.last-activity[data-live-phase] strong')?.textContent;
        const rules = JSON.parse(controlsScript.dataset.magicRules);
        const input = {...reading, rules, phase, audit:goalDetail.evidence(name,plan)};
        const shared = sharedPrerequisites(data,rules);
        const groups = planMilestones(data,input,conditionLabel,shared);
        explainGoals(groups,data,input);
        const run = plan.history?.[plan.index]?.cursor?.run;
        for (let i=plan.index+1;i<plan.steps.length;i++) {
            const step=plan.steps[i],meta=data.catalog.find(c=>c.id===step.task);
            const lines=progressLines(data,i,reading.bank,conditionLabel);
            groups.push({key:'queue-'+i,state:'Planned',title:meta?.label||step.task,meta,lines,focus:{revision:plan.revision,index:i,task:step.task,finishOnly:true},
                children:queueChildren(data,step,meta,lines,shared,rules)});
        }
        return {revision:JSON.stringify([name,plan.revision,plan.index]),groups:compactGoals(groups),run,message:plan.status==='complete'?'Plan completed':'Available for work'};
    }
    function mountRoster() {
        const click = id => () => document.getElementById(id).click();
        function quick(action,name,context={}) {
            const card = cards.find(card => card.dataset.name === name);
            if (!card) return;
            switch (action) {
                case 'travel': case 'map': return openTripOnMap(name);
                case 'trade': return itemDesk.open(name,'trade',{fromCard:true});
                case 'collect': return itemDesk.open(name,'collect',{fromCard:true});
                case 'browser': return card.querySelector('[data-open-game]')?.click();
                case 'tray': return itemDesk.open(name,'tray');
                case 'stock': return itemDesk.open(name,'stock',context);
                case 'activity': return sessionActivity();
            }
        }
        return createRoster({
            checked:selectedPlans, syncSelection, quick, stopTravel, trayCount:()=>itemDesk.count(),
            revision:controlsScript.dataset.revision, auto:()=>auto.getAttribute('aria-pressed')==='true',
            team:action=>document.querySelector('[data-team="'+action+'"]')?.click(),
            rows:rosterRows,plan:rosterPlan,index:readMapIndex,time:labelTime,
            selected:()=>deskSelected,choose:name=>{
                deskSelected=name;
                renderView();
                saveView();
            },
            items:name=>planReadings.peekItems([name]),load:names=>planReadings.readItems(names),
            edit:(name,focus)=>openPlan(name,undefined,focus),review:reviewTeam,
            manage:()=>compareSkills(cards.map(c=>c.dataset.name)),
            item:(name,context)=>itemDesk.open(name,'action',context),
            accountActions:name=>{
                const card=cards.find(c=>c.dataset.name===name);
                return [['history','[data-history-bot]','Command history'],['audit','[data-audit-bot]','Diagnostics & audit'],
                    ['runtime','[data-runtime-bot]','Runtime group'],['manual','[data-manual-bot]'],['agent','[data-agent-bot]'],
                    ['agent-activity','[data-agent-activity]'],['watch','[aria-label="Watch live"]','Watch live'],['queue','[data-command-monitor]:not([hidden])','Manage command queue']]
                    .flatMap(([key,selector,label])=>{const el=card?.querySelector(selector);return el&&!el.disabled?[[label||el.textContent.trim(),key]]:[]});
            },
            accountTool:(name,key)=>{
                const selectors={history:'[data-history-bot]',audit:'[data-audit-bot]',runtime:'[data-runtime-bot]',manual:'[data-manual-bot]',agent:'[data-agent-bot]','agent-activity':'[data-agent-activity]',watch:'[aria-label="Watch live"]',queue:'[data-command-monitor]:not([hidden])'};
                cards.find(c=>c.dataset.name===name)?.querySelector(selectors[key])?.click();
            },
            evidence(name,run,s){
                const q=new URLSearchParams({bot:name,run:s.run||run,mode:'runs',kind:'all'});
                if(s.event)q.set('before',String(s.event+1));
                openAudit(q);
            },
            actions:[
                ['New bot',click('new-bot')],['Compare skills',()=>compareSkills(cards.map(c=>c.dataset.name))],['Quest progress',questProgress],
                ['Updates',click('updates-open')],['Monitor',click('monitor-open')],

                ['Refresh',click('refresh')],['Auto refresh',click('auto')],['Sign out',click('dashboard-account')],
            ],
        });
    }

    // Reuse the same controls across breakpoints. Avoid moving focused inputs on snapshot refresh.
    const fleetActions = [...document.querySelectorAll('#group-plan-open,#session-open')];
    function arrangeFleet(fleet, grid) {
        const wide = fleet && deskWide.matches;
        const heading = document.querySelector('.desk-heading');
        const cardSearch = document.querySelector('#card-search');
        document.body.classList.toggle('wide-fleet', wide);
        cardSearch.hidden = !wide || grid;
        for (const action of fleetActions) action.hidden = !fleet;
        if (wide) {
            const mapButton = document.querySelector('#fleet-map-open');
            if (mapButton.nextElementSibling !== fleetActions[0]) mapButton.after(...fleetActions);
            const target = grid ? document.querySelector('.desk-filters') : cardSearch;
            if (search.parentElement !== target) target.append(search, deskLayout);
        } else if (search.parentElement !== heading) {
            skillPreset.before(search, ...fleetActions, deskLayout);
        }
    }

    function renderDesk() {
        const fleet = view === 'fleet-panel';
        const grid = fleet && !deskCards;
        desk.hidden = !fleet;
        desk.classList.toggle('split', grid);
        arrangeFleet(fleet, grid);
        deskLayout.hidden = !fleet || signedIn;
        document.querySelector('#desk-list').hidden = !grid;
        deskLayout.setAttribute('aria-pressed', String(deskCards));
        deskLayout.textContent = deskCards ? 'List view' : 'Card view';
        setHidden(document.querySelector('.summary'), grid);
        setText(document.querySelector('#desk-title'), document.querySelector('nav [aria-selected=true]').textContent);
        const online = document.querySelector('.metric .swarm').textContent;
        const time = document.querySelector('.brand time')?.textContent;
        setText(document.querySelector('#desk-totals'), online + ' of ' + cards.length + ' online' + (time ? ' · Snapshot ' + time : ''));
        document.querySelector('#commands-open').disabled = !cards.length;
        search.placeholder = fleet ? 'Find a bot, task or place' : 'Search accounts';
        questSearch.hidden = questScope.hidden = view !== 'quests-panel';
        skillPreset.hidden = view !== 'stats-panel';
        if (view === 'quests-panel') syncQuestScope();
        const counts = new Map();
        for (const card of cards) {
            if (matches(card.dataset.name)) counts.set(deskState(card), (counts.get(deskState(card)) ?? 0) + 1);
        }
        for (const button of deskFilters) {
            const id = button.dataset.statusFilter;
            button.setAttribute('aria-pressed', String(id === deskStatus));
            button.querySelector('b').toggleAttribute('data-empty', id !== 'all' && !counts.has(id));
            setText(button.querySelector('b'), String(id === 'all' ? [...counts.values()].reduce((a,b) => a + b, 0) : counts.get(id) ?? 0));
        }
        updateDeskRows();
        const current = grid && cards.find(card => !card.hidden && card.dataset.name === deskSelected);
        for (const card of cards) {
            for (const button of card.querySelectorAll('.card-links button:not([data-skill-stats])')) {
                if (grid) {
                    button.removeAttribute('aria-haspopup');
                    button.removeAttribute('aria-controls');
                } else {
                    button.setAttribute('aria-haspopup','dialog');
                    button.removeAttribute('aria-pressed');
                }
            }
            card.classList.toggle('inspected', card === current);
            if (deskCards && !card.hidden) showRowGoal(null, card,
                card.querySelector('[data-command-monitor]:not([hidden])'));
            const controls = card.querySelector('.card-controls');
            setText(controls.querySelector('.client-caption'), card.querySelector('.desk-connection').textContent);
            controls.querySelector('[data-view-events]').onclick = () => sessionActivity(card.dataset.name);
            if (controls.dataset.layout !== String(deskCards)) {
                controls.dataset.layout = String(deskCards);
                controls.open = false;
                // Move the original readings so live updates still target one copy.
                const readings = card.querySelector('.health-readings');
                const levels = card.querySelector('[data-card-levels]');
                if (!deskCards) readings.append(levels, ...card.querySelectorAll('.last-activity,.facts,.location-line,.skills'));
                else {
                    card.querySelector('.bot-header').append(levels);
                    card.querySelector('.card-footer').before(...readings.children);
                }
            }
        }
        const activeRoster = showRoster();
        backToRoster.hidden = !signedIn || activeRoster;
        if (activeRoster && !modern) modern = mountRoster();
        modern?.show(activeRoster);
        if (!activeRoster) void inspectCard(current || null);
        deskDetail.hidden = grid && !current;
        const account = current ? current.dataset.name : '';
        if (deskDetail.dataset.accountView !== account) {
            deskDetail.dataset.accountView = account;
            deskDetail.scrollTop = 0;
        }
        deskBack.hidden = !grid || !deskMobile.matches;
        const empty = document.querySelector('#desk-empty');
        empty.hidden = !grid || !!current;
        document.querySelector('#reset-filters').hidden = empty.hidden || !cards.length;
        setText(empty, cards.length ? 'No bots match these filters.' : fleetEmpty.textContent);
        void paintMini(!activeRoster && current && (!deskMobile.matches || desk.classList.contains('show-detail')) ? current : null);
    }

    function installDesk(saved) {
        deskSelected = saved?.selectedBot;
        // Ignore the retired signed-in card layout in older session preferences.
        deskCards = false;
        if ([...skillPreset.options].some(option => option.value === saved?.preset)) skillPreset.value = saved.preset;
        if (['name', 'location'].includes(saved?.order)) deskOrder.value = saved.order;
        deskLayout.onclick = () => {
            if (signedIn) return;
            const restoreFocus = document.activeElement === deskLayout;
            deskCards = !deskCards;
            deskStatus = 'all';
            desk.classList.remove('show-detail');
            renderView();
            if (restoreFocus) deskLayout.focus({ preventScroll: true });
            saveView();
        };
        for (const button of deskFilters) button.onclick = () => {
            deskStatus = button.dataset.statusFilter;
            renderView();
        };
        deskOrder.onchange = () => { renderDesk(); saveView(); };
        deskRows.onclick = event => {
            const row = event.target.closest('[data-select-bot]');
            if (row) chooseBot(row.dataset.selectBot);
        };
        deskRows.onkeydown = event => {
            const row = event.target.closest('[data-select-bot]');
            if (!row) return;
            const item = row.closest('[data-account]');
            const next = { Home: deskRows.firstElementChild, End: deskRows.lastElementChild,
                ArrowUp: item.previousElementSibling, ArrowDown: item.nextElementSibling }[event.key]?.querySelector('[data-select-bot]');
            if (!next) return;
            event.preventDefault();
            next.focus();
            if (!deskMobile.matches) chooseBot(next.dataset.selectBot);
        };
        deskBack.onclick = closeDetail;
        deskWide.addEventListener('change', () => renderDesk());
        deskMobile.addEventListener('change', () => { desk.classList.remove('show-detail'); renderDesk(); });
        const tools = document.querySelector('#desk-tools');
        const menu = tools.querySelector('div');
        menu.prepend(...['commands-open','new-bot','refresh','auto'].map(id => document.getElementById(id)));
        document.addEventListener('click', event => {
            if (!tools.contains(event.target) || event.target.closest('button')) tools.open = false;
        });
        document.addEventListener('keydown', event => {
            if (showRoster() || event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return;
            if (event.key === 'Escape') {
                if (tools.open) { tools.open = false; tools.querySelector('summary').focus(); }
                else if (desk.classList.contains('show-detail')) closeDetail();
            }
            if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
                !event.target.closest('input, select, textarea, [contenteditable]')) {
                event.preventDefault();
                search.focus();
            }
        });
        questSearch.oninput = questScope.onchange = renderView;
        skillPreset.onchange = () => { sort = { key: 0, direction: 1 }; renderView(); saveView(); };
    }

    function matches(name) {
        const query = search.value.trim().toLowerCase();
        return name.toLowerCase().includes(query) || (view === 'fleet-panel' && (
            descriptions.get(name)?.search.toLowerCase().includes(query) ||
            cards.find(card => card.dataset.name === name)?.querySelector('.card-task').textContent.toLowerCase().includes(query)));
    }

    function matchingRows() {
        return roster.filter(({ name }) => matches(name));
    }

    function setText(element, value) {
        if (element.textContent !== value) element.textContent = value;
    }

    function setHidden(element, hidden) {
        if (element.hidden !== hidden) element.hidden = hidden;
    }

    function replaceChanged(current, next) {
        if (!current.isEqualNode(next)) current.replaceWith(next);
    }

    function updateCardContent(card, incoming) {
        card.dataset.planState = incoming.dataset.planState;
        card.dataset.client = incoming.dataset.client;
        card.dataset.connection = incoming.dataset.connection;
        if (card.dataset.status !== incoming.dataset.status) card.dataset.status = incoming.dataset.status;
        if (card.dataset.controlMode !== incoming.dataset.controlMode) card.dataset.controlMode = incoming.dataset.controlMode;
        for (const selector of ['.bot-status', '.card-task', '.card-shortcuts', '[data-client-switch]', '.card-controls summary span']) {
            replaceChanged(card.querySelector(selector), incoming.querySelector(selector));
        }
        for (const selector of ['[data-manual-bot]', '[data-agent-bot]', '[data-agent-activity]', '[data-travel-bot]', '[data-command-bot]', '[data-history-bot]']) {
            const current = card.querySelector(selector);
            const next = incoming.querySelector(selector);
            if (current && next?.hasAttribute('aria-pressed')) {
                current.setAttribute('aria-pressed', next.getAttribute('aria-pressed'));
                if (current.hasAttribute('data-manual-bot')) {
                    current.setAttribute('aria-label', next.getAttribute('aria-label'));
                    current.title = next.title;
                    setText(current.querySelector('span'), next.querySelector('span').textContent);
                }
            }
            else if (current && !next) current.remove();
            else if (!current && next) {
                const group = next.closest('.mode-actions') ? '.mode-actions' : '.card-actions:not(.card-primary-actions)';
                card.querySelector(group).append(next);
            }
        }
        const activity = card.querySelector('.last-activity');
        const nextActivity = incoming.querySelector('.last-activity');
        activity.toggleAttribute('data-live-phase',nextActivity.hasAttribute('data-live-phase'));
        setText(activity.querySelector('span'), nextActivity.querySelector('span').textContent);
        const action = activity.querySelector('strong');
        setText(action, nextActivity.querySelector('strong').textContent);
        const time = activity.querySelector('time');
        const nextTime = nextActivity.querySelector('time');
        if (time && nextTime) {
            if (time.dateTime !== nextTime.dateTime) time.dateTime = nextTime.dateTime;
            setText(time, nextTime.textContent);
        } else if (time) time.remove();
        else if (nextTime) action.before(nextTime);

        if (incoming.querySelectorAll('.facts dd').length !== card.querySelectorAll('.facts dd').length) {
            card.querySelector('.facts').replaceWith(incoming.querySelector('.facts').cloneNode(true));
        }
        const facts = incoming.querySelectorAll('.facts dd');
        card.querySelectorAll('.facts dd').forEach((fact, index) => {
            setText(fact, facts[index].textContent);
            if (fact.className !== facts[index].className) fact.className = facts[index].className;
        });

        const monitor = card.querySelector('[data-command-monitor]');
        const nextMonitor = incoming.querySelector('[data-command-monitor]');
        if (!monitor && nextMonitor) card.querySelector('.desk-map').before(nextMonitor);
        else if (monitor && !nextMonitor) monitor.remove();

        const primary = card.querySelector('.card-primary-actions');
        const nextPrimary = incoming.querySelector('.card-primary-actions');
        if (primary && nextPrimary) replaceChanged(primary, nextPrimary);
        else if (primary) primary.remove();
        else if (nextPrimary) card.querySelector('.card-footer').prepend(nextPrimary);
    }

    function updateFleetSnapshot(next, force = false) {
        const nextPanel = next.querySelector('#fleet-panel');
        const nextEmpty = nextPanel.querySelector('#fleet-empty');
        const nextRoster = JSON.parse(next.querySelector('#fleet-roster').textContent).rows;
        replaceChanged(document.querySelector('.brand'), next.querySelector('.brand'));
        replaceChanged(document.querySelector('#audit-bots'), next.querySelector('#audit-bots'));
        const metrics = next.querySelectorAll('.summary .metric');
        document.querySelectorAll('.summary .metric').forEach((metric, index) => {
            if (!metric.querySelector('#quest-total')) replaceChanged(metric, metrics[index]);
        });

        const previousCards = new Map(cards.map(card => [card.dataset.name, card]));
        const previousGroups = new Map(groupElements.map(group => [group.dataset.group, group]));
        cards = [];
        groupElements = [];
        let nextGroupPosition = fleetPanel.firstElementChild;
        for (const incoming of nextPanel.querySelectorAll('[data-group]')) {
            const existing = previousGroups.get(incoming.dataset.group);
            const group = existing ?? incoming.cloneNode(true);
            previousGroups.delete(incoming.dataset.group);
            const grid = group.querySelector('.grid');
            if (!existing) grid.replaceChildren();
            if (group !== nextGroupPosition) fleetPanel.insertBefore(group, nextGroupPosition);
            nextGroupPosition = group.nextElementSibling;
            groupElements.push(group);

            let nextCardPosition = grid.firstElementChild;
            for (const incomingCard of incoming.querySelectorAll('[data-bot-row]')) {
                const name = incomingCard.dataset.name;
                const existingCard = previousCards.get(name);
                const card = existingCard ?? incomingCard;
                previousCards.delete(name);
                if (existingCard) updateCardContent(existingCard, incomingCard);
                if (card !== nextCardPosition) grid.insertBefore(card, nextCardPosition);
                nextCardPosition = card.nextElementSibling;
                cards.push(card);
            }
        }
        for (const card of previousCards.values()) card.remove();
        for (const group of previousGroups.values()) group.remove();
        roster = nextRoster;
        if (signedIn) void planReadings.preload(cards.map(card => card.dataset.name), force);
        for (const name of selectedPlans) if (!roster.some(row => row.name === name)) selectedPlans.delete(name);
        syncSelection();
        descriptions.clear();
        renderCommandCards(false);
        refreshCommands();
        setText(fleetEmpty, nextEmpty.textContent);
        renderView();
    }

    function onButtonClick(selector, action) {
        document.addEventListener('click', event => {
            const button = event.target.closest(selector);
            if (button) void action(button);
        });
    }

    function updateCards() {
        for (const card of cards) {
            const { name, connection, client } = card.dataset;
            setText(card.querySelector('.desk-connection'), connection === 'Online' && client !== connection ?
                connection + ' · ' + client : connection);
            updateJourney(card);
            showPosition(card.querySelector('[data-show-position]'), name);
            setHidden(card, !matches(name) || (!deskCards && view === 'fleet-panel' &&
                deskStatus !== 'all' && deskStatus !== deskState(card)));
            const stored = stats.get(name);
            const levels = card.querySelector('[data-card-levels]');
            const badges = card.querySelector('[data-card-skills]');
            const xp = card.querySelector('[data-card-xp]');
            const points = quests[name]?.points;
            setText(levels, [Number.isFinite(points) && `${number(points)} QP`, stored?.skills?.combat != null &&
                `Cb ${number(stored.skills.combat)}`].filter(Boolean).join(' · '));
            setHidden(levels, !levels.textContent);
            let hasSkills = false;
            for (const badge of badges.querySelectorAll('[data-card-skill]')) {
                const skill = badge.dataset.cardSkill;
                const level = stored?.skills?.levels[skill];
                setHidden(badge, !Number.isFinite(level));
                if (badge.hidden) continue;
                const value = number(level);
                setText(badge.querySelector('[data-skill-level]'), value);
                const label = `${skill} ${value}`;
                if (badge.title !== label) badge.title = label;
                hasSkills = true;
            }
            setHidden(badges, !hasSkills);
            setHidden(xp, stored?.xpGained == null);
            setText(xp, xp.hidden ? '' : `${number(stored.xpGained)} XP · last hour`);
        }
        for (const group of groupElements) {
            const count = group.querySelectorAll('[data-bot-row]:not([hidden])').length;
            setHidden(group, count === 0);
            setText(group.querySelector('.count'), String(count));
        }
        setHidden(fleetEmpty, cards.some(card => !card.hidden));
        const reported = Object.values(quests).map(entry => entry.points).filter(Number.isFinite);
        setText(document.querySelector('#quest-total'), reported.length
            ? number(reported.reduce((sum, points) => sum + points, 0)) : '—');
    }

    function questColumnsFor(panel) {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const accountWidth = parseFloat(getComputedStyle(panel).getPropertyValue('--quest-account-width'));
        // A 1.1rem pitch keeps adjacent 0.75rem labels clear at 45 degrees.
        const capacity = Math.max(1, Math.floor(((panel.clientWidth - 2) / rem - accountWidth) / 1.1));
        const bandCount = Math.max(1, Math.ceil(questCatalog.length / capacity));
        return Math.max(1, Math.ceil(questCatalog.length / bandCount));
    }

    function botActivityButton(name) {
        return `<button type="button" class="button" data-audit-bot="${escape(name)}"
            aria-haspopup="dialog" aria-controls="audit-dialog" title="Diagnostics and audit history">${escape(name)}</button>`;
    }

    function syncQuestScope() {
        const names = matchingRows().map(row => row.name);
        const key = JSON.stringify(names);
        if (questScope.dataset.key === key) return;
        const old = questScope.value;
        questScope.dataset.key = key;
        questScope.replaceChildren(new Option('All accounts', ''), ...names.map(name => new Option('Incomplete · ' + name, name)));
        if (names.includes(old)) questScope.value = old;
    }

    function renderQuestGrid(visible, columns) {
        const query = questSearch.value.trim().toLowerCase();
        const catalog = questCatalog.filter(({ name }) => name.toLowerCase().includes(query));
        if (!catalog.length) return '<p class="empty">No quests match your search.</p>';
        if (questScope.value) {
            const journal = journals[questScope.value];
            const missing = catalog.flatMap(({ name, id }) => {
                const status = journal?.progress[id] || 'unknown';
                return status === 'complete' ? [] : [[escape(name), '<span class="quest-mark ' + status + '">' +
                    questMarks[status].label + '</span>']];
            });
            return '<p class="table-caption">' + escape(questScope.value) + ' · ' +
                (journal ? escape(labelTime(journal.at)) : 'Awaiting journal') + '</p>' +
                (missing.length ? table(['Quest', 'Progress'], missing, 'Incomplete or unreported quests') :
                    '<p class="empty">All matching quests complete.</p>');
        }
        const headers = catalog.map(({ name }) =>
            `<th scope="col" class="quest-heading"><span class="quest-column-name">${escape(name)}</span></th>`);
        const rows = visible.map(({ name, hiscore }) => {
            const journal = journals[name];
            const statuses = catalog.map(({ id }) => journal?.progress[id] || 'unknown');
            const completed = statuses.filter(status => status === 'complete').length;
            const underway = statuses.filter(status => status === 'in-progress').length;
            const summary = journal ? `${completed} done${underway ? ` · ${underway} underway` : ''}`
                : 'Awaiting journal';
            const score = quests[name];
            const points = number(score?.points);
            const scoreSource = score?.source === 'game' ? 'Game snapshot' : 'Hiscores';
            const marks = statuses.map(status => {
                const mark = questMarks[status];
                return `<td class="quest-mark ${status}" title="${mark.label}"><span class="visually-hidden">${mark.label}</span>
                    <span aria-hidden="true">${mark.symbol}</span></td>`;
            });
            const account = `<th scope="row" class="quest-account">
                ${botActivityButton(name)}
                <small class="quest-account-meta">
                    <a class="quest-points" href="${escape(hiscore)}" target="_blank" rel="noopener"
                        title="${scoreSource} · ${escape(labelTime(score?.checkedAt))}">${points} QP</a>
                    <span title="${escape(labelTime(journal?.at))}">${summary}</span>
                </small></th>`;
            return { account, marks };
        });
        const legend = Object.entries(questMarks).map(([status, { symbol, label }]) =>
            `<span><b class="quest-mark ${status}" aria-hidden="true">${symbol}</b> ${label}</span>`);
        const bands = [];
        for (let start = 0; start < Math.max(1, headers.length); start += columns) {
            const end = start + columns;
            bands.push(`<div class="table-wrap quest-band"><table class="quest-grid" aria-label="Quest progress">
              <thead><tr><th scope="col" class="quest-account">Account</th>
              ${headers.slice(start, end).join('')}</tr></thead>
              <tbody>${rows.map(({ account, marks }) => `<tr>${account}${marks.slice(start, end).join('')}</tr>`).join('')}</tbody>
            </table></div>`);
        }
        return bands.join('') + `<p class="quest-legend">${legend.join('')}</p>`;
    }

    function renderView() {
        updateCards();
        renderDesk();
        if (view === 'fleet-panel') return;
        const panel = document.getElementById(view);
        if (!signedIn) {
            panel.innerHTML = '<p class="empty"><button type="button" data-unlock>Sign in</button></p>';
            return;
        }
        const visible = matchingRows();
        const showQuests = view === 'quests-panel';
        const loading = showQuests ? questsLoading : updating;
        const error = showQuests ? questsError : dataError;
        if (!visible.length || loading || error) {
            panel.innerHTML = `<p class="empty" role="status">${escape(error ||
                (loading ? 'Loading dashboard data…' : 'No bots match your filters.'))}</p>`;
            return;
        }
        if (showQuests) {
            shownQuestColumns = questColumnsFor(panel);
            panel.innerHTML = renderQuestGrid(visible, shownQuestColumns);
            return;
        }
        const groups = {
            combat: ['Attack','Strength','Defence','Hitpoints','Ranged','Prayer','Magic','Slayer'],
            gathering: ['Mining','Woodcutting','Fishing'],
            artisan: ['Smithing','Crafting','Herblore','Cooking','Fletching','Runecraft'],
            other: ['Agility','Thieving','Firemaking'],
        };
        const subset = groups[skillPreset.value];
        const columns = [['Account', 'Account'], ['QP', 'Quest points'], ['CB', 'Combat level'], ['TOT', 'Total level'],
            ...skills.map(([name, short]) => [short, name]), ['Last sampled', 'Last sampled']];
        const shown = columns.map(([, name], index) => index).filter(index =>
            !subset || index < 4 || index === columns.length - 1 || subset.includes(columns[index][1]));
        const entries = visible.map(row => {
            const snapshot = stats.get(row.name)?.skills;
            return { row, values: [row.name, quests[row.name]?.points, snapshot?.combat, skillTotal(snapshot),
                ...skills.map(([name]) => snapshot?.levels[name]), snapshot?.at] };
        });
        if (!shown.includes(sort.key)) sort = { key: 0, direction: 1 };
        const { key, direction } = sort;
        entries.sort((a, b) => {
            const x = a.values[key], y = b.values[key];
            if (x == null) return y == null ? 0 : 1;
            if (y == null) return -1;
            return direction * (typeof x === 'string' ? x.localeCompare(y) : x - y);
        });
        panel.innerHTML = table(shown.map(index => {
            const [short, long] = columns[index];
            return `<button type="button" data-sort="${index}" title="${long}" aria-label="${long}">${subset ? long : short}${index === key ? (direction === 1 ? ' ↑' : ' ↓') : ''}</button>`;
        }),
            entries.map(({ row, values }) => [botActivityButton(row.name), ...shown.slice(1, -1).map(index => values[index]).map(value => value === 99
                ? '<strong class="points">99</strong>' : number(value)), escape(labelTime(values.at(-1)))]),
            'Scrollable skill levels') + '<p class="table-caption">Last observed base levels. Offline bots retain their latest snapshot.</p>';
        panel.querySelectorAll('thead th')[shown.indexOf(key)].setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
        const focusLabel = node('p', '', 'table-caption');
        panel.prepend(focusLabel);
        panel.querySelector('thead').onfocusin = event => { focusLabel.textContent = event.target.title; };
        panel.querySelector('thead').onfocusout = () => { focusLabel.textContent = ''; };
    }

    function selectTab(tab, focus = false) {
        view = tab.getAttribute('aria-controls');
        for (const button of tabs) {
            const selected = button === tab;
            button.setAttribute('aria-selected', selected);
            button.tabIndex = selected ? 0 : -1;
            document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
        }
        if (focus) tab.focus();
        saveView();
        renderView();
    }

    function saveView() {
        try {
            sessionStorage.setItem('fleet-view', JSON.stringify({
                selectedBot: deskSelected, cards: deskCards, order: deskOrder.value, preset: skillPreset.value,
                view, filters: filterFields.map(field => field.value), auto: auto.getAttribute('aria-pressed'), sort,
            }));
        } catch { /* The dashboard also works when browser storage is disabled. */ }
    }

    function loadFleetData(background = false) {
        const version = ++dataVersion;
        if (!background) {
            updating = true;
            questsLoading = true;
            dataError = '';
            questsError = '';
            renderView();
        }
        const snapshotsReady = request('/bots/activity?view=fleet-data').then(snapshots => {
                if (version !== dataVersion) return;
                stats = new Map(snapshots.map(entry => [entry.name, entry]));
                dataError = '';
            }).catch(error => {
                if (version !== dataVersion) return;
                if (error.status === 401) setSignedIn(false);
                else if (!background) dataError = error.message;
            }).finally(() => {
                if (version !== dataVersion) return;
                updating = false;
                renderView();
            });
        void request('/bots/activity?view=quests').then(result => {
            if (version !== dataVersion) return;
            quests = result.scores;
            journals = result.journals;
            questsError = '';
        }).catch(error => {
            if (version !== dataVersion) return;
            if (error.status === 401) setSignedIn(false);
            else if (!background) questsError = error.message;
        }).finally(() => {
            if (version !== dataVersion) return;
            questsLoading = false;
            renderView();
        });
        return snapshotsReady;
    }

    async function showBankOverview() {
        const version = ++banksOverviewVersion;
        bankTitle.textContent = 'Bank snapshots';
        banksStatus.textContent = 'Reading bank snapshots…';
        banksPanel.replaceChildren();
        try {
            const saved = await request('/bots/activity?view=banks');
            if (!banksDialog.open || version !== banksOverviewVersion) return;
            banksStatus.textContent = 'Last saved balances';
            const snapshots = new Map(saved.map(snapshot => [snapshot.name, snapshot]));
            const visible = matchingRows();
            banksPanel.innerHTML = visible.length ? table(['Account', 'Coins', 'Stacks', 'Last observed'], visible.map(row => {
                const bank = snapshots.get(row.name);
                const name = escape(row.name);
                return [`<button type="button" class="bank-account" data-bank-account="${name}">${name}</button>`,
                    number(bank?.coins), number(bank?.stacks), escape(labelTime(bank?.at))];
            }), 'Last observed bank balances') : '<p class="empty">No bots match your filters.</p>';
        } catch (error) {
            if (banksDialog.open && version === banksOverviewVersion) banksStatus.textContent = error.message;
        }
    }

    function openBanks() {
        clearTimeout(refresh);
        banksDialog.showModal();
        void showBankOverview();
        document.querySelector('#stock-search').replaceChildren(planButton('Search fleet stock and transfer', () => {
            banksDialog.close();
            void itemDesk.open(deskSelected,'stock');
        }));
    }

    function showSkillStats(name) {
        const snapshot = stats.get(name)?.skills;
        skillStatsGrid.hidden = !snapshot;
        if (!snapshot) {
            skillStatsStatus.textContent = dataError || 'No skill snapshot has been reported.';
            return;
        }
        for (const tile of skillStatsGrid.querySelectorAll('[data-skill-stat]')) {
            const level = snapshot.levels[tile.dataset.skillStat];
            tile.querySelector('dd').textContent = number(level);
        }
        skillStatsTotal.textContent = number(skillTotal(snapshot));
        skillStatsStatus.textContent = `Base levels · Sampled ${labelTime(snapshot.at)}`;
    }

    async function openSkillStats(name) {
        const version = ++skillStatsVersion;
        clearTimeout(refresh);
        skillStatsTitle.textContent = `Skills for ${name}`;
        if (updating && !stats.has(name)) {
            skillStatsGrid.hidden = true;
            skillStatsStatus.textContent = 'Loading skill levels…';
        } else {
            showSkillStats(name);
        }
        skillStatsDialog.showModal();
        if (!updating) return;
        await fleetDataReady;
        if (skillStatsDialog.open && version === skillStatsVersion && signedIn) showSkillStats(name);
    }

    function installFleet() {
        let saved;
        try { saved = JSON.parse(sessionStorage.getItem('fleet-view')); } catch { /* Reset stored preferences. */ }
        installDesk(saved);
        if (saved?.filters?.length >= filterFields.length) {
            filterFields.forEach((field, index) => { field.value = saved.filters[index]; });
        }
        if (saved?.auto === 'false') auto.setAttribute('aria-pressed', 'false');
        if (Number.isInteger(saved?.sort?.key) && saved.sort.key >= 0 && saved.sort.key < skills.length + 5) sort = saved.sort;
        selectTab(tabs.find(tab => tab.getAttribute('aria-controls') === saved?.view) || tabs[0]);
        document.querySelector('#refresh').addEventListener('click', () => void refreshFleet(true));
        document.addEventListener('keydown', event => {
            if (!event.cancelable || event.defaultPrevented || event.isComposing || !event.ctrlKey ||
                event.shiftKey || event.altKey || event.metaKey || event.key.toLowerCase() !== 'r') return;
            event.preventDefault();
            if (!event.repeat) void refreshFleet(true);
        });
        window.addEventListener('resize', () => {
            if (view !== 'quests-panel') return;
            const panel = document.getElementById(view);
            if (questColumnsFor(panel) !== shownQuestColumns) renderView();
        });
        auto.addEventListener('click', () => {
            auto.setAttribute('aria-pressed', auto.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
            saveView();
            scheduleRefresh();
        });
        for (const field of filterFields) {
            field.addEventListener('input', () => { saveView(); renderView(); });
        }
        for (const tab of tabs) {
            tab.addEventListener('click', () => selectTab(tab));
            tab.addEventListener('keydown', event => {
                const index = tabs.indexOf(tab);
                const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length,
                    ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                selectTab(tabs[next], true);
            });
        }
        for (const modal of [banksDialog, commandDialog, skillStatsDialog]) {
            modal.querySelector('[data-close]').addEventListener('click', () => modal.close());
            modal.addEventListener('close', scheduleRefresh);
        }
        skillStatsDialog.addEventListener('close', () => { skillStatsVersion++; });
        banksDialog.addEventListener('close', () => { banksOverviewVersion++; });
        banksPanel.addEventListener('click', event => {
            const account = event.target.closest('[data-bank-account]');
            if (!account) return;
            void itemDesk.open(account.dataset.bankAccount, 'bank');
        });
        document.addEventListener('click', async event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.hasAttribute('data-sort')) {
                const key = Number(button.dataset.sort);
                sort = { key, direction: key === sort.key ? -sort.direction : 1 };
                saveView();
                renderView();
                document.querySelector(`[data-sort="${key}"]`)?.focus();
                return;
            }
            if (button !== banks && !button.matches('[data-bank], [data-inventory], [data-equipment], [data-skill-stats], [data-unlock]')) return;
            await sessionReady;
            if (!signedIn) {
                openSignIn(button.hasAttribute('data-unlock') ? undefined : button);
                return;
            }
            if (button.closest('.split .bot') && !button.dataset.skillStats) {
                return inspectView(button.dataset.bank ? 'bank' : button.dataset.equipment ? 'equipment' : 'inventory');
            }
            if (button.dataset.inventory) {
                void itemDesk.open(button.dataset.inventory);
                return;
            }
            if (button.dataset.skillStats) {
                void openSkillStats(button.dataset.skillStats);
                return;
            }
            if (button === banks) openBanks();
            else if (button.dataset.bank) void itemDesk.open(button.dataset.bank, 'bank');
            else if (button.dataset.equipment) void itemDesk.open(button.dataset.equipment, 'gear');
        });
        scheduleRefresh();
    }

    function refreshFleet(afterChange = false) {
        const displayedSnapshot = document.querySelector('.brand time')?.dateTime;
        if (fleetRefresh) {
            return afterChange || displayedSnapshot !== requestedSnapshot
                ? fleetRefresh.then(() => refreshFleet(afterChange)) : fleetRefresh;
        }
        requestedSnapshot = displayedSnapshot;
        clearTimeout(refresh);
        fleetRefresh = (async () => {
            const url = new URL(window.location.href);
            if (displayedSnapshot) url.searchParams.set('snapshotAfter', String(Date.parse(displayedSnapshot)));
            const response = await fetch(url.pathname + url.search, {
                credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) throw new Error('Fleet refresh failed');
            const next = new DOMParser().parseFromString(await response.text(), 'text/html');
            if (next.querySelector('#dashboard-sign-in-page')) {
                showSignInPage();
                return;
            }
            const nextScript = next.querySelector('script[data-revision]');
            if (!nextScript) throw new Error('Fleet presentation is unavailable');
            if (document.querySelector('dialog[open]:not(#updates-dialog)') || (updatesDialog.open && !afterChange)) return;
            if (nextScript.dataset.revision !== controlsScript.dataset.revision) {
                window.location.reload();
                return;
            }
            updateFleetSnapshot(next, afterChange);
            refreshStatus.hidden = true;
            if (signedIn) {
                fleetDataReady = loadFleetData(true);
                void loadActivityUpdates();
                await fleetDataReady;
            } else {
                const state = await request('/bots/activity?session=status').catch(() => null);
                if (state) {
                    configured = state.configured;
                    if (state.signedIn && !signedIn) setSignedIn(true);
                }
            }
        })().catch(() => {
            setText(refreshStatus, 'Refresh unavailable');
            refreshStatus.hidden = false;
        }).finally(() => {
            fleetRefresh = undefined;
            scheduleRefresh();
        });
        return fleetRefresh;
    }

    function scheduleRefresh() {
        clearTimeout(refresh);
        if (auto.getAttribute('aria-pressed') === 'true') {
            refresh = setTimeout(() => {
                if (document.hidden || document.querySelector('dialog[open]') || document.activeElement === search) scheduleRefresh();
                else void refreshFleet();
            }, refreshMs);
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden || !signedIn) return;
        if (document.querySelector('dialog[open]')) void planReadings.preload(cards.map(card => card.dataset.name));
        else void refreshFleet();
        refreshCommands();
        if (updatesDialog.open) void loadActivityUpdates();
    });

    function showSignInPage() {
        document.body.hidden = true;
        window.location.reload();
    }

    window.addEventListener('pageshow', event => {
        if (event.persisted) showSignInPage();
    });

    function setSignedIn(value) {
        signedIn = value;
        if (!value) { goalDetail.reset(); modern?.dispose(); modern = undefined; }
        account.textContent = value ? 'Sign out' : 'Sign in';
        if (value) {
            const names = cards.map(card => card.dataset.name);
            // Prioritize the selected plan over optional map art and update
            // discovery. Stats and commands still load independently.
            void planReadings.preload(names,false,deskSelected || names[0]).then(() => {
                if (!signedIn || document.hidden) return;
                void loadPlaces();
                void loadActivityUpdates();
            });
            deskCards = false;
            if(view!=='fleet-panel')selectTab(tabs[0]);
            // Establish roster membership before the first item read starts.
            renderView();
            itemDesk.draftBadge();
            fleetDataReady = loadFleetData();
            refreshCommands();
        } else {
            showSignInPage();
            if (monitorDialog.open) monitorDialog.close();
            clearCommandMonitor();
            if (updatesDialog.open) updatesDialog.close();
            if (runtimeDialog.open) runtimeDialog.close();
            clearTimeout(updatesPoll);
            updatesRead?.abort();
            updatesRead = undefined;
            setActivityUpdates(undefined);
            clearTimeout(workerRestartPoll);
            workerRestartRead?.abort();
            workerRestartRead = undefined;
            workerRestartWrite = undefined;
            workerRestartData = undefined;
            workerRestartError = '';
            renderWorkerRestart();
            dataVersion++;
            updating = false;
            stats.clear();
            activityNames = {};
            sessionEvents.length = 0;
            selectedPlans.clear();
            syncSelection();
            for (const panel of document.querySelectorAll('.desk-inspector')) panel.replaceChildren();
            quests = {};
            journals = {};
            questsLoading = false;
            renderView();
        }
    }

    function openSignIn(button) {
        clearTimeout(refresh);
        pendingButton = button;
        password.autocomplete = configured ? 'current-password' : 'new-password';
        password.minLength = configured ? 0 : 12;
        signInSubmit.textContent = configured ? 'Sign in' : 'Set password and sign in';
        const needsLink = !configured && !setupCode;
        signInSubmit.disabled = needsLink;
        password.disabled = needsLink;
        signInMessage.textContent = needsLink ? 'Open your one-time dashboard setup link.'
            : auditPending || button?.matches('#audit-open,[data-audit-bot]') ? 'Sign in to view diagnostics and audit history.'
            : button === monitorButton ? 'Sign in to open the resource monitor.'
            : button?.matches('[data-runtime-bot]') ? 'Sign in to manage this bot’s runtime group.'
            : button === updatesButton ? 'Sign in to review activity updates.' : '';
        signIn.showModal();
    }

    const auditDialog = document.querySelector('#audit-dialog');
    const auditForm = document.querySelector('#audit-filters');
    const auditBot = document.querySelector('#audit-bot');
    const auditTask = document.querySelector('#audit-task');
    const auditDays = document.querySelector('#audit-days');
    const auditViewButtons = [...document.querySelectorAll('[data-audit-mode]')];
    const auditTitle = document.querySelector('#audit-title');
    const auditRunTools = document.querySelector('#audit-run-tools');
    const auditBack = document.querySelector('#audit-back');
    const auditCopy = document.querySelector('#audit-copy');
    const auditSummaryPhase = document.querySelector('#audit-summary-phase');
    const auditSummaryPhaseField = document.querySelector('#audit-summary-phase-field');
    const auditRevision = document.querySelector('#audit-revision');
    const auditPhase = document.querySelector('#audit-phase');
    const auditBaseline = document.querySelector('#audit-baseline');
    const auditBaselineField = document.querySelector('#audit-baseline-field');
    const auditRevisions = document.querySelector('#audit-revisions');
    const auditKind = document.querySelector('#audit-kind');
    const auditClearEvent = document.querySelector('#audit-clear-event');
    const auditOperationBack = document.querySelector('#audit-operation-back');
    const auditEventClock = new Intl.DateTimeFormat('en-US', {
        timeZone: document.currentScript.dataset.timeZone, hour: 'numeric', minute: '2-digit', second: '2-digit',
    });
    const auditStatus = document.querySelector('#audit-status');
    const auditScroll = document.querySelector('#audit-scroll');
    const auditContent = document.querySelector('#audit-content');
    const auditDiagnostics = document.querySelector('#audit-diagnostics');
    const auditApply = auditForm.querySelector('#audit-apply');
    const auditHistoryFields = [...auditForm.querySelectorAll('[data-audit-history]')];
    const auditOlder = document.querySelector('#audit-older');
    let auditLink = new URLSearchParams(location.search);
    let auditPending = auditLink.has('audit');
    let auditRun = '';
    let auditMode = 'insights';
    let auditEvent = '';
    let auditOperation = '';
    let auditShare = '';
    let auditAppliedScope;
    let auditCursor = null;
    let auditVersion = 0;
    let auditRows = [];

    const auditJson = value => `<details><summary>Raw evidence</summary><pre>${escape(JSON.stringify(value, null, 2))}</pre></details>`;
    const auditList = (title, rows, render) => rows?.length
        ? `<section><h3>${title}</h3><ul>${rows.map(render).join('')}</ul></section>` : '';
    const auditTime = at => auditEventClock.format(new Date(at));
    const auditName = (value, task) => value === 'mining-bank-target-confirmed' && task?.startsWith('fish-sharks')
        ? 'shark bank target confirmed' : value.replaceAll('-', ' ');
    const auditDuration = ms => {
        if (!Number.isFinite(ms)) return '—';
        if (ms > 0 && ms < 1000) return number(ms) + ' ms';
        return ms >= 3_600_000 ? `${num.format(Math.round(ms / 36_000) / 100)} h`
            : ms >= 60_000 ? `${num.format(Math.round(ms / 6_000) / 10)} min` : `${num.format(Math.round(ms / 100) / 10)} s`;
    };
    const auditPercent = value => Number.isFinite(value) ? `${num.format(Math.round(value * 1000) / 10)}%` : '—';
    const auditRevisionLabel = revision => revision
        ? `<code title="${escape(revision)}">${escape(revision.slice(0, 10))}</code>` : 'Unreported';
    const auditStatusLabel = status => `<span class="audit-status-badge" data-status="${escape(status)}">${escape(status === 'plan-check' ? 'Plan check' : status)}</span>`;
    const auditTrace = (label, run, phase = '', event = '', kind = '') => run
        ? `<button type="button" class="audit-link" data-audit-run="${escape(run)}" data-audit-phase="${escape(phase ?? '')}"
            data-audit-event="${escape(event)}" data-audit-kind="${escape(kind)}">${escape(label)}</button>`
        : escape(label);

    const auditEventRow = ({ id, at, phase, kind, name, data }, task) => {
        const operation = data.operationId ?? data.parentOperationId;
        const feedback = Array.isArray(data.feedback) ? data.feedback : [];
        const visibility = data.targetAtResult ?? (typeof data.targetVisible === 'boolean'
            ? { visible: data.targetVisible, pickpocketVisible: data.optionVisible } : null);
        return `<li class="audit-row audit-event" data-event-id="${id}" tabindex="-1">
            <small class="audit-event-meta"><time datetime="${new Date(at).toISOString()}" title="${escape(labelTime(at))}">${escape(auditTime(at))}</time>
                <span>${escape(auditName(phase))}</span><span>${escape(auditName(kind))}</span></small>
            <div class="audit-event-title"><strong>${escape(auditName(name, task))}</strong>
                ${data.outcome ? auditStatusLabel(data.outcome) : ''}${Number.isFinite(data.elapsedMs) ? '<small>' + auditDuration(data.elapsedMs) + '</small>' : ''}
                ${operation ? (auditOperation ? '<small>Operation ' + number(operation) + '</small>'
                    : '<button type="button" class="audit-link" data-audit-operation="' + escape(operation) + '">Operation ' + number(operation) + '</button>') : ''}
            </div>
            ${data.message || data.sdk?.message ? '<p>' + escape(data.message || data.sdk.message) + '</p>' : ''}
            ${kind === 'intent' && data.intent ? '<p>' + escape(data.intent) + '</p>' : ''}
            ${visibility ? '<p>Target ' + (visibility.visible ? 'visible' : 'missing') +
                (visibility.visible && typeof visibility.pickpocketVisible === 'boolean'
                    ? ' · option ' + (visibility.pickpocketVisible ? 'visible' : 'missing') : '') + '</p>' : ''}
            ${feedback.map(item => '<p class="audit-feedback">' + escape(item.text) + '</p>').join('')}
            ${auditJson(data)}</li>`;
    };
    const auditRunRow = row => `<li class="audit-row audit-run-row">
        <div><button type="button" class="audit-link" data-audit-run="${escape(row.id)}"
            aria-label="Open ${escape(row.task)} run for ${escape(row.bot)} at ${escape(labelTime(row.started_at))}">${escape(auditName(row.task))}</button>
            ${auditStatusLabel(row.status)}</div>
        <small>${escape(row.bot)} · ${escape(labelTime(row.started_at))} · ${auditRevisionLabel(row.revision)}
            ${row.ended_at ? ' · ' + auditDuration(row.ended_at - row.started_at) : ''}</small>
        ${row.failure_message ? '<p>' + escape(row.failure_message) + '</p>' : ''}</li>`;

    const auditPanel = (title, body) => `<section class="insight-panel"><h3>${title}</h3>${body}</section>`;
    const auditBar = (label, value, amount, max, link = '', tone = '') => `<div class="insight-bar">
        <div class="insight-bar-heading">${link || '<span>' + escape(label) + '</span>'}<strong>${escape(value)}</strong></div>
        <progress class="${tone}" aria-label="${escape(label + ' ' + value)}" value="${amount}" max="${Math.max(1, max)}"></progress></div>`;
    const auditEmpty = message => `<p class="audit-empty">${escape(message)}</p>`;
    const auditMetric = (label, value, note) => `<div><dt>${label}</dt><dd>${value}</dd>${note ? '<p>' + note + '</p>' : ''}</div>`;
    const auditSamples = sample => Object.entries({
        running: sample.running, succeeded: sample.succeeded, failed: sample.failed, stopped: sample.stopped, interrupted: sample.interrupted,
    }).filter(([, count]) => count).map(([status, count]) => `${number(count)} ${status}`).join(' · ');
    const auditScopeLabel = r => [r.scope.bot || 'All bots', r.scope.task ? auditName(r.scope.task) : 'All tasks',
        r.scope.phase && auditName(r.scope.phase)].filter(Boolean).join(' · ');
    const auditPicksPerMinute = r => r.scope.task?.startsWith('pickpocket-') && !r.scope.phase && r.durationMs && r.pickpocket.count
        ? r.pickpocket.successes * 60_000 / r.durationMs : null;
    const auditRate = value => Number.isFinite(value) ? number(Math.round(value * 100) / 100) : '—';
    const auditSearchShare = r => r.durationMs && !r.scope.phase && r.scope.task?.startsWith('pickpocket-')
        ? (r.phases.find(p => p.phase === 'thieving-search')?.duration_ms ?? 0) / r.durationMs : null;
    const pocketLabels = {
        stationary: 'Stationary pickpocketing', following: 'Following a moving target',
        switching: 'Switching targets', returning: 'Returning from bank', positioning: 'Coordinated positioning',
    };
    const pocketPercent = share => share > 0 && share < 0.0001 ? '<0.01%' : num.format(Math.round(share * 10000) / 100) + '%';
    function renderPocketTime(report) {
        const timing = report.pickpocketTime;
        if (!timing) return report.phases.some(p => p.phase === 'thieving-pickpocket')
            ? auditPanel('Pickpocket movement', auditEmpty('No movement samples for these runs.')) : '';
        const { measuredMs, phaseMs, categories } = timing;
        const bars = categories.map(({ category, ticks, ms, share }) => {
            const label = pocketLabels[category];
            const count = number(ticks) + (ticks === 1 ? ' tick' : ' ticks');
            return auditBar(label, auditDuration(ms) + ' · ' + pocketPercent(share), ms, measuredMs,
                `<span>${escape(label)} <small class="pocket-ticks">${count}</small></span>`);
        }).join('');
        const coverage = phaseMs >= measuredMs
            ? `Classified ${auditDuration(measuredMs)} of ${auditDuration(phaseMs)} in the pickpocket phase.`
            : `Classified ${auditDuration(measuredMs)}. The live phase total is still updating.`;
        return auditPanel('Pickpocket movement', `<p class="insight-note">${coverage}
            Percentages use classified time only.</p>${bars}
            <p class="insight-note">Bank returns take priority over switches. Search and stun recovery are separate.
            Gaps and runs without measurements are excluded.</p>`);
    }
    function renderComparison(report, baseline) {
        const revisionTitle = r => auditRevisionLabel(r.scope.revision);
        const attempts = r => r.pickpocket.count ? number(r.pickpocket.successes) + ' / ' + number(r.pickpocket.count) : '—';
        const pickpocketTask = report.scope.task?.startsWith('pickpocket-');
        const timeoutRate = r => r.pickpocket.count ? (r.attempts.find(row => row.name === 'pickpocket-attempt-timeout')?.count ?? 0) / r.pickpocket.count : null;
        const rows = [
            ['Runs', r => number(r.sample.runs)],
            ['Recorded time', r => r.sample.runs ? auditDuration(r.durationMs) : '—'],
        ];
        if (pickpocketTask) rows.push(
            ['Time searching', r => auditPercent(auditSearchShare(r))],
            ['Successful pickpockets', attempts],
            ['Pickpocket success rate', r => auditPercent(r.pickpocket.successRate)],
            ['Successful pickpockets / min', r => auditRate(auditPicksPerMinute(r))],
            ['Pickpocket timeout rate', r => auditPercent(timeoutRate(r))],
        );
        if (report.pickpocketTime || baseline.pickpocketTime) {
            rows.push(['Classified pickpocket time', r => auditDuration(r.pickpocketTime?.measuredMs)]);
            for (const [key, label] of Object.entries(pocketLabels)) {
                rows.push([label, r => {
                    const row = r.pickpocketTime?.categories.find(c => c.category === key);
                    return row ? escape(pocketPercent(row.share)) : '—';
                }]);
            }
        }
        if (Number.isFinite(report.throughput.xpPerHour) || Number.isFinite(baseline.throughput.xpPerHour)) {
            rows.push(['XP / hour', r => Number.isFinite(r.throughput.xpPerHour) ? number(Math.round(r.throughput.xpPerHour)) : '—']);
        }
        return auditPanel('Revision comparison', `<p class="insight-note">Same bot, task, phase and date window. Rates use recorded phase time.</p>
            ${!report.scope.task ? '<p class="insight-note">Choose a task to compare rates for the same activity.</p>' : ''}
            <div class="table-wrap" tabindex="0" aria-label="Revision comparison table">
            <table class="audit-comparison"><thead><tr><th scope="col">Metric</th>
                <th scope="col">Revision ${revisionTitle(report)}</th><th scope="col">Baseline ${revisionTitle(baseline)}</th></tr></thead>
            <tbody>${rows.map(([label, value]) => '<tr><th scope="row">' + label + '</th><td>' + value(report) +
                '</td><td>' + value(baseline) + '</td></tr>').join('')}</tbody></table></div>
            ${!report.sample.runs || !baseline.sample.runs ? auditEmpty('One revision has no matching runs in this scope.') : ''}`);
    }

    function renderInsights(report, baseline) {
        const { sample, durationMs, phases, attempts, pickpocket, throughput, trend, setbacks, failures } = report;
        const scope = escape(auditScopeLabel(report));
        const summary = sample.runs ? `<dl class="audit-metrics">
            ${auditMetric('Runs', number(sample.runs), auditSamples(sample))}
            ${auditMetric('Recorded time', auditDuration(durationMs), phases[0]?.share
                ? escape(auditName(phases[0].phase)) + ' · ' + auditPercent(phases[0].share) : '')}
            ${pickpocket.count ? auditMetric('Pickpocket success', auditPercent(pickpocket.successRate),
                number(pickpocket.successes) + ' / ' + number(pickpocket.count) + ' attempts') : ''}
            ${Number.isFinite(throughput.xpPerHour) ? auditMetric('XP / hour', number(Math.round(throughput.xpPerHour)), 'Across recorded phases') : ''}
            </dl>` : auditEmpty('No runs started in this window. Try a wider date range or clear a filter.');
        const outcomes = [...attempts].sort((a, b) => b.elapsed_ms - a.elapsed_ms || b.count - a.count);
        const totalOutcomes = attempts.reduce((total, row) => total + row.count, 0);
        const dailyMax = Math.max(0, ...trend.days.map(row => row.duration_ms));
        const daily = trend.days.map(row => auditBar(row.date, auditDuration(row.duration_ms), row.duration_ms, dailyMax) +
            `<p class="insight-note">${row.attempts ? number(row.successes) + '/' + number(row.attempts) + ' successful pickpockets · ' : ''}
                ${number(row.setbacks)} setbacks${row.xpPerHour === null ? '' : ' · ' + number(Math.round(row.xpPerHour)) + ' XP/h'}</p>`).join('');
        return `<p class="audit-scope">${scope}${report.scope.revision ? ' · ' + auditRevisionLabel(report.scope.revision) : ''}</p>
            ${baseline ? renderComparison(report, baseline) : ''}${summary}
            <div class="insight-grid">
            ${auditPanel('Time by phase', phases.filter(phase => phase.duration_ms > 0).map(phase =>
                auditBar(auditName(phase.phase), `${auditDuration(phase.duration_ms)} · ${auditPercent(phase.share)}`, phase.duration_ms,
                    durationMs, auditTrace(auditName(phase.phase), phase.run_id, phase.phase))).join('') || '<p>No phase time recorded.</p>')}
            ${renderPocketTime(report)}
            ${auditPanel('Recorded outcomes', outcomes.length ? `<ul>${outcomes.map(row => `<li class="audit-row insight-outcome">
                <div>${auditTrace(auditName(row.name), row.trace_run_id, report.scope.phase, row.name)}
                    ${row.trace_run_id === null ? '<small class="trace-unavailable">Detail expired</small>' : ''}</div>
                <span>${number(row.count)} · ${auditPercent(row.count / totalOutcomes)}</span><strong>${auditDuration(row.elapsed_ms)}</strong>
                </li>`).join('')}</ul>` : '<p>No instrumented attempt outcomes.</p>')}
            ${auditPanel('Setbacks', setbacks.map(row => `<p class="audit-row">${auditTrace(auditName(row.name), row.trace_run_id, row.phase, row.name, 'setback')}
                · ${number(row.count)} across ${number(row.runs)} ${row.runs === 1 ? 'run' : 'runs'} · ${escape(row.task)}
                ${row.trace_run_id === null ? '<small class="trace-unavailable">Detail expired</small>' : ''}
                <br><small>${number(row.successful_runs)} in successful runs · ${number(row.before_later_failure)} before a terminal failure</small></p>`).join('')
                || '<p>No recorded setbacks.</p>')}
            ${auditPanel('Terminal failures', failures.map(row => `<p class="audit-row">${auditTrace(row.step || 'Open failed run', row.run_id, row.phase, '', 'failure')}
                · ${number(row.count)} runs · ${number(row.bots)} bots · ${escape(row.task)}${row.message ? '<br><small>' + escape(row.message) + '</small>' : ''}</p>`).join('')
                || '<p>No recorded terminal failures.</p>')}
            </div>
            ${auditPanel('Daily activity · US Eastern', `<p class="insight-note">Trend coverage starts ${escape(labelTime(trend.coverageStart))}. The current day can be partial.</p>
                ${daily || '<p>No trend data in this window yet.</p>'}`)}`;
    }

    function renderAuditRun(report, rows) {
        const { run, phases, signals, failureEvidence } = report;
        const totalTime = phases.reduce((total, phase) => total + phase.duration_ms, 0);
        const title = auditOperation ? 'Operation ' + number(Number(auditOperation)) : auditEvent ? auditName(auditEvent, run.task) : 'Timeline';
        const phaseLinks = phases.map(phase => `<li class="audit-row"><button type="button" class="audit-link"
            data-run-phase="${escape(phase.phase)}">${escape(auditName(phase.phase))}</button>
            · ${auditDuration(phase.duration_ms)} · ${number(phase.actions)} actions · ${number(phase.setbacks)} setbacks</li>`).join('');
        const signalRows = signals.map(signal => `<li class="audit-row"><button type="button" class="audit-link"
            data-run-event="${escape(signal.name)}" data-run-phase="${escape(signal.phase)}" data-run-kind="${escape(signal.kind)}">${escape(auditName(signal.name, run.task))}</button>
            · ${number(signal.count)}${Number.isFinite(signal.elapsed_ms) ? ' · ' + auditDuration(signal.elapsed_ms) : ''}
            ${signal.evidence ? auditJson(signal.evidence) : ''}</li>`).join('');
        return `<div class="audit-run-meta">${auditStatusLabel(run.status)} <span>${escape(labelTime(run.started_at))}</span>
            <span>Revision ${auditRevisionLabel(run.revision)}</span><span>${auditDuration(totalTime)} recorded</span></div>
            ${run.failure_message ? '<p class="audit-failure">' + escape([run.failure_phase, run.failure_step, run.failure_message].filter(Boolean).join(' · ')) + '</p>' : ''}
            ${failureEvidence.length ? `<details class="audit-run-summary" ${run.status === 'failed' && !rows.length ? 'open' : ''}>
                <summary>Retained failure evidence (${number(failureEvidence.length)})</summary><ul>${failureEvidence.map(row => auditEventRow(row, run.task)).join('')}</ul></details>` : ''}
            ${phases.length || signals.length ? `<details class="audit-run-summary"><summary>Phase totals and recorded outcomes</summary>
                <div class="insight-grid">${phases.length ? auditPanel('Phase totals', '<ul>' + phaseLinks + '</ul>') : ''}
                ${renderPocketTime(report)}
                ${signals.length ? auditPanel('Recorded outcomes', '<ul>' + signalRows + '</ul>') : ''}</div></details>` : ''}
            <section><h3 id="audit-timeline-title">${escape(title)}</h3>
            ${auditOperation ? '<p class="insight-note">Events linked by operation ID, shown in sequence.</p>' : ''}
            ${rows.length ? '<ul class="audit-timeline">' + rows.map(row => auditEventRow(row, run.task)).join('') + '</ul>'
                : auditEmpty(run.details_available < run.detail_count
                    ? 'No matching events remain in the retained timeline. Run totals and saved failure evidence are still available when recorded.'
                    : 'No retained events match this view. Change the event type or phase to see more.')}</section>`;
    }

    function auditScopeParams() {
        const params = new URLSearchParams({ mode: auditMode, days: auditDays.value || '35' });
        if (auditBot.value.trim()) params.set('bot', auditBot.value.trim());
        if (auditTask.value.trim()) params.set('task', auditTask.value.trim());
        if (auditMode !== 'runs' && auditSummaryPhase.value.trim()) params.set('phase', auditSummaryPhase.value.trim());
        if (auditRevision.value.trim()) params.set('revision', auditRevision.value.trim());
        if (auditMode === 'insights' && auditBaseline.value.trim()) params.set('baseline', auditBaseline.value.trim());
        return params;
    }

    function updateAuditLink(scope, more) {
        const params = new URLSearchParams({ audit: '1', ...Object.fromEntries(scope), ...more });
        auditShare = '/bots?' + params;
        history.replaceState(history.state, '', auditShare);
        auditCopy.disabled = false;
        auditCopy.textContent = 'Copy link';
    }

    function renderCommandEvents(events) {
        if (!events.length) return auditEmpty('No temporary command events recorded yet.');
        const groups = new Map();
        for (const event of events) {
            if (!groups.has(event.commandId)) groups.set(event.commandId, []);
            groups.get(event.commandId).push(event);
        }
        const labels = { travel: 'Travel to', trade: 'Trade with', deposit: 'Deposit', withdraw: 'Withdraw' };
        return Array.from(groups.values(), (entries, index) => {
            const latest = entries[0];
            const first = entries.at(-1);
            const outcome = entries.find(({ kind }) => ['succeeded', 'failed', 'uncertain', 'stopped'].includes(kind));
            const duration = Date.parse(latest.at) - Date.parse(first.at);
            const events = entries.slice().reverse().map(({ at, actor, message }) =>
                `<li><time datetime="${escape(at)}" title="${escape(labelTime(at))}">${escape(auditTime(at))}</time>
                    <span>${actor ? `<strong>${escape(actor)} · </strong>` : ''}${escape(message)}</span></li>`).join('');
            return `<details class="audit-run-summary" ${index === 0 ? 'open' : ''}>
                <summary>${escape(labels[first.action] ?? first.action)} · ${escape(labelTime(first.at))}
                    ${outcome ? auditStatusLabel(outcome.kind) : ''} · ${escape(auditDuration(duration))} recorded</summary>
                <ol class="diagnostics-events">${events}</ol></details>`;
        }).join('');
    }

    function renderDiagnostics(reading, history, commandEvents) {
        const { controller, game, manualControl, controlMode, movedAt, gainedXpAt, inventoryChangedAt, lastActivity } = reading ?? {};
        const { client, task, starting, startError, lastTask } = controller ?? {};
        const { player } = game ?? {};
        const gameStates = { live: ['Live', 'active'], stale: ['Stale', 'attention'], offline: ['Offline', 'paused'] };
        const [gameState, tone] = gameStates[game?.availability] ?? ['Unavailable', 'attention'];
        const snapshotAge = Number.isFinite(game?.stateAgeMs) ? `${number(game.stateAgeMs)} ms old at sample` : '';
        const clientState = client ? client.stopping ? 'Stopping' : 'Running' : controller ? 'Stopped' : 'Unknown';
        const clientSince = client?.startedAt ? `Started ${labelTime(client.startedAt)}` : '';
        const activityState = task?.activity ?? task?.name ?? starting ?? (controller ? 'Idle' : 'Unknown');
        const activityDetail = [task?.stopping ? 'Stopping' : starting && !task ? 'Starting' : '',
            task?.startedAt && `Started ${labelTime(task.startedAt)}`].filter(Boolean).join(' · ');
        const metrics = `<dl class="audit-metrics diagnostics-metrics" aria-label="Current status">
            ${auditMetric('Game state', `<span class="${tone}">${gameState}</span>`, snapshotAge)}
            ${auditMetric('Managed client', clientState, clientSince)}
            ${auditMetric('Current activity', escape(activityState), escape(activityDetail))}
        </dl>`;

        const notice = (title, message, severity = 'info') => `<div class="diagnostics-notice" data-severity="${severity}">
            <strong>${title}</strong><p>${escape(message)}</p></div>`;
        const recovery = task?.recovery;
        const notices = [
            startError && notice('Last start error', startError, 'error'),
            recovery && notice('Recovering HP', `Resumes at ${recovery.resumeAt} HP · Since ${labelTime(recovery.since)}`),
            manualControl && notice(controlMode === 'agent' ? 'Agent control' : 'Manual control', 'Fleet Desk lists this bot as offline.', 'manual'),
        ].filter(Boolean);

        const facts = (title, rows) => auditPanel(title, '<dl class="diagnostics-facts">' + rows.map(([label, value]) =>
            `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('') + '</dl>');
        const position = player ? `X ${player.x}, Z ${player.z}${player.plane == null ? '' : ` · Plane ${player.plane}`}` : '—';
        const health = player ? `${player.hp}/${player.maxHp} HP` : '—';
        const combat = typeof player?.inCombat === 'boolean' ? (player.inCombat ? 'In combat' : 'Out of combat') : '—';
        const exit = lastTask ? `${lastTask.name} · Exit code ${lastTask.exitCode} · ${labelTime(lastTask.finishedAt)}` : '—';
        const details = `<div class="insight-grid">
            ${facts('Game snapshot', [['Game tick', number(game?.tick)], ['Position', position], ['Health', health], ['Combat', combat]])}
            ${facts('Controller and activity', [['Controller', controller ? 'Responding' : 'Unavailable'], ['Last task exit', exit],
                ['Last movement', labelTime(movedAt)], ['Last XP gain', labelTime(gainedXpAt)],
                ['Last inventory change', labelTime(inventoryChangedAt)],
                ['Last observed activity', lastActivity ? `${lastActivity.reason} · ${labelTime(lastActivity.at)}` : '—']])}
        </div>`;
        const events = history.length ? '<ol class="diagnostics-events">' + history.map(({ at, message }) =>
            `<li>${at ? `<time datetime="${escape(at)}">${escape(labelTime(at))}</time>` : '<span aria-hidden="true"></span>'}
                <span>${escape(message)}</span></li>`).join('') + '</ol>' : auditEmpty('No events recorded yet.');
        return metrics + (notices.length ? `<div class="diagnostics-notices">${notices.join('')}</div>` : '') + details +
            auditPanel('Temporary command logs', renderCommandEvents(commandEvents)) + auditPanel('Recent events', events);
    }

    async function loadDiagnostics() {
        const version = ++auditVersion;
        const bot = auditBot.value.trim();
        const scope = new URLSearchParams({ mode: 'diagnostics', bot });
        auditAppliedScope = undefined;
        auditTitle.textContent = bot ? `Diagnostics · ${bot}` : 'Diagnostics';
        auditScroll.scrollTop = 0;
        auditOlder.hidden = true;
        auditCopy.disabled = true;
        if (!bot) {
            auditStatus.textContent = 'Choose a bot to view diagnostics.';
            return;
        }
        auditStatus.textContent = 'Loading diagnostics…';
        try {
            const { reading, history = [], commandEvents = [] } = await request('/bots/activity?view=diagnostics&bot=' + encodeURIComponent(bot));
            if (!auditDialog.open || version !== auditVersion) return;
            auditTitle.textContent = `Diagnostics · ${reading?.bot ?? bot}`;
            auditDiagnostics.innerHTML = renderDiagnostics(reading, history, commandEvents);
            auditDiagnostics.hidden = false;
            auditStatus.textContent = 'Sampled ' + labelTime(reading?.checkedAt);
            updateAuditLink(scope, {});
        } catch (error) {
            if (!auditDialog.open || version !== auditVersion) return;
            if (error.status === 401) {
                auditLink = new URLSearchParams({ audit: '1', ...Object.fromEntries(scope) });
                auditPending = true;
                setSignedIn(false);
                auditDialog.close();
                openSignIn();
            } else {
                auditStatus.textContent = error.message;
            }
        }
    }

    async function loadAudit(older = false, firstBefore, firstLimit) {
        const version = ++auditVersion;
        const scope = (auditRun || older) && auditAppliedScope ? auditAppliedScope : auditScopeParams();
        const baseline = scope.get('baseline');
        const params = new URLSearchParams({ view: 'audit', format: 'json', limit: firstLimit || '50' });
        const more = {};
        if (auditRun) {
            const phase = auditPhase.value;
            params.set('run', auditRun);
            more.run = auditRun;
            more.runPhase = phase;
            if (phase) params.set('phase', phase);
            if (auditEvent) params.set('event', more.event = auditEvent);
            if (auditKind.value) params.set('kind', auditKind.value);
            more.kind = auditKind.value || 'all';
            if (auditOperation) params.set('operation', more.operation = auditOperation);
            if (scope.get('bot')) params.set('bot', scope.get('bot'));
        } else {
            for (const [key, value] of scope) params.set(key, value);
        }
        if (older && auditCursor) params.set('before', auditCursor);
        if (firstBefore) params.set('before', more.before = firstBefore);
        if (firstLimit) more.limit = firstLimit;
        const view = auditRun ? 'run details' : scope.get('mode');
        auditStatus.textContent = older ? 'Loading older entries…' : `Loading ${view}…`;
        if (!older) auditCopy.disabled = true;
        auditOlder.disabled = true;
        auditContent.inert = !older;
        auditContent.setAttribute('aria-busy', 'true');
        try {
            const compare = !auditRun && scope.get('mode') === 'insights' && baseline;
            const revision = scope.get('revision')?.toLowerCase();
            if (compare && (!revision || revision.startsWith(baseline.toLowerCase()) || baseline.toLowerCase().startsWith(revision))) {
                throw new Error('Choose two distinct revisions to compare.');
            }
            const report = await request('/bots/activity?' + params);
            if (!auditDialog.open || auditVersion !== version) return;
            auditAppliedScope = scope;
            auditCursor = report.nextBefore;
            auditOlder.hidden = !auditCursor;
            auditOlder.textContent = auditRun ? 'Load older events' : 'Load older runs';
            const revisionScope = scope.get('revision') ? ' · Revision ' + scope.get('revision') : '';
            if (auditRun) {
                const { run } = report;
                const currentPhase = auditPhase.value;
                auditPhase.replaceChildren(new Option('All phases', ''),
                    ...report.phases.map(phase => new Option(auditName(phase.phase), phase.phase)));
                if (currentPhase && !report.phases.some(phase => phase.phase === currentPhase)) {
                    auditPhase.add(new Option(auditName(currentPhase), currentPhase));
                }
                auditPhase.value = currentPhase;
                auditTitle.textContent = run.bot + ' · ' + auditName(run.task);
                const events = report.events.slice().reverse();
                auditRows = older ? [...auditRows, ...events] : events;
                auditStatus.textContent = `${number(auditRows.length)} of ${number(report.matchingEvents)} matching events shown · ${number(run.details_available)} retained`;
                auditContent.innerHTML = renderAuditRun(report, auditOperation ? auditRows.slice().reverse() : auditRows);
                if (older && events.length) auditContent.querySelector(`.audit-timeline [data-event-id="${events[0].id}"]`)?.focus();
            } else if (scope.get('mode') === 'insights') {
                auditStatus.textContent = report.sample.runs ? auditSamples(report.sample) : 'No runs match these filters.';
                auditRevisions.replaceChildren(...report.revisions.map(row => new Option(`${row.revision.slice(0, 10)} · ${row.runs} runs`, row.revision)));
                auditContent.innerHTML = renderInsights(report, report.baseline);
            } else if (scope.get('mode') === 'summary') {
                auditStatus.textContent = report.breakpoints.length || report.totals.length || report.signals.length
                    ? `Runs started within the last ${scope.get('days')} days${revisionScope}` : 'No audit activity matches these filters.';
                auditContent.innerHTML = auditList('Recurring failures', report.breakpoints, point => `<li class="audit-row">
                    <strong>${escape(point.task)}</strong> · ${escape([point.phase, point.step, point.site].filter(Boolean).join(' · '))}
                    <p>${number(point.runs)} runs · ${number(point.bots)} bots · ${escape(point.example_message ?? '')}</p>
                    <small>Revision ${auditRevisionLabel(point.revision)}</small></li>`) +
                auditList('Phase totals', report.totals, phase => `<li class="audit-row">${escape([phase.task, phase.phase, phase.run_outcome].join(' · '))}
                    <p>${number(phase.runs)} runs · ${auditDuration(phase.duration_ms)} · ${number(phase.actions)} actions · ${number(phase.setbacks)} setbacks</p></li>`) +
                auditList('Milestones and setbacks', report.signals, signal => `<li class="audit-row">${escape([signal.task, signal.phase, auditName(signal.name, signal.task)].join(' · '))}
                    <p>${number(signal.count)} occurrences · ${number(signal.before_later_failure)} before a later failure</p>
                    <small>Revision ${auditRevisionLabel(signal.revision)}</small>${auditJson(signal)}</li>`);
            } else {
                auditRows = older ? [...auditRows, ...report.runs] : report.runs;
                auditStatus.textContent = auditRows.length ? `${number(auditRows.length)} runs shown${revisionScope}` : 'No runs match these filters.';
                auditContent.innerHTML = auditList('Runs', auditRows, auditRunRow);
            }
            if (!older) {
                auditScroll.scrollTop = 0;
                updateAuditLink(scope, more);
            }
        } catch (error) {
            if (auditVersion === version) {
                auditStatus.textContent = error.message;
                if (!older) {
                    auditOlder.hidden = true;
                    auditContent.innerHTML = auditEmpty('The requested audit view could not be loaded.');
                    auditScroll.scrollTop = 0;
                }
            }
        } finally {
            if (auditVersion === version) {
                auditOlder.disabled = false;
                auditContent.inert = false;
                auditContent.removeAttribute('aria-busy');
            }
        }
    }

    function updateAuditRunTools() {
        auditOperationBack.hidden = !auditOperation;
        auditPhase.disabled = auditKind.disabled = Boolean(auditOperation);
        auditClearEvent.hidden = !auditEvent || Boolean(auditOperation);
    }

    function showAuditView({ run = '', phase = '', event = '', kind, operation = '', before, limit } = {}) {
        auditRun = run;
        auditEvent = event;
        auditOperation = operation;
        auditKind.value = kind === 'all' ? '' : kind ?? (event ? '' : 'key');
        auditPhase.replaceChildren(new Option('All phases', ''), ...(phase ? [new Option(auditName(phase), phase)] : []));
        auditPhase.value = phase;
        auditRows = [];
        auditCursor = null;
        auditForm.hidden = Boolean(run);
        auditRunTools.hidden = !run;
        auditContent.hidden = !run && auditMode === 'diagnostics';
        auditDiagnostics.hidden = true;
        if (auditContent.hidden) {
            void loadDiagnostics();
            return;
        }
        auditBack.textContent = 'Back to ' + ({ insights: 'Insights', summary: 'Summary', runs: 'runs' })[auditMode];
        updateAuditRunTools();
        auditTitle.textContent = run ? 'Audit run' : 'Activity audit';
        void loadAudit(false, before, limit);
    }

    function openAudit(params) {
        clearTimeout(refresh);
        auditPending = false;
        auditAppliedScope = undefined;
        auditBot.value = params.get('bot') || '';
        auditTask.value = params.get('task') || '';
        auditDays.value = params.get('days') || '35';
        const mode = params.get('mode');
        auditMode = mode === 'diagnostics' && !params.has('run') ? mode
            : ['summary', 'runs'].includes(mode) ? mode : 'insights';
        auditSummaryPhase.value = !params.has('run') || params.has('runPhase') ? params.get('phase') || '' : '';
        auditRevision.value = params.get('revision') || '';
        auditBaseline.value = params.get('baseline') || '';
        showAuditFilters();
        if (!auditDialog.open) auditDialog.showModal();
        showAuditView({ run: params.get('run') || '', phase: params.get('runPhase') ?? params.get('phase') ?? '',
            event: params.get('event') || '', kind: params.get('kind') ?? undefined, operation: params.get('operation') || '',
            before: params.get('before'), limit: params.get('limit') });
    }

    auditForm.addEventListener('submit', event => { event.preventDefault(); showAuditView(); });
    function showAuditFilters() {
        const diagnostics = auditMode === 'diagnostics';
        auditBot.placeholder = diagnostics ? 'Choose a bot' : 'All bots';
        auditApply.textContent = diagnostics ? 'Refresh' : 'Apply';
        for (const field of auditHistoryFields) {
            field.hidden = field.querySelector('input').disabled = diagnostics;
        }
        auditSummaryPhaseField.hidden = auditSummaryPhase.disabled = diagnostics || auditMode === 'runs';
        auditBaseline.disabled = auditBaselineField.hidden = auditMode !== 'insights';
        for (const button of auditViewButtons) button.setAttribute('aria-pressed', String(button.dataset.auditMode === auditMode));
    }
    for (const button of auditViewButtons) button.addEventListener('click', () => {
        auditMode = button.dataset.auditMode;
        showAuditFilters();
        if (auditForm.reportValidity()) showAuditView();
    });
    auditContent.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        const data = button.dataset;
        if (data.auditRun) {
            showAuditView({ run: data.auditRun, phase: data.auditPhase, event: data.auditEvent, kind: data.auditKind || undefined });
            auditBack.focus();
        } else if (data.auditOperation) {
            auditOperation = data.auditOperation;
            updateAuditRunTools();
            void loadAudit();
            auditOperationBack.focus();
        } else if (data.runPhase) {
            auditOperation = '';
            auditPhase.value = data.runPhase;
            auditEvent = data.runEvent || '';
            auditKind.value = data.runKind ?? 'key';
            updateAuditRunTools();
            void loadAudit();
            auditPhase.focus();
        }
    });
    auditCopy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(new URL(auditShare, location.origin).href);
            auditCopy.textContent = 'Link copied';
        } catch { auditCopy.textContent = 'Copy from address bar'; }
    });
    auditDialog.querySelector('[data-close]').addEventListener('click', () => auditDialog.close());
    auditDialog.addEventListener('close', () => {
        auditVersion++;
        auditContent.replaceChildren();
        auditDiagnostics.replaceChildren();
        auditCopy.disabled = true;
        auditOlder.hidden = true;
        if (!auditPending && new URLSearchParams(location.search).has('audit')) history.replaceState(history.state, '', '/bots');
        scheduleRefresh();
    });
    auditOlder.addEventListener('click', () => loadAudit(true));
    auditPhase.addEventListener('change', () => loadAudit());
    auditKind.addEventListener('change', () => loadAudit());
    auditOperationBack.addEventListener('click', () => {
        auditOperation = '';
        updateAuditRunTools();
        void loadAudit();
        auditKind.focus();
    });
    auditClearEvent.addEventListener('click', () => {
        auditEvent = '';
        updateAuditRunTools();
        void loadAudit();
        auditKind.focus();
    });
    document.querySelector('#audit-refresh').addEventListener('click', () => loadAudit());
    auditBack.addEventListener('click', () => {
        if (auditAppliedScope) {
            auditBot.value = auditAppliedScope.get('bot') || '';
            auditTask.value = auditAppliedScope.get('task') || '';
            auditDays.value = auditAppliedScope.get('days') || '35';
            auditSummaryPhase.value = auditAppliedScope.get('phase') || '';
            auditRevision.value = auditAppliedScope.get('revision') || '';
            auditBaseline.value = auditAppliedScope.get('baseline') || '';
        }
        showAuditView();
        auditViewButtons.find(button => button.dataset.auditMode === auditMode)?.focus();
    });
    onButtonClick('#audit-open,[data-audit-bot]', async button => {
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        const bot = button.dataset.auditBot;
        openAudit(new URLSearchParams(bot ? { bot } : {}));
    });

    const sessionReady = request('/bots/activity?session=status')
        .then(state => {
            configured = state.configured;
            setSignedIn(state.signedIn);
            if (auditPending && signedIn) openAudit(auditLink);
            else if ((auditPending || !configured && setupCode) && !signIn.open) openSignIn();
        }).catch(() => {});
    account.addEventListener('click', async () => {
        await sessionReady;
        if (!signedIn) {
            openSignIn();
            return;
        }
        account.disabled = true;
        try {
            await request('/bots/activity?session=logout', {});
            setSignedIn(false);
        } catch (error) {
            openSignIn();
            signInMessage.textContent = error.message;
        } finally {
            account.disabled = false;
        }
    });
    signInForm.querySelector('[type="button"]').addEventListener('click', () => {
        if (!signInSubmit.disabled || password.disabled) signIn.close();
    });
    signIn.addEventListener('cancel', event => {
        if (signInSubmit.disabled && !password.disabled) event.preventDefault();
    });
    signIn.addEventListener('close', () => {
        signInForm.reset();
        pendingButton = undefined;
        if (auditPending && !signedIn) {
            auditPending = false;
            history.replaceState(null, '', '/bots');
        }
        if (!dialog.open && !auditDialog.open) scheduleRefresh();
    });
    signInForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (signInSubmit.disabled) return;
        signInSubmit.disabled = true;
        try {
            await request(configured ? '/bots/activity?session=login' : '/bots/activity?session=setup',
                configured ? { password: password.value } : { password: password.value, code: setupCode });
            configured = true;
            setupCode = undefined;
            setSignedIn(true);
            const button = pendingButton;
            signIn.close();
            if (auditPending) openAudit(auditLink);
            else if (button) button.click();
        } catch (error) {
            signInMessage.textContent = error.message;
        } finally {
            password.value = '';
            signInSubmit.disabled = false;
        }
    });

    onButtonClick('[data-bot][data-action]', async button => {
        await sessionReady;
        if (!signedIn) {
            openSignIn(button);
            return;
        }
        clearTimeout(refresh);
        selected = button;
        const label = button.getAttribute('aria-label') || button.textContent;
        title.textContent = label + ' for ' + button.dataset.bot;
        submit.textContent = label;
        submit.disabled = false;
        message.textContent = '';
        dialog.showModal();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
        if (close.disabled) event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        form.reset();
        if (!signIn.open && !dialog.open) scheduleRefresh();
    });

    async function request(path, payload, signal) {
        const headers = { Accept: 'application/json' };
        const waitForStop = ['stop', 'pause', 'offline', 'clear'].includes(payload?.action) || /view=(?:manual-control|control-mode)/.test(path);
        const timeout = AbortSignal.timeout(waitForStop ? 45000 : 15000);
        const options = {
            headers, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        };
        if (payload !== undefined) {
            headers['Content-Type'] = 'application/json';
            options.method = 'POST';
            options.body = JSON.stringify(payload);
        }
        let response;
        try {
            response = await fetch(path, options);
        } catch {
            signal?.throwIfAborted();
            throw new Error('The control API did not respond. Check the activity before retrying.');
        }
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(result.error || 'The control API could not complete the request.');
            error.status = response.status;
            error.code = result.code;
            if (result.profileCreated && typeof result.bot === 'string') error.createdBot = result.bot;
            throw error;
        }
        if (payload && typeof path === 'string') {
            const params = new URL(path, location.href).searchParams;
            const name = params.get('bot');
            const kind = params.get('view');
            if (['inventory','command','control-mode','manual-control','browser'].includes(kind)) planReadings.invalidateItems();
            if (signedIn && kind === 'plan' && (result.plan || payload.action === 'clear')) {
                planReadings.saved(result.bot || name, result.plan);
            }
            if (name && ['command', 'control-mode', 'manual-control', 'plan', 'browser'].includes(kind)) {
                sessionEvents.unshift({ names: [name, payload.partner].filter(Boolean), at: Date.now(), kind, status:'accepted', id:result.command?.id,
                    label: kind + ' · ' + (payload.action || payload.mode || 'updated') });
                sessionEvents.length = Math.min(100, sessionEvents.length);
            }
        }
        return result;
    }

    function labelTime(value) {
        return value ? diagnosticClock.format(new Date(value)) : '—';
    }

    const groupField = runtimeDialog.querySelector('#runtime-group');
    const assignmentForm = runtimeDialog.querySelector('#runtime-assignment');
    const creationForm = runtimeDialog.querySelector('#runtime-creation');
    const groupStatus = runtimeDialog.querySelector('#runtime-status');
    const groupClose = runtimeDialog.querySelector('#runtime-close');
    const groupNew = runtimeDialog.querySelector('#runtime-new');
    const groupEdit = runtimeDialog.querySelector('#runtime-edit');
    const groupTitle = runtimeDialog.querySelector('#runtime-title');
    const groupSave = runtimeDialog.querySelector('#runtime-save');
    const groupOffline = runtimeDialog.querySelector('#runtime-offline');
    const groupSharing = runtimeDialog.querySelector('#runtime-sharing');
    const groupPending = runtimeDialog.querySelector('#runtime-pending');
    const assignmentTiming = assignmentForm.querySelector('#runtime-assignment-timing');
    const assignmentSafe = assignmentForm.querySelector('#runtime-assignment-safe');
    const assignmentHelp = assignmentForm.querySelector('#runtime-assignment-help');
    const assignmentCompatibility = assignmentForm.querySelector('#runtime-assignment-compatibility');
    const groupMembership = creationForm.querySelector('#runtime-membership');
    const groupMembers = creationForm.querySelector('#runtime-members');
    const groupSafe = creationForm.querySelector('#runtime-safe');
    const groupBackend = creationForm.querySelector('#runtime-backend');
    const groupTiming = creationForm.querySelector('#runtime-timing');
    const groupResults = runtimeDialog.querySelector('#runtime-results');
    let groupTrigger, groupData, groupRequest, groupPoll;
    let groupWriting = false;
    let groupFleetChanged = false;
    let editingRuntimeGroup;
    let awaitingAssignmentGroupId;

    function showGroupTiming() {
        groupTiming.dataset.immediate = String(!groupSafe.checked);
        groupTiming.textContent = groupSafe.checked
            ? 'Running scripts switch at a safe checkpoint, or at their next launch if they have no checkpoint.'
            : 'Running scripts affected by membership or sharing changes will restart immediately.';
    }

    function showGroupResults(results) {
        awaitingAssignmentGroupId = undefined;
        const labels = { queued: 'Queued for a safe checkpoint', relaunching: 'Relaunching', assigned: 'Assigned', failed: 'Failed' };
        groupResults.replaceChildren(...results.map(result => {
            const item = document.createElement('li');
            item.dataset.failed = String(result.status === 'failed');
            item.textContent = [result.bot, labels[result.status], result.message].filter(Boolean).join(' · ');
            return item;
        }));
        groupResults.hidden = !results.length;
    }

    function renderGroupControls() {
        const group = groupData?.groups.find(item => item.id === groupField.value);
        groupSharing.textContent = !groupData ? '' : !group ? 'Dedicated Lite client and SDK task'
            : group.mode === 'client' ? 'Shared Lite client · Dedicated SDK task' : 'Shared Lite client and SDK task';
        groupPending.hidden = !groupData?.pending;
        if (!groupPending.hidden) {
            const label = id => groupData.groups.find(item => item.id === id)?.name ?? 'Dedicated';
            groupPending.textContent = groupData.activeGroupId === groupData.groupId
                ? `Runtime settings change pending for ${label(groupData.groupId)}.`
                : `Currently using ${label(groupData.activeGroupId)}. Move to ${label(groupData.groupId)} pending.`;
        }
        groupField.disabled = groupNew.disabled = !groupData || groupWriting;
        groupEdit.hidden = !(groupData?.canConfigureGroups && group?.revision && Array.isArray(group.members));
        groupEdit.disabled = !!groupRequest;
        const unchanged = groupField.value === (groupData?.groupId ?? '');
        const applyPending = groupData?.canApplyAssignment && groupData.pending && unchanged;
        groupSave.disabled = groupField.disabled || (unchanged && !applyPending);
        groupSave.textContent = applyPending ? 'Apply pending move' : 'Save assignment';
        assignmentTiming.hidden = !groupData?.canApplyAssignment;
        assignmentSafe.disabled = groupWriting;
        assignmentHelp.dataset.immediate = String(!assignmentSafe.checked);
        assignmentHelp.textContent = assignmentSafe.checked
            ? 'The running task switches at a safe checkpoint, or on its next launch if it has no checkpoint.'
            : 'The running task will restart immediately to apply this assignment.';
        assignmentCompatibility.hidden = !groupData || groupData.canApplyAssignment === true;
        groupClose.disabled = groupOffline.disabled = groupWriting;
        runtimeDialog.querySelector('#runtime-handoff').hidden = !groupData?.online || !creationForm.hidden;
        for (const field of creationForm.elements) field.disabled = groupWriting;
        if (groupBackend) {
            const supported = groupData?.canSelectRustLite === true;
            groupBackend.closest('label').hidden = !supported;
            groupBackend.disabled = !supported || groupWriting;
        }
    }

    function showGroupCreation(show, edit) {
        editingRuntimeGroup = show ? edit : undefined;
        creationForm.hidden = !show;
        assignmentForm.hidden = show;
        groupNew.setAttribute('aria-expanded', String(show && !edit));
        groupEdit.setAttribute('aria-expanded', String(show && !!edit));
        groupTitle.textContent = show ? (edit ? `Edit group · ${edit.name}` : 'New runtime group')
            : `Runtime group · ${groupTrigger.dataset.runtimeBot}`;
        groupStatus.textContent = '';
        renderGroupControls();
        if (show) {
            creationForm.reset();
            creationForm.querySelector('#runtime-create').textContent = edit ? 'Save group' : 'Create group';
            creationForm.querySelector('#runtime-removal').hidden = !edit;
            if (edit) {
                creationForm.elements['runtime-name'].value = edit.name;
                creationForm.elements['runtime-mode'].value = edit.mode;
                if (groupBackend && groupData?.canSelectRustLite) groupBackend.value = edit.backend ?? 'bun';
            }
            const members = groupData?.members;
            groupMembership.hidden = !(groupData?.canConfigureGroups && Array.isArray(members));
            creationForm.querySelector('#runtime-compatibility').hidden = !groupMembership.hidden;
            const selected = new Set((edit?.members ?? [groupTrigger.dataset.runtimeBot]).map(name => name.toLowerCase()));
            const names = new Set((groupMembership.hidden ? [] : members).map(member => member.name));
            for (const name of edit?.members ?? []) names.add(name);
            groupMembers.replaceChildren(...[...names].sort((left, right) => left.localeCompare(right)).map(name => {
                const label = document.createElement('label');
                label.className = 'runtime-check';
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.name = 'bot';
                input.value = name;
                input.checked = selected.has(name.toLowerCase());
                label.append(input, name);
                return label;
            }));
            showGroupTiming();
            creationForm.elements['runtime-name'].focus();
        }
        showGroupResults([]);
    }

    async function loadRuntimeGroup(payload) {
        if (groupWriting) return;
        clearTimeout(groupPoll);
        groupRequest?.abort();
        const controller = new AbortController();
        groupRequest = controller;
        groupWriting = !!payload;
        if (payload) {
            showGroupResults([]);
            groupStatus.dataset.error = 'false';
            groupStatus.textContent = payload.action === 'offline' ? 'Taking bot offline…' : 'Saving…';
        }
        renderGroupControls();
        try {
            const url = '/bots/activity?view=runtime-groups&bot=' + encodeURIComponent(groupTrigger.dataset.runtimeBot);
            const data = await request(url, payload, controller.signal);
            if (controller.signal.aborted || !runtimeDialog.open) return;
            if (!Array.isArray(data.groups)) throw new Error('Runtime groups are unavailable on this worker.');
            const selected = !payload && groupData && groupField.value !== (groupData.groupId ?? '')
                ? groupField.value : data.groupId ?? '';
            groupData = data;
            groupField.replaceChildren(new Option('Dedicated', ''), ...data.groups.map(item => new Option(item.name, item.id)));
            groupField.value = selected;
            if (payload || groupResults.hidden) groupStatus.dataset.error = 'false';
            if (payload?.action === 'create' || payload?.action === 'edit') {
                showGroupCreation(false);
                if (payload.bots) {
                    groupFleetChanged = true;
                    const results = data.relaunches ?? [];
                    showGroupResults(results);
                    const failures = results.filter(result => result.status === 'failed').length;
                    const change = payload.action === 'edit' ? 'Group updated' : 'Group created';
                    groupStatus.dataset.error = String(!!failures || !Array.isArray(data.relaunches));
                    groupStatus.textContent = !Array.isArray(data.relaunches) ? `${change}. Bot assignments were not confirmed.`
                        : failures ? `${change}. ${failures} of ${results.length} bots need attention.`
                        : `${change} · ${(data.edited ?? data.created).name}`;
                } else {
                    groupField.value = data.created.id;
                    groupStatus.textContent = 'Group created. Save the assignment to use it for this bot.';
                }
            } else if (payload?.action === 'assign') {
                groupFleetChanged = true;
                groupStatus.textContent = 'Assignment saved.';
                if (payload.relaunch) {
                    const results = data.relaunches ?? [];
                    showGroupResults(results);
                    const result = results.find(item => item.bot.toLowerCase() === groupTrigger.dataset.runtimeBot.toLowerCase());
                    if (!result) {
                        groupStatus.dataset.error = 'true';
                        groupStatus.textContent = 'Assignment saved. The worker did not confirm the handoff.';
                    } else if (result.status === 'failed') {
                        groupStatus.dataset.error = 'true';
                        groupStatus.textContent = 'Assignment saved. The handoff needs attention.';
                    } else if (result.status === 'queued' || result.status === 'relaunching') {
                        awaitingAssignmentGroupId = payload.groupId;
                    }
                }
            } else if (payload?.action === 'offline') {
                groupFleetChanged = true;
                groupStatus.textContent = 'Bot taken offline.';
            } else if (groupResults.hidden) {
                groupStatus.textContent = '';
            }
            if (awaitingAssignmentGroupId !== undefined && data.groupId !== awaitingAssignmentGroupId) {
                showGroupResults([]);
                groupStatus.dataset.error = 'false';
                groupStatus.textContent = 'The saved assignment changed.';
            } else if (awaitingAssignmentGroupId !== undefined && data.online && data.pending === false &&
                data.activeTaskGroupId !== undefined && data.activeGroupId === awaitingAssignmentGroupId) {
                showGroupResults([]);
                groupStatus.dataset.error = 'false';
                groupStatus.textContent = 'Assignment applied.';
            }
        } catch (error) {
            if (controller.signal.aborted || !runtimeDialog.open) return;
            if (error.status === 401) {
                setSignedIn(false);
                openSignIn(groupTrigger);
            } else {
                groupStatus.dataset.error = 'true';
                groupStatus.textContent = error.status === 409 && payload?.action === 'edit'
                    ? error.message + ' Cancel and reopen the group to load its current settings.' : error.message;
            }
        } finally {
            if (groupRequest === controller) {
                groupRequest = undefined;
                groupWriting = false;
                renderGroupControls();
                if (runtimeDialog.open && (payload?.action === 'create' || payload?.action === 'edit') && creationForm.hidden) groupField.focus();
                if (runtimeDialog.open && (groupData?.pending || awaitingAssignmentGroupId !== undefined) && creationForm.hidden)
                    groupPoll = setTimeout(() => void loadRuntimeGroup(), 5000);
            }
        }
    }

    onButtonClick('[data-runtime-bot]', async button => {
        await sessionReady;
        if (!signedIn) { openSignIn(button); return; }
        clearTimeout(refresh);
        groupTrigger = button;
        groupData = null;
        groupFleetChanged = false;
        assignmentSafe.checked = true;
        groupField.replaceChildren(new Option('Dedicated', ''));
        showGroupCreation(false);
        groupStatus.dataset.error = 'false';
        groupStatus.textContent = 'Loading groups…';
        runtimeDialog.showModal();
        void loadRuntimeGroup();
    });
    groupField.addEventListener('change', renderGroupControls);
    assignmentSafe.addEventListener('change', renderGroupControls);
    function openGroupEditor(edit) {
        clearTimeout(groupPoll);
        groupRequest?.abort();
        showGroupCreation(true, edit);
    }
    groupNew.addEventListener('click', () => openGroupEditor());
    groupEdit.addEventListener('click', () => openGroupEditor(groupData.groups.find(item => item.id === groupField.value)));
    creationForm.querySelector('#runtime-cancel').addEventListener('click', () => {
        const button = editingRuntimeGroup ? groupEdit : groupNew;
        showGroupCreation(false);
        button.focus();
        void loadRuntimeGroup();
    });
    groupSafe.addEventListener('change', showGroupTiming);
    creationForm.addEventListener('submit', event => {
        event.preventDefault();
        const payload = { action: editingRuntimeGroup ? 'edit' : 'create', name: creationForm.elements['runtime-name'].value.trim(),
            mode: creationForm.elements['runtime-mode'].value };
        if (groupBackend && groupData?.canSelectRustLite === true) payload.backend = groupBackend.value;
        if (editingRuntimeGroup) {
            payload.groupId = editingRuntimeGroup.id;
            payload.expectedRevision = editingRuntimeGroup.revision;
        }
        if (!groupMembership.hidden) {
            payload.bots = [...groupMembers.querySelectorAll('input:checked')].map(input => input.value);
            payload.relaunch = groupSafe.checked ? 'safe' : 'immediate';
        }
        void loadRuntimeGroup(payload);
    });
    assignmentForm.addEventListener('submit', event => {
        event.preventDefault();
        if (groupSave.disabled) return;
        const payload = { action: 'assign', groupId: groupField.value || null };
        if (groupData?.canApplyAssignment) payload.relaunch = assignmentSafe.checked ? 'safe' : 'immediate';
        void loadRuntimeGroup(payload);
    });
    groupOffline.addEventListener('click', () => {
        if (window.confirm(`Take ${groupTrigger.dataset.runtimeBot} offline? Its task will stop, its running plan will pause, and its game session will close.`))
            void loadRuntimeGroup({ action: 'offline' });
    });
    groupClose.addEventListener('click', () => runtimeDialog.close());
    runtimeDialog.addEventListener('cancel', event => { if (groupWriting) event.preventDefault(); });
    runtimeDialog.addEventListener('close', () => {
        clearTimeout(groupPoll);
        groupRequest?.abort();
        if (groupFleetChanged) void refreshFleet(true);
        else scheduleRefresh();
    });

    const updatesUrl = '/bots/activity?view=updates';
    const workerRestartUrl = '/bots/activity?view=worker-restart';
    const updateLabels = { runtime: 'Runtime restart needed', review: 'Review required', available: 'Update available', current: 'Current' };
    const workerRestartLabels = { legacy: 'Fleet Desk worker', supervisor: 'Fleet Desk supervisor', runtime: 'bot runtime' };
    const workerRestartMessages = {
        idle: () => '',
        restarting: name => `Restarting the ${name}…`,
        restarted: name => `The ${name} restarted.`,
        failed: name => `Fleet Desk could not confirm that the ${name} restarted.`,
    };
    const workerRestartReadError = 'Could not check the worker restart status.';
    let updatesData;
    let updatesRendered;
    let updatesRead;
    let updatesPoll;
    let updatesBusy = false;
    let updatesLoadFailed = false;
    let workerActivationNeeded = false;
    let workerRestartData;
    let workerRestartRead;
    let workerRestartWrite;
    let workerRestartPoll;
    let workerRestartError = '';

    const canRequestUpdate = row => row.state === 'running' && row.status === 'available' && row.checkpoint === 'supported';

    function updateSettingsList(settings) {
        const list = node('dl', '', 'update-settings');
        const { finish, requirements, options, configurationVersion: _version, ...other } = settings ?? {};
        const values = {
            ...(finish && { 'Finish when': finishLabel(finish) }),
            ...(requirements?.length && { Prerequisites: requirements.map(requirementLabel).join(' · ') }),
            ...other, ...options,
        };
        for (const [key, value] of Object.entries(values)) {
            const words = key.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ');
            const label = key === 'banking' ? 'Bank loot and restock food' : words.charAt(0).toUpperCase() + words.slice(1);
            const displayValue = typeof value === 'boolean' ? (value ? 'On' : 'Off')
                : value === null ? 'None' : typeof value === 'object' ? JSON.stringify(value) : String(value);
            list.append(node('dt', label), node('dd', displayValue));
        }
        return list;
    }

    function setUpdatesStatus(message = '', error = false) {
        setText(updatesStatus, message);
        updatesStatus.dataset.error = String(error);
    }

    function activityUpdateError(error) {
        const open = updatesDialog.open;
        if (error.status === 401) {
            setSignedIn(false);
            if (open && !signIn.open) openSignIn(updatesButton);
        } else if (open) {
            setUpdatesStatus(error.message, true);
        }
    }

    function adapterLabel(placement) {
        if (!placement) return '';
        const mode = { adapter: 'Lite adapter', sdk: 'SDK worker', dedicated: 'Dedicated' }[placement.mode];
        if (!mode) return '';
        const versions = placement.runtime && placement.task && placement.runtime !== placement.task
            ? ' · runtime ' + placement.runtime.slice(0, 8) + ' / task ' + placement.task.slice(0, 8) : '';
        return mode + (placement.reason && placement.mode !== 'dedicated' ? ' · ' + placement.reason : '') + versions;
    }

    function renderUpdates() {
        const rows = updatesData?.rows ?? [];
        const busy = updatesBusy || workerRestartPending();
        updatesAll.disabled = busy || !rows.some(canRequestUpdate);
        updatesList.setAttribute('aria-busy', String(busy));
        renderWorkerRestart();
        if (updatesRendered === updatesData) {
            for (const button of updatesList.querySelectorAll('button')) button.disabled = busy;
            return;
        }
        updatesRendered = updatesData;
        const affected = rows.filter(row => row.status !== 'current' || row.checkpoint === 'waiting').length;
        setText(updatesSummary, !updatesData ? '' : !rows.length ? 'No running or queued activities.'
            : affected ? `${affected} ${affected === 1 ? 'activity needs' : 'activities need'} attention` : 'All activities are current.');
        const focus = updatesList.contains(document.activeElement) ? document.activeElement : undefined;
        const context = focus?.dataset;
        const order = Object.keys(updateLabels);
        const items = [...rows].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) ||
            a.bot.localeCompare(b.bot) || a.index - b.index).map(row => {
            const item = node('li', '', 'update-row');
            const heading = node('div', '', 'update-heading');
            const waiting = row.checkpoint === 'waiting';
            const label = waiting && row.status === 'current' ? 'Update pending' : updateLabels[row.status];
            const badge = node('span', label, 'update-status');
            badge.dataset.updateStatus = row.status;
            heading.append(node('h3', `${row.bot} · ${row.label}`), badge);
            const meta = node('p', row.standalone ? 'Running' : `${row.state === 'running' ? 'Running' : 'Queued'} · Step ${row.index + 1}`, 'update-meta');
            if (row.fromRevision) {
                meta.append(' · ', node('code', row.fromRevision.slice(0, 8)));
                if (waiting && row.targetRevision) meta.append(' → pending ', node('code', row.targetRevision.slice(0, 8)));
                if (waiting && row.targetRevision !== updatesData.revision) meta.append(' · latest ', node('code', updatesData.revision.slice(0, 8)));
                if (!waiting && row.status !== 'current' && row.fromRevision !== updatesData.revision) meta.append(' → ', node('code', updatesData.revision.slice(0, 8)));
            }
            if (row.placement) meta.append(' · ', adapterLabel(row.placement));
            item.append(heading, meta);
            if (row.reason) item.append(node('p', row.reason, 'update-reason'));
            if (row.status === 'review') {
                const settings = updateSettingsList(row.settings);
                if (settings.childElementCount) item.append(node('small', 'Saved settings'), settings);
            }
            const actions = node('div', '', 'update-actions');
            const action = (label, command, run) => {
                const button = planButton(label, run, `${label} for ${row.bot}, step ${row.index + 1}`);
                button.dataset.updateAction = command;
                button.dataset.updateRow = JSON.stringify([row.bot, row.index, row.state]);
                button.disabled = busy;
                actions.append(button);
            };
            if (row.status === 'review' && row.checkpoint !== 'waiting') {
                action(row.standalone ? 'Open plan' : 'Review settings', 'review', () => {
                    updatesDialog.close();
                    openPlan(row.bot, row.standalone ? undefined : { ...row, revision: updatesData.revision });
                });
            } else if (row.state === 'running' && row.checkpoint === 'waiting') {
                actions.append(node('small', 'Waiting for a safe point'));
                action('Cancel update', 'cancel', () => void submitActivityUpdate('cancel', row));
            } else if (row.state === 'running' && row.status === 'available') {
                if (canRequestUpdate(row)) action('Update when safe', 'request', () => void submitActivityUpdate('request', row));
                else actions.append(node('small', 'Manual update required'));
                action('Update now', 'now', () => {
                    if (window.confirm(`Restart the ${row.label} activity for ${row.bot} now?`)) void submitActivityUpdate('now', row);
                });
            }
            if (actions.childNodes.length) item.append(actions);
            return item;
        });
        updatesList.replaceChildren(...items);
        if (context?.updateAction && updatesDialog.open) {
            const button = [...updatesList.querySelectorAll('button')].find(candidate =>
                candidate.dataset.updateAction === context.updateAction && candidate.dataset.updateRow === context.updateRow);
            (button ?? updatesDialog.querySelector('#updates-close')).focus({ preventScroll: true });
        }
    }

    function setActivityUpdates(data) {
        workerActivationNeeded = Boolean(data && (typeof data.revision !== 'string' || !Array.isArray(data.rows)));
        if (workerActivationNeeded) {
            renderWorkerRestart();
            throw new Error('Activity updates become available after the Fleet Desk worker is activated.');
        }
        if (JSON.stringify(data) !== JSON.stringify(updatesData)) updatesData = data;
        const rows = updatesData?.rows ?? [];
        const affected = rows.filter(row => row.status !== 'current' || row.checkpoint === 'waiting').length;
        updatesButton.dataset.updateStatus = rows.some(row => row.status === 'review' || row.status === 'runtime') ? 'review' : affected ? 'available' : '';
        updatesButton.setAttribute('aria-label', affected ? `Updates (${affected})` : 'Updates');
        setText(updatesCount, affected ? String(affected) : '');
        setHidden(updatesCount, !affected);
        if (updatesDialog.open) renderUpdates();
    }

    function scheduleUpdatesPoll() {
        clearTimeout(updatesPoll);
        if (updatesDialog.open && signedIn) {
            const delay = updatesData?.rows.some(row => row.checkpoint === 'waiting') ? 3000 : refreshMs;
            updatesPoll = setTimeout(loadActivityUpdates, delay);
        }
    }

    async function loadActivityUpdates() {
        if (!signedIn || document.hidden || updatesBusy || updatesRead || workerRestartPending()) return;
        const read = new AbortController();
        updatesRead = read;
        try {
            const data = await request(updatesUrl, undefined, read.signal);
            if (updatesRead !== read || !signedIn) return;
            setActivityUpdates(data);
            if (updatesLoadFailed || updatesStatus.textContent === 'Checking for updates…') setUpdatesStatus();
            updatesLoadFailed = false;
        } catch (error) {
            if (read.signal.aborted || updatesRead !== read) return;
            updatesLoadFailed = updatesDialog.open;
            activityUpdateError(error);
        } finally {
            if (updatesRead === read) {
                updatesRead = undefined;
                scheduleUpdatesPoll();
            }
        }
    }

    async function submitActivityUpdate(action, row) {
        if (updatesBusy || !updatesData || workerRestartPending()) return;
        const payload = { action, revision: updatesData.revision,
            ...(row && { bot: row.bot, index: row.index, planRevision: row.planRevision, runId: row.runId }) };
        updatesRead?.abort();
        updatesRead = undefined;
        clearTimeout(updatesPoll);
        updatesBusy = true;
        updatesLoadFailed = false;
        renderUpdates();
        setUpdatesStatus(action === 'now' ? 'Restarting the activity…' : 'Requesting updates…');
        try {
            const data = await request(updatesUrl, payload);
            if (!signedIn) return;
            setActivityUpdates(data);
            if (action === 'compatible' && Number.isInteger(data.scheduled)) {
                const skipped = data.skipped ?? [];
                const reasons = skipped.map(item => item.bot + ' · ' + item.reason).join(' · ');
                setUpdatesStatus(`${data.scheduled} scheduled. ` + (skipped.length ? `${skipped.length} skipped. ${reasons}` : ''), skipped.length > 0);
            } else setUpdatesStatus(action === 'now' ? 'Restart requested.' : action === 'cancel' ? 'Update cancelled.' : 'Updates requested.');
        } catch (error) {
            activityUpdateError(error);
        } finally {
            updatesBusy = false;
            if (updatesDialog.open) renderUpdates();
            void loadActivityUpdates();
        }
    }

    function workerRestartPending() {
        return Boolean(workerRestartWrite) || workerRestartData?.state === 'restarting';
    }

    function workerRestartAvailable(target) {
        return target === 'legacy' ? !!workerRestartData?.available && !workerRestartData.targets?.length
            : !!workerRestartData?.targets?.includes(target);
    }

    function renderWorkerRestart() {
        const available = signedIn && workerRestartButtons.some(button => workerRestartAvailable(button.dataset.restartTarget));
        const state = workerRestartData?.state ?? 'idle';
        const label = workerRestartLabels[workerRestartData?.target ?? 'legacy'];
        const note = signedIn ? workerRestartError || (available ? workerRestartMessages[state](label)
            : workerActivationNeeded && workerRestartData
                ? 'The restart button needs to be enabled on this host.' : '') : '';
        setHidden(workerRestart, !(available || note));
        for (const button of workerRestartButtons) {
            setHidden(button, !signedIn || !workerRestartAvailable(button.dataset.restartTarget));
            button.disabled = workerRestartPending() || updatesBusy;
        }
        workerRestartStatus.dataset.error = String(Boolean(workerRestartError) || state === 'failed');
        setText(workerRestartStatus, note);
    }

    function acceptWorkerRestartStatus(data) {
        if (typeof data.available !== 'boolean' || !Object.hasOwn(workerRestartMessages, data.state) ||
            (data.target !== undefined && !Object.hasOwn(workerRestartLabels, data.target)) ||
            (data.targets !== undefined && (!Array.isArray(data.targets) ||
                data.targets.some(target => target !== 'supervisor' && target !== 'runtime')))) {
            throw new Error('Worker restart status is unavailable.');
        }
        const wasRestarting = workerRestartData?.state === 'restarting';
        if (workerRestartData?.state !== data.state || workerRestartData?.available !== data.available ||
            workerRestartError === workerRestartReadError) workerRestartError = '';
        workerRestartData = data;
        if (updatesDialog.open) renderUpdates();
        if (wasRestarting && data.state !== 'restarting') {
            if (data.state === 'restarted') void refreshFleet(true);
            void loadActivityUpdates();
        }
    }

    function scheduleWorkerRestartPoll() {
        clearTimeout(workerRestartPoll);
        if (!signedIn) return;
        if (workerRestartData?.state === 'restarting') workerRestartPoll = setTimeout(loadWorkerRestart, 2000);
        else if (updatesDialog.open) workerRestartPoll = setTimeout(loadWorkerRestart, refreshMs);
    }

    async function loadWorkerRestart() {
        if (!signedIn || workerRestartRead || workerRestartWrite) return;
        const read = new AbortController();
        workerRestartRead = read;
        try {
            const data = await request(workerRestartUrl, undefined, read.signal);
            if (workerRestartRead === read && signedIn) acceptWorkerRestartStatus(data);
        } catch (error) {
            if (workerRestartRead !== read || read.signal.aborted) return;
            if (error.status === 401) activityUpdateError(error);
            else if (updatesDialog.open) {
                workerRestartError ||= workerRestartReadError;
                renderWorkerRestart();
            }
        } finally {
            if (workerRestartRead === read) {
                workerRestartRead = undefined;
                scheduleWorkerRestartPoll();
            }
        }
    }

    async function restartWorker(target) {
        if (!signedIn || !workerRestartAvailable(target) || workerRestartPending() || updatesBusy) return;
        const label = workerRestartLabels[target];
        const impact = target === 'supervisor' ? 'Bots keep running.'
            : 'Active bot tasks will be interrupted. Saved running plans resume after startup.';
        if (!window.confirm(`Restart the ${label}? ${impact}`)) return;
        clearTimeout(workerRestartPoll);
        workerRestartRead?.abort();
        workerRestartRead = undefined;
        clearTimeout(updatesPoll);
        updatesRead?.abort();
        updatesRead = undefined;
        const write = {};
        workerRestartWrite = write;
        workerRestartError = '';
        renderUpdates();
        setText(workerRestartStatus, `Requesting a restart of the ${label}…`);
        try {
            const data = await request(workerRestartUrl, { action: 'restart', ...(target !== 'legacy' && { target }) });
            if (workerRestartWrite === write && signedIn) acceptWorkerRestartStatus(data);
        } catch (error) {
            if (workerRestartWrite !== write || !signedIn) return;
            if (error.status === 401) activityUpdateError(error);
            else workerRestartError = error.message;
        } finally {
            if (workerRestartWrite === write) {
                workerRestartWrite = undefined;
                if (updatesDialog.open) renderUpdates();
                if (workerRestartData?.state === 'restarting') scheduleWorkerRestartPoll();
                else {
                    void loadWorkerRestart();
                    void loadActivityUpdates();
                }
            }
        }
    }

    updatesButton.addEventListener('click', async () => {
        await sessionReady;
        if (!signedIn) { openSignIn(updatesButton); return; }
        if (updatesDialog.open) return;
        clearTimeout(refresh);
        updatesLoadFailed = false;
        setUpdatesStatus(updatesData ? '' : 'Checking for updates…');
        updatesDialog.showModal();
        renderUpdates();
        void loadActivityUpdates();
        void loadWorkerRestart();
    });
    updatesAll.addEventListener('click', () => void submitActivityUpdate('compatible'));
    for (const button of workerRestartButtons) {
        button.addEventListener('click', () => void restartWorker(button.dataset.restartTarget));
    }
    updatesDialog.querySelector('#updates-close').addEventListener('click', () => updatesDialog.close());
    updatesDialog.addEventListener('close', () => {
        clearTimeout(updatesPoll);
        scheduleWorkerRestartPoll();
        scheduleRefresh();
    });

    const monitorField = name => monitorDialog.querySelector(`#monitor-${name}`);
    const monitorSubject = monitorField('subject');
    const monitorPathfinderOption = monitorSubject.querySelector('option[value="shared"]');
    const monitorOverlay = monitorField('overlay-pathfinder');
    const monitorCanvas = monitorField('chart');
    const monitorHover = monitorField('chart-hover');
    const monitorTable = monitorField('process-table');
    const monitorClock = new Intl.DateTimeFormat('en-US', {
        timeZone: controlsScript.dataset.timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const monitorTimestamp = at => `${monitorClock.format(at)}.${String(at % 1000).padStart(3, '0')}`;
    const monitorLabels = { client: 'Lite client', task: 'SDK task', pathfinder: 'Pathfinder', 'toolkit-planner': 'Toolkit route planner', all: 'All bots' };
    const monitorColors = { client: '#a6d185', task: '#e1b56b', pathfinder: '#91badd', 'toolkit-planner': '#c6a7df', all: '#a6d185' };
    const monitorKinds = ['client', 'task', 'pathfinder', 'toolkit-planner'];
    const monitorBotKey = bot => `bot:${bot}`;
    const monitorBots = process => process.bots ?? (process.bot ? [process.bot] : []);
    const monitorKey = process => process.kind === 'pathfinder' ? 'shared'
        : process.kind === 'toolkit-planner' ? 'toolkit'
            : process.groupName ? `group:${process.groupName}` : monitorBotKey(process.bot);
    const monitorGroup = key => key === 'shared' ? 'Shared pathfinder'
        : key === 'toolkit' ? 'Shared toolkit planner' : key.slice(key.indexOf(':') + 1);
    const monitorProcessLabel = (kind, shared) => shared ? `Shared ${monitorLabels[kind]}` : monitorLabels[kind];
    const monitorRss = bytes => Number.isFinite(bytes) ? `${num.format(Math.round(bytes / 1048576))} MiB` : '—';
    const monitorDiskSize = bytes => bytes >= 1073741824 ? `${(bytes / 1073741824).toFixed(1)} GiB` : monitorRss(bytes);
    const monitorCpu = percent => Number.isFinite(percent) ? `${percent.toFixed(1)}%` : '—';
    const plannerMarkerColor = '#df9cff';
    const monitorStalls = host => `Memory stalls ${monitorCpu(host.memoryFullAvg10)} · I/O stalls ${monitorCpu(host.ioFullAvg10)} (10s avg) · CPU steal ${monitorCpu(host.stealPercent)}`;
    const monitorPlanners = count => Number.isSafeInteger(count) ? `${num.format(count)} live route planner${count === 1 ? '' : 's'} reported` : '—';
    let monitorData;
    monitorTerminal(monitorDialog, request, () => monitorData);
    let monitorMetric = 'cpu';
    let monitorWindow = 30;
    let monitorTimer;
    let monitorRequest;
    let monitorCopyTimer;
    let monitorChart;
    let monitorCursorAt;

    function monitorStatus(message) {
        const status = monitorField('status');
        setText(status, message || 'VPS process usage by bot and PID');
        status.dataset.notice = String(Boolean(message));
    }

    function monitorTotal(processes, property) {
        if (!Number.isFinite(monitorData?.sampledAt)) return null;
        if (processes.some(process => !Number.isFinite(process[property]))) return null;
        return processes.reduce((sum, process) => sum + process[property], 0);
    }

    const cpuReason = {
        capacity: 'above core capacity', steal: 'above available CPU after steal',
        execution: 'above host execution', timing: 'counter timing mismatch',
        'no-host': 'missing host counters', partial: 'incomplete process data',
    };
    const peaks = monitorField('peaks');
    const peakSelect = monitorField('peak-select');
    let peakRequest;
    let recorded = [];
    function renderPeak() {
        const item = recorded[peakSelect.selectedIndex];
        const detail = monitorField('peak-detail');
        detail.replaceChildren();
        if (!item) return;
        const { peak, before, after } = item;
        const bots = new Map();
        for (const process of peak.processes) {
            for (const worker of process.workers ?? []) {
                const row = bots.get(worker.bot) ?? {};
                bots.set(worker.bot, row);
                const find = sample => sample?.processes.find(p => p.pid === process.pid && p.startedAt === process.startedAt)
                    ?.workers?.find(w => w.bot === worker.bot && w.kind === worker.kind);
                const next = find(item.covering);
                const matched = [next, worker].find(w => {
                    const end = w?.profile?.measuredAt ?? w?.profile?.sampledAt;
                    return end >= peak.at && end - w.profile.intervalMs <= peak.at;
                });
                const profile = matched?.profile;
                const ms = n => Number.isFinite(n) ? n.toFixed(2) + ' ms' : '—';
                const cost = profile ? monitorCpu(profile.cpuPercent) + ' · ' + ms(profile.cpuMsPerTick) + '/tick' : '—';
                if ((worker.kind ?? process.kind) === 'task') {
                    const prev = find(before)?.heapBytes, end = find(after)?.heapBytes;
                    row.heap = Number.isFinite(prev) && Number.isFinite(end)
                        ? (end > prev ? '+' : '') + ((end - prev) / 1048576).toFixed(1) + ' MiB' : '—';
                    const s = profile?.sdkStages;
                    if (s) {
                        const lines = [
                            'Elapsed time over ' + ms(profile.intervalMs) + ' · stages can overlap',
                            s.frames + ' frames · parse ' + ms(s.parseMs) + ' · reconstruct ' + ms(s.patchMs),
                            'Listeners ' + ms(s.listenersMs) + ' · ' + s.dispatches + ' action sends ' + ms(s.dispatchMs),
                            s.auditLines + ' audit lines ' + ms(s.auditMs) + ' · ' + s.auditBatches + ' batches ' + ms(s.postMs),
                            'Heap used ' + monitorRss(matched.heapBytes) + ' · capacity ' + monitorRss(profile.heapTotal) +
                                ' · external ' + monitorRss(profile.externalBytes),
                        ];
                        row.sdk = '<details><summary>SDK timings · ' + profile.ticks + ' ticks</summary><p>' +
                            lines.map(escape).join('<br>') + '</p></details>';
                    }
                    row.task = [profile?.activity, cost, profile?.operation && profile.operation + ' ' + ms(profile.operationCpuMs)]
                        .filter(Boolean).join(' · ');
                } else {
                    row.client = cost;
                    if (profile?.stages) {
                        const labels = { character: 'Character', collision: 'Collision and reachability',
                            locations: 'Location scan', entities: 'NPCs and players', other: 'Other state', output: 'Tick output' };
                        row.stages = '<details><summary>Stage timings · ' + profile.ticks + ' ticks</summary>' +
                            '<p>Reported CPU / elapsed time over ' + ms(profile.intervalMs) + '</p>' +
                            Object.entries(labels).map(([key, label]) => {
                                const stage = profile.stages[key];
                                return label + ' ' + ms(stage?.cpuMs) + ' / ' + ms(stage?.wallMs);
                            }).join('<br>') + '</details>';
                    }
                    if (Number.isFinite(profile?.peakStateMs)) {
                        row.client += ' · state ' + ms(profile.stateCpuMs) + ' · peak ' + ms(profile.peakStateMs) +
                            ' at tick ' + profile.peakStateTick + ' · ' + profile.packets + ' packets · ' + profile.skippedReads + ' reads avoided';
                    }
                }
            }
        }
        const processes = peak.processes.map(p => (p.groupName || p.bot || p.kind) + ' PID ' + p.pid + ' · ' +
            (p.rawCpuPercent == null ? monitorCpu(p.cpuPercent) : 'raw ' + monitorCpu(p.rawCpuPercent)) + ' · ' + monitorRss(p.rssBytes) +
            (p.delayedMs ? ' · read delayed ' + Math.round(p.delayedMs) + ' ms' : '')).join(' / ');
        const rows = [...bots].map(([name, row]) => '<tr><td>' + escape(name) + '</td><td>' + escape(row.client ?? '—') + (row.stages ?? '') +
            '</td><td>' + escape(row.task ?? '—') + (row.sdk ?? '') + '</td><td>' + escape(row.heap ?? '—') + '</td></tr>');
        const host = peak.host;
        const note = (host?.cpuIssue ? 'Fleet CPU excluded · ' + cpuReason[host.cpuIssue] + '. ' : '') +
            'Host busy ' + monitorCpu(host?.cpu?.busyPercent) + ' · steal ' + monitorCpu(host?.stealPercent);
        const sdkHosts = peak.processes.flatMap(p => {
            const covering = item.covering?.processes.find(q => q.pid === p.pid && q.startedAt === p.startedAt);
            const h = [covering?.sdkHost, p.sdkHost].find(s => s && s.measuredAt >= peak.at &&
                s.measuredAt - s.intervalMs <= peak.at);
            if (!h) return [];
            const ms = n => Number.isFinite(n) ? n.toFixed(2) + ' ms' : '—';
            const lines = ['Process CPU ' + ms(h.cpuMs) + ' · main thread ' + ms(h.mainMs) + ' over ' + ms(h.intervalMs)];
            if (h.memoryAt) lines.push('Memory sampled at ' + new Date(h.memoryAt).toLocaleTimeString() + ' · totals overlap',
                'Anonymous ' + monitorRss(h.anonymousBytes) + ' · PSS ' + monitorRss(h.pssBytes) +
                    ' · private dirty ' + monitorRss(h.privateDirtyBytes),
                'mimalloc allocated ' + monitorRss(h.allocatedBytes) + ' · committed ' + monitorRss(h.committedBytes));
            return ['<details><summary>SDK host · PID ' + escape(String(p.pid)) + ' · ' + escape(String(h.workers)) +
                ' workers</summary><p>' + lines.map(escape).join('<br>') + '</p></details>'];
        }).join('');
        const adapters = peak.processes.flatMap(p => {
            const covering = item.covering?.processes.find(q => q.pid === p.pid && q.startedAt === p.startedAt);
            const a = [covering?.adapter, p.adapter].find(s => s && s.measuredAt >= peak.at &&
                s.measuredAt - s.intervalMs <= peak.at);
            if (!a) return [];
            const ms = n => Number.isFinite(n) ? n.toFixed(2) + ' ms' : '—';
            const lines = [
                'Bun adapter · PID ' + p.pid + ' · ' + Math.round(a.intervalMs) + ' ms interval',
                'CPU ' + ms(a.cpuMs) + ' · main thread ' + ms(a.mainMs) + ' · max event loop delay ' + ms(a.maxLagMs),
                'Heap ' + monitorRss(a.heapBytes) + ' · change ' + (a.heapChange / 1048576).toFixed(2) +
                    ' MiB · external ' + monitorRss(a.externalBytes),
                'Rust input ' + a.frames + ' ticks · ' + a.nativeChars + ' characters · parse ' + ms(a.parseMs),
                'Row updates ' + a.rowFrames + ' · ' + a.reused + ' reused · ' + a.changed + ' replaced',
                'Roster ' + a.rosterFull + ' full · ' + a.rosterDelta + ' incremental · send ' + ms(a.ipcMs),
                'SDK ' + a.sdkFrames + ' frames · ' + a.sdkRows + ' with row updates · ' + a.sdkChars +
                    ' characters · encode ' + ms(a.stringifyMs) + ' · send ' + ms(a.sendMs),
            ];
            return ['<details><summary>' + escape(lines[0]) + '</summary><p>' +
                lines.slice(1).map(line => escape(line)).join('<br>') + '</p></details>'];
        }).join('');
        detail.innerHTML = '<p>' + escape(note) + '</p><p>' + escape(processes) + '</p>' + sdkHosts + adapters + (rows.length ?
            '<div class="monitor-table"><table><thead><tr><th>Bot</th><th>Lite</th><th>SDK · highest CPU operation</th><th>Heap change</th></tr></thead><tbody>' +
            rows.join('') + '</tbody></table></div>' : '');
    }

    async function loadPeaks() {
        peakRequest?.abort();
        const controller = peakRequest = new AbortController();
        const status = monitorField('peak-status');
        setText(status, 'Loading peaks…');
        try {
            const result = await request('/bots/activity?view=monitor&window=3600&traces=1', undefined, controller.signal);
            if (controller.signal.aborted) return;
            recorded = result.spikes ?? [];
            peakSelect.replaceChildren(...recorded.map(item => {
                const label = item.metric === 'cpu' ? 'CPU ' + monitorCpu(item.value)
                    : item.metric === 'sdk-cpu' ? 'SDK CPU ' + monitorCpu(item.value)
                    : item.metric === 'rss' ? 'Memory ' + monitorRss(item.value)
                    : item.value ? 'Excluded CPU ' + monitorCpu(item.value) : 'Excluded interval';
                return new Option(new Date(item.peak.at).toLocaleTimeString() + ' · ' + label);
            }));
            setHidden(peakSelect, !recorded.length);
            setText(status, recorded.length ? 'A dash indicates a missing report. Refresh to include later reports.' : 'Waiting for samples…');
            renderPeak();
        } catch {
            if (!controller.signal.aborted) setText(status, 'Could not load peaks. Try refreshing.');
        }
    }
    peaks?.addEventListener('toggle', () => { if (peaks.open) void loadPeaks(); });
    monitorField('peaks-load')?.addEventListener('click', loadPeaks);
    peakSelect?.addEventListener('change', renderPeak);

    function renderMonitorWorkers(processes) {
        const details = monitorField('workers');
        if (!details) return;
        const bots = new Map();
        const counts = { client: [], task: [] };
        for (const process of processes) {
            if (!['client', 'task'].includes(process.kind)) continue;
            for (const worker of process.workers ?? []) {
                const row = bots.get(worker.bot) ?? {};
                bots.set(worker.bot, row);
                const kind = worker.kind ?? process.kind;
                row[kind] = worker;
                counts[kind].push(worker.delivery);
            }
        }
        setHidden(details, !bots.size);
        if (!bots.size) return;
        const summary = list => ['patch', 'full', 'pending'].map(mode =>
            (list.filter(item => (item ?? 'pending') === mode).length) + ' ' + mode).join(' · ');
        const placed = [...bots.values()].filter(row => row.task?.placement);
        const sharing = placed.filter(row => row.task.placement.mode === 'adapter').length;
        const placementSummary = placed.length ? 'Adapter ' + sharing + '/' + placed.length + '    /    ' : '';
        setText(monitorField('streams'), placementSummary + 'Lite → Gateway  ' + summary(counts.client) + '    /    Gateway → SDK  ' + summary(counts.task));
        const mode = worker => {
            const label = ({ patch: 'Patches', full: 'Full frames', pending: 'Pending' })[worker?.delivery] ?? '—';
            const local = Number.isSafeInteger(worker?.localFrames) ? ' · ' + worker.localFrames.toLocaleString() + ' local frames' : '';
            if (worker?.delivery !== 'patch' || !Number.isSafeInteger(worker.patches)) return label + local;
            const recovery = Number.isSafeInteger(worker.resyncs) ? ' · ' + worker.resyncs + ' resyncs' : '';
            return '<span title="Session totals reported on the first patch and every 20 patches">' +
                worker.patches.toLocaleString() + ' patches' + recovery + '</span>' + local;
        };
        const usage = worker => {
            const p = worker?.profile;
            if (!Number.isFinite(p?.cpuPercent)) return '';
            const operation = p.operation && Number.isFinite(p.operationCpuMs)
                ? ' · Highest CPU operation completed in interval ' + p.operation + ' (' + p.operationCpuMs.toFixed(2) + ' ms of thread CPU during operation)' : '';
            const details = [p.activity, p.ticks + ' ticks in ' + (p.intervalMs / 1000).toFixed(1) + ' s',
                p.operations == null ? '' : p.operations + ' operations'].filter(Boolean).join(' · ');
            return '<br><small title="' + escape(details + operation) + '">' +
                p.cpuPercent.toFixed(1) + '% CPU' +
                (Number.isFinite(p.cpuMsPerTick) ? ' · ' + p.cpuMsPerTick.toFixed(2) + ' ms/tick' : '') + '</small>';
        };
        const rows = [...bots].sort(([a], [b]) => a.localeCompare(b)).map(([name, { client, task }]) => {
            const heap = Number.isFinite(task?.heapBytes) ? (task.heapBytes / 1048576).toFixed(1) + ' MiB' : '—';
            const placement = adapterLabel(task?.placement);
            return '<tr><td>' + escape(name) + '</td><td>' + (placement ? escape(placement) : '—') + '</td><td>' + mode(client) + usage(client) +
                '</td><td>' + mode(task) + usage(task) + '</td><td>' + heap +
                (task?.profile?.heapMode ? '<br><small>' + escape(task.profile.heapMode) + '</small>' : '') + '</td></tr>';
        }).join('');
        const body = monitorField('worker-rows');
        if (body.dataset.rendered !== rows) {
            body.innerHTML = rows;
            body.dataset.rendered = rows;
        }
    }

    function renderMonitorSummary(processes) {
        const summary = monitorData?.summary;
        const rollup = monitorField('rollup');
        const metrics = (stats, format) => 'mean ' + format(stats?.mean) + ' · p50 ' + format(stats?.p50) + ' · p95 ' + format(stats?.p95);
        if (rollup) setText(rollup, summary?.samples
            ? 'Fleet · ' + summary.samples + ' raw samples · CPU (100% per core) ' + metrics(summary.fleet.cpuPercent, monitorCpu)
                + ' / MEM ' + metrics(summary.fleet.rssBytes, monitorRss) : '');
        const accounting = monitorField('accounting'), counts = summary?.accounting;
        if (accounting) {
            const reasons = Object.entries(counts?.reasons ?? {}).map(([key, n]) => n + ' ' + cpuReason[key]).join(', ');
            setText(accounting, counts && summary.samples ?
                'Whole machine · host busy ' + monitorCpu(counts.hostBusyPercent) + ' (' + counts.hostSamples + ' samples) · fleet ' +
                monitorCpu(counts.fleetMachinePercent) + ' (' + counts.accepted + '/' + summary.samples + ' samples)' +
                (reasons ? ' · Excluded ' + reasons : '') : '');
        }
        renderMonitorWorkers(processes);
        const bots = processes.filter(process => process.kind === 'client' || process.kind === 'task');
        const shared = processes.find(process => process.kind === 'pathfinder');
        const clients = bots.filter(process => process.kind === 'client').length;
        const tasks = bots.length - clients;
        const pooled = bots.filter(process => process.groupName).length;
        setText(monitorField('bot-rss'), monitorRss(monitorTotal(bots, 'rssBytes')));
        setText(monitorField('bot-detail'), monitorData ? `${clients} Lite · ${tasks} SDK${pooled ? ` · ${pooled} shared` : ''}` : 'Lite clients and SDK tasks');
        setText(monitorField('shared-rss'), monitorRss(shared?.rssBytes));
        setText(monitorField('shared-detail'), shared ? `PID ${shared.pid} · CPU ${monitorCpu(shared.cpuPercent)}`
            : Number.isFinite(monitorData?.sampledAt) ? 'No pathfinder process sampled' : '—');
        setText(monitorField('fleet-rss'), monitorRss(monitorTotal(processes, 'rssBytes')));
        setText(monitorField('fleet-detail'), monitorData
            ? `${processes.length} ${processes.length === 1 ? 'process' : 'processes'} · CPU ${monitorCpu(monitorTotal(processes, 'cpuPercent'))}` : '—');
        const host = monitorData?.host;
        const supervisorMemory = monitorField('supervisor-rss');
        if (supervisorMemory) {
            const supervisor = monitorData?.supervisor;
            setText(supervisorMemory, monitorRss(supervisor?.rssBytes));
            setText(monitorField('supervisor-detail'), supervisor ? `PID ${supervisor.pid} · RSS` : '—');
        }
        const hostMemory = monitorField('host-memory');
        if (hostMemory) {
            setText(hostMemory, monitorRss(host?.availableBytes));
            setText(monitorField('host-pressure'), host ? monitorStalls(host) : '—');
            setText(monitorField('planner-workers'), monitorPlanners(host?.plannerWorkers));
        }
        for (const key of ['runtime', 'cache', 'state']) {
            const value = monitorField(`${key}-space`);
            if (!value) continue;
            const space = monitorData?.storage?.[key];
            setText(value, space ? `${monitorDiskSize(space.availableBytes)} available` : '—');
            setText(monitorField(`${key}-space-detail`), space
                ? `${monitorDiskSize(space.usedBytes)} of ${monitorDiskSize(space.totalBytes)} used (${Math.round(100 * space.usedBytes / space.totalBytes)}%)`
                : monitorData ? 'Filesystem usage unavailable' : '—');
        }
        setText(monitorField('interval'), Number.isFinite(monitorData?.sampleIntervalMs) ? `${monitorData.sampleIntervalMs} ms` : '—');
        const latest = monitorField('latest');
        if (Number.isFinite(monitorData?.sampledAt)) {
            latest.dateTime = new Date(monitorData.sampledAt).toISOString();
            latest.title = labelTime(monitorData.sampledAt);
            setText(latest, monitorTimestamp(monitorData.sampledAt));
        } else {
            latest.removeAttribute('datetime');
            latest.removeAttribute('title');
            setText(latest, '—');
        }
    }

    function renderMonitorTable(processes) {
        const sorted = [...processes].sort((a, b) => Number(a.kind === 'pathfinder') - Number(b.kind === 'pathfinder') ||
            monitorGroup(monitorKey(a)).localeCompare(monitorGroup(monitorKey(b))) || monitorKinds.indexOf(a.kind) - monitorKinds.indexOf(b.kind));
        const groups = new Map();
        for (const process of sorted) {
            if (!Number.isSafeInteger(process.pid) || process.pid < 1 || !monitorKinds.includes(process.kind)) continue;
            const key = monitorKey(process);
            const group = groups.get(key) ?? { name: process.groupName, bots: new Set(), rows: [] };
            groups.set(key, group);
            for (const bot of monitorBots(process)) group.bots.add(bot);
            const startedAt = Date.parse(process.startedAt);
            const role = process.nativeWorkerHost ? 'Bun Lite adapter'
                : process.kind === 'client' && process.implementation === 'native' ? 'Rust Lite worker'
                : monitorProcessLabel(process.kind, process.groupName);
            const stats = monitorData?.summary?.processes.find(p => p.pid === process.pid && p.startedAt === process.startedAt);
            const detail = (field, format) => field ? '<small class="monitor-stat">mean ' + format(field.mean) + '<br>p95 ' + format(field.p95) + '</small>' : '';
            group.rows.push(`<tr><td>${role}</td>
              <td><button type="button" data-monitor-pid="${process.pid}" aria-label="Copy PID ${process.pid}">${process.pid}</button></td>
              <td>${monitorRss(process.rssBytes)}${detail(stats?.rssBytes, monitorRss)}</td>
              <td>${monitorCpu(process.cpuPercent)}${detail(stats?.cpuPercent, monitorCpu)}</td>
              <td>${Number.isFinite(startedAt) ? `<time datetime="${escape(process.startedAt)}" title="${escape(labelTime(startedAt))}">${monitorClock.format(startedAt)}</time>` : '—'}</td></tr>`);
        }
        const table = monitorTable.querySelector('table');
        const selected = monitorSubject.value;
        const bodies = [...groups].map(([key, group]) => {
            const members = [...group.bots].sort((a, b) => a.localeCompare(b));
            const heading = group.name ? `${escape(group.name)} · Shared runtime${members.length ? `<small>${escape(members.join(', '))}</small>` : ''}`
                : escape(monitorGroup(key));
            const highlighted = key === selected || members.some(bot => monitorBotKey(bot) === selected);
            return `<tbody><tr class="monitor-group" data-selected="${highlighted}"><th scope="rowgroup" colspan="5">${heading}</th></tr>${group.rows.join('')}</tbody>`;
        }).join('') ||
            `<tbody><tr><td colspan="5">${monitorData ? 'No managed processes sampled.' : 'Waiting for samples…'}</td></tr></tbody>`;
        if (bodies === table.dataset.rendered) return;
        const focusedPid = monitorTable.contains(document.activeElement) ? document.activeElement.dataset.monitorPid : null;
        for (const body of [...table.tBodies]) body.remove();
        table.insertAdjacentHTML('beforeend', bodies);
        table.dataset.rendered = bodies;
        if (focusedPid) (table.querySelector(`[data-monitor-pid="${focusedPid}"]`) || monitorTable).focus({ preventScroll: true });
    }

    function renderMonitor() {
        const processes = monitorData?.processes ?? [];
        const keys = new Set();
        for (const rows of [processes, ...(monitorData?.history ?? []).map(sample => sample.processes)]) {
            for (const process of rows) {
                if (process.kind === 'pathfinder') keys.add('shared');
                else if (process.kind === 'toolkit-planner') keys.add('toolkit');
                else for (const bot of monitorBots(process)) keys.add(monitorBotKey(bot));
            }
        }
        const bots = [...keys].filter(key => key !== 'shared').sort((a, b) => a.localeCompare(b));
        const options = bots.map(key => `<option data-monitor-bot value="${escape(key)}">${escape(monitorGroup(key))}</option>`).join('');
        if (options !== monitorSubject.dataset.rendered) {
            const selected = monitorSubject.value;
            for (const option of monitorSubject.querySelectorAll('[data-monitor-bot]')) option.remove();
            monitorSubject.insertAdjacentHTML('beforeend', options);
            monitorSubject.dataset.rendered = options;
            if (keys.has(selected)) monitorSubject.value = selected;
        }
        monitorPathfinderOption.disabled = !keys.has('shared');
        if (monitorSubject.value === 'shared' && monitorPathfinderOption.disabled) monitorSubject.value = 'all';
        monitorSubject.disabled = keys.size === 0;
        renderMonitorSummary(processes);
        renderMonitorTable(processes);
        drawMonitorChart();
    }

    function monitorReading(sample, kind) {
        const field = monitorMetric === 'cpu' ? 'cpuPercent' : 'rssBytes';
        const units = monitorMetric === 'cpu' ? 1 : 1048576;
        if (kind === 'all') {
            const bots = sample.processes.filter(row => row.kind === 'client' || row.kind === 'task');
            const total = monitorTotal(bots, field);
            return bots.length && Number.isFinite(total) ? { value: total / units } : null;
        }
        const matches = sample.processes.filter(row => row.kind === kind &&
            (kind === 'pathfinder' || monitorKey(row) === monitorSubject.value || monitorBots(row).some(bot => monitorBotKey(bot) === monitorSubject.value)));
        const value = monitorTotal(matches, field);
        if (!matches.length || !Number.isFinite(value)) return null;
        return { pid: matches.map(row => row.pid).join(', '), startedAt: matches.map(row => row.startedAt).join(', '),
            groupName: matches[0].groupName, value: value / units };
    }

    function monitorBankTrips(events) {
        const walkingByBot = new Map();
        const trips = [];
        for (const event of events) {
            if (event.kind === 'planner-start') continue;
            const walking = /^Walking to (.*\bbank)$/i.exec(event.label);
            if (walking) {
                walkingByBot.set(event.bot, { at: event.at, bank: walking[1] });
                continue;
            }
            const start = walkingByBot.get(event.bot);
            walkingByBot.delete(event.bot);
            const opening = /^Opening (.*\bbank)$/i.exec(event.label);
            if (start && opening && start.bank.toLowerCase() === opening[1].toLowerCase() && event.at > start.at) {
                trips.push({ start: start.at, end: event.at, bank: start.bank, bot: event.bot });
            }
        }
        return trips;
    }

    function drawMonitorChart() {
        if (!monitorDialog.open) return;
        const chartName = monitorMetric === 'cpu' ? 'CPU' : 'Memory';
        const format = value => monitorMetric === 'cpu' ? monitorCpu(value) : monitorRss(value * 1048576);
        setText(monitorField('chart-info'), monitorMetric === 'cpu' ? 'CPU as a percentage of one core' : 'Resident memory in MiB');
        const end = monitorData?.sampledAt;
        const start = end - monitorWindow * 1000;
        const samples = (monitorData?.history ?? []).filter(sample => sample.at >= start && sample.at <= end);
        const selection = monitorSubject.value;
        monitorOverlay.disabled = selection === 'shared' || monitorPathfinderOption.disabled;
        const series = selection === 'shared' ? ['pathfinder'] : selection === 'toolkit' ? ['toolkit-planner']
            : selection === 'all' ? ['all'] : ['client', 'task'];
        if (!monitorOverlay.disabled && monitorOverlay.checked) series.push('pathfinder');
        const kinds = series.filter(kind => samples.some(sample => monitorReading(sample, kind)));
        const readings = samples.map(sample => kinds.map(kind => monitorReading(sample, kind)));
        const chartEmpty = monitorField('chart-empty');
        setText(chartEmpty, monitorData ? `No ${chartName} samples for this selection.` : 'Waiting for samples…');
        setHidden(chartEmpty, kinds.length > 0);
        const selected = monitorSubject.selectedOptions[0];
        const subject = selected?.getAttribute('aria-label') ?? selected?.textContent;
        monitorCanvas.setAttribute('aria-label', kinds.length ? `${chartName} history for ${subject}` : `${chartName} history, no samples`);
        const events = (monitorData?.events ?? []).filter(event => event.at >= start && event.at <= end &&
            (selection === 'shared' || selection === 'all' || `bot:${event.bot}` === selection ||
                (selection === 'toolkit' && event.bot === monitorGroup('toolkit'))));
        const plannerStarts = events.filter(event => event.kind === 'planner-start');
        const bankTrips = monitorBankTrips(events);
        monitorField('legend').innerHTML = kinds.map((kind, index) => {
            const shared = readings.some(values => values[index]?.groupName);
            const privateProcess = readings.some(values => values[index] && !values[index].groupName);
            const label = shared && privateProcess ? `${monitorLabels[kind]} · private and shared` : monitorProcessLabel(kind, shared);
            return `<span><i style="--monitor-color:${monitorColors[kind]}"></i>${label}</span>`;
        }).join('') +
            (kinds.length && bankTrips.length ? '<span><i class="monitor-bank-key"></i>Bank trip</span>' : '') +
            (kinds.length && plannerStarts.length ? `<span><i style="--monitor-color:${plannerMarkerColor}"></i>Cold route planner start</span>` : '');
        setText(monitorField('resolution'), monitorData?.downsampled ? 'Downsampled view' : '');

        const box = monitorCanvas.getBoundingClientRect();
        const width = box.width;
        const height = box.height;
        const resolution = window.devicePixelRatio || 1;
        const context = monitorCanvas.getContext('2d');
        monitorChart = null;
        if (!width || !height || !context) return;
        monitorCanvas.width = Math.round(width * resolution);
        monitorCanvas.height = Math.round(height * resolution);
        context.scale(resolution, resolution);
        if (!kinds.length) {
            monitorHover.hidden = true;
            setText(monitorField('peak'), '');
            return;
        }

        const peak = readings.reduce((max, values) => Math.max(max, ...values.map(value => value?.value ?? 0)), 0);
        setText(monitorField('peak'), `Peak ${format(peak)}`);
        const left = width < 380 ? 37 : 49;
        const right = width - 10;
        const top = 29;
        const bottom = height - 29;
        if (right <= left || bottom <= top) return;
        const unit = Math.max(monitorMetric === 'cpu' ? 1 : 4, peak / 4);
        const magnitude = 10 ** Math.floor(Math.log10(unit));
        const tick = [1, 2, 5, 10].find(step => step * magnitude >= unit) * magnitude;
        const x = time => left + (time - start) / (end - start) * (right - left);
        const y = value => bottom - value / (tick * 4) * (bottom - top);
        context.font = '11px ui-monospace, monospace';
        context.textAlign = 'right';
        context.textBaseline = 'middle';
        context.strokeStyle = '#3f392f';
        context.fillStyle = '#b7a996';
        for (let index = 0; index <= 4; index++) {
            const value = index * tick;
            context.beginPath();
            context.moveTo(left, y(value));
            context.lineTo(right, y(value));
            context.stroke();
            context.fillText(monitorMetric === 'cpu' ? `${value}%` : String(value), left - 5, y(value));
        }
        const ticks = width < 400 ? 2 : 4;
        for (let index = 0; index <= ticks; index++) {
            const time = start + (end - start) * index / ticks;
            context.textAlign = index === 0 ? 'left' : index === ticks ? 'right' : 'center';
            context.fillText(monitorClock.format(time), x(time), bottom + 14);
        }

        context.fillStyle = '#e1b56b22';
        for (const trip of bankTrips) context.fillRect(x(trip.start), top, x(trip.end) - x(trip.start), bottom - top);
        context.strokeStyle = '#927246';
        context.setLineDash([3, 4]);
        context.beginPath();
        for (const event of events) {
            if (event.kind === 'planner-start') continue;
            context.moveTo(x(event.at), top);
            context.lineTo(x(event.at), bottom);
        }
        context.stroke();
        context.strokeStyle = plannerMarkerColor;
        context.beginPath();
        for (const event of plannerStarts) {
            context.moveTo(x(event.at), top);
            context.lineTo(x(event.at), bottom);
        }
        context.stroke();
        context.setLineDash([]);
        const latestEvent = events.at(-1);
        if (latestEvent) {
            context.textAlign = 'left';
            context.fillStyle = '#e1b56b';
            context.fillText(latestEvent.label, left, 17, right - left);
        }

        const spacing = monitorData.downsampled ? Math.max(monitorData.sampleIntervalMs, (end - start) / samples.length) : monitorData.sampleIntervalMs;
        kinds.forEach((kind, series) => {
            context.strokeStyle = monitorColors[kind];
            context.fillStyle = monitorColors[kind];
            context.lineWidth = 2;
            context.lineJoin = 'round';
            context.beginPath();
            let prior;
            let lastPoint;
            samples.forEach((sample, index) => {
                const reading = readings[index][series];
                if (!reading) {
                    prior = undefined;
                    return;
                }
                const point = [x(sample.at), y(reading.value)];
                if (!prior || prior.pid !== reading.pid || prior.startedAt !== reading.startedAt ||
                    sample.at - prior.at > spacing * 3) context.moveTo(...point);
                else context.lineTo(...point);
                prior = { pid: reading.pid, startedAt: reading.startedAt, at: sample.at };
                lastPoint = point;
            });
            context.stroke();
            if (lastPoint) {
                context.beginPath();
                context.arc(...lastPoint, 2.7, 0, Math.PI * 2);
                context.fill();
            }
        });
        monitorChart = { samples, events, plannerStarts, bankTrips, kinds, readings, width, x, format };
        if (!monitorHover.hidden && Number.isFinite(monitorCursorAt)) inspectMonitorSample(closestMonitorSample(monitorCursorAt));
    }

    function closestMonitorSample(time) {
        const { samples } = monitorChart;
        let closest = 0;
        for (let index = 1; index < samples.length; index++) {
            if (Math.abs(samples[index].at - time) < Math.abs(samples[closest].at - time)) closest = index;
        }
        return closest;
    }

    function inspectMonitorSample(index) {
        const chart = monitorChart;
        if (!chart || index < 0 || index >= chart.samples.length) return;
        const { at, host } = chart.samples[index];
        monitorCursorAt = at;
        const readings = chart.readings[index].map((reading, series) => {
            if (!reading) return null;
            const pid = reading.pid === undefined ? '' : ` ${reading.pid.includes(',') ? 'PIDs' : 'PID'} ${reading.pid}`;
            const group = reading.groupName ? ` · ${reading.groupName} group total` : '';
            return `${monitorProcessLabel(chart.kinds[series], reading.groupName)}${pid} · ${chart.format(reading.value)}${group}`;
        }).filter(Boolean);
        const point = chart.x(at);
        const near = event => Math.abs(chart.x(event.at) - point) < 7;
        const marker = chart.plannerStarts.find(near) ?? chart.events.find(near);
        const trip = chart.bankTrips.find(trip => trip.start <= at && at <= trip.end);
        const activity = marker ? `${marker.bot} · ${marker.label}` : trip && `${trip.bot} · Bank trip to ${trip.bank}`;
        const hostReadings = host ? [
            `Host available ${monitorRss(host.availableBytes)}`, monitorStalls(host), monitorPlanners(host.plannerWorkers),
        ] : [];
        monitorHover.textContent = [monitorTimestamp(at), ...readings, ...hostReadings, activity].filter(Boolean).join(' · ');
        monitorHover.hidden = false;
        monitorHover.style.left = `${Math.max(0, Math.min(chart.width - monitorHover.offsetWidth, point + 8))}px`;
    }

    let awsMonitorData, awsMonitorRequest, awsMonitorTimer;
    const awsRange = monitorField('aws-window');
    function drawAwsMonitor() {
        const canvas = monitorField('aws-chart');
        if (!canvas || !monitorDialog.open) return;
        const rows = awsMonitorData?.rows ?? [];
        const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
        if (!w || !h) return;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        const left = 39, right = w - 10, top = 10, bottom = h - 23;
        const period = 300000, end = Math.floor(Date.now() / period) * period;
        const start = end - Number(awsRange.value) * 3600000;
        const x = at => left + (right - left) * (at + period / 2 - start) / (end - start);
        const y = value => bottom - (bottom - top) * value / 100;
        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#b7a996';
        ctx.strokeStyle = '#3f392f';
        ctx.textAlign = 'right';
        for (const n of [0, 25, 50, 75, 100]) {
            ctx.beginPath(); ctx.moveTo(left,y(n)); ctx.lineTo(right,y(n));ctx.stroke();
            ctx.fillText(n + '%',left - 4,y(n)+3);
        }
        ctx.textAlign = 'left'; ctx.fillText(labelTime(start),left,bottom+15);
        ctx.textAlign = 'right'; ctx.fillText(labelTime(end),right,bottom+15);
        for (const [key,color] of [['cpu','#e1b56b'],['hostCpu','#91badd']]) {
            ctx.strokeStyle = ctx.fillStyle = color;
            ctx.lineWidth = key === 'cpu' ? 2 : 1.4;
            ctx.beginPath();
            let previous;
            for (const row of rows) {
                if (row.at < start || row.at >= end || !Number.isFinite(row[key])) { previous = undefined; continue; }
                if (previous != null && row.at - previous === period) ctx.lineTo(x(row.at),y(row[key]));
                else ctx.moveTo(x(row.at),y(row[key]));
                previous = row.at;
            }
            ctx.stroke();
            for (const row of rows) if (row.at >= start && row.at < end && Number.isFinite(row[key])) {
                ctx.fillRect(x(row.at)-1,y(row[key])-1,2,2);
            }
        }
    }
    function renderAwsMonitor() {
        if (!awsRange) return;
        const data = awsMonitorData, latest = data?.latest;
        const status = {'waiting':'Waiting for AWS metrics','not-configured':'AWS credentials required',
            'ok':data?.stale ? 'AWS readings delayed' : 'Connected','partial':'One AWS metric unavailable',
            'access-denied':'AWS access denied','unavailable':'AWS metrics unavailable'};
        setText(monitorField('aws-status'), status[data?.status ?? 'waiting'] ?? 'AWS metrics unavailable');
        setText(monitorField('aws-cpu'), monitorCpu(latest?.cpu));
        setText(monitorField('aws-at'), latest ? labelTime(latest.at) + ' · 5 min' : '—');
        setText(monitorField('aws-mean'), monitorCpu(data?.mean));
        setText(monitorField('aws-coverage'), Number.isFinite(data?.count) ? data.count + '/' + Number(awsRange.value) * 12 + ' periods · peak avg ' + monitorCpu(data.max) : '—');
        setText(monitorField('aws-burst'), monitorCpu(latest?.burst));
        setText(monitorField('aws-local'), monitorCpu(latest?.hostCpu));
        setText(monitorField('aws-difference'), Number.isFinite(latest?.hostCpu) && Number.isFinite(latest?.cpu)
            ? Math.abs(latest.hostCpu - latest.cpu).toFixed(1) + ' percentage-point difference' : '—');
        const warning = monitorField('aws-guardrail');
        const notices = [];
        if (data?.status === 'ok' && data.stale) notices.push('No complete AWS reading in the last 15 minutes.');
        if (data?.discrepancy) notices.push('AWS and Linux differ by at least 10 percentage points for 3 aligned periods.');
        setText(warning, notices.join(' ')); warning.hidden = !notices.length;
        const rows = (data?.rows ?? []).slice(-12).reverse().map(row => '<tr>' +
            [labelTime(row.at),monitorCpu(row.cpu),monitorCpu(row.hostCpu),monitorCpu(row.fleetCpu),
                monitorCpu(row.burst),monitorRss(row.fleetRss),monitorRss(row.hostAvailable)].map(v => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('');
        const target = monitorField('aws-readings');
        if (target.dataset.rendered !== rows) { target.innerHTML = rows; target.dataset.rendered = rows; }
        drawAwsMonitor();
    }
    async function loadAwsMonitor() {
        if (!awsRange || !monitorDialog.open) return;
        clearTimeout(awsMonitorTimer);
        awsMonitorRequest?.abort();
        const controller = new AbortController();
        awsMonitorRequest = controller;
        try {
            const result = await request('/bots/activity?view=aws-metrics&hours=' + awsRange.value, undefined, controller.signal);
            if (awsMonitorRequest !== controller || !monitorDialog.open) return;
            if (!Array.isArray(result.rows)) throw new Error('Invalid AWS report');
            awsMonitorData = result;
        } catch {
            if (awsMonitorRequest !== controller || controller.signal.aborted || !monitorDialog.open) return;
            awsMonitorData = {...awsMonitorData, status:'unavailable'};
        } finally {
            if (awsMonitorRequest === controller && monitorDialog.open) {
                renderAwsMonitor();
                awsMonitorRequest = undefined;
                awsMonitorTimer = setTimeout(loadAwsMonitor, 30000);
            }
        }
    }
    awsRange?.addEventListener('change', () => { awsMonitorData = undefined; renderAwsMonitor(); void loadAwsMonitor(); });
    window.addEventListener('resize', drawAwsMonitor);
    async function loadMonitor() {
        clearTimeout(monitorTimer);
        monitorRequest?.abort();
        const controller = new AbortController();
        monitorRequest = controller;
        try {
            const data = await request(`/bots/activity?view=monitor&window=${monitorWindow}`, undefined, controller.signal);
            if (monitorRequest !== controller || !monitorDialog.open) return;
            if (!Array.isArray(data.processes) || !Array.isArray(data.history)) throw new Error('Invalid monitor response');
            monitorData = data;
            renderMonitor();
            const staleAfter = Math.max(5000, data.sampleIntervalMs * 5);
            monitorStatus(!Number.isFinite(data.sampledAt) ? 'Waiting for the first sample…'
                : Date.now() - data.sampledAt > staleAfter ? 'Latest sample is stale.' : '');
        } catch (error) {
            if (monitorRequest !== controller || controller.signal.aborted || !monitorDialog.open) return;
            if (error.status === 401) {
                setSignedIn(false);
                if (!signIn.open) openSignIn(monitorButton);
                return;
            }
            monitorStatus(monitorData ? 'Monitor unavailable. Showing the last sample.' : 'Monitor unavailable. Retrying…');
        } finally {
            if (monitorRequest === controller) {
                monitorRequest = undefined;
                if (monitorDialog.open && signedIn) {
                    const pollMs = monitorWindow === 30 ? 1000 : monitorWindow === 300 ? 2500 : 5000;
                    monitorTimer = setTimeout(loadMonitor, pollMs);
                }
            }
        }
    }

    const refreshCastle = castleMonitor(monitorDialog);
    const refreshArena = arenaMonitor(monitorDialog);
    monitorButton.addEventListener('click', async () => {
        await sessionReady;
        if (!signedIn) {
            openSignIn(monitorButton);
            return;
        }
        if (monitorDialog.open) return;
        clearTimeout(refresh);
        monitorStatus('');
        monitorDialog.showModal();
        refreshCastle();
        refreshArena();
        renderMonitor();
        void loadMonitor();
        renderAwsMonitor();
        void loadAwsMonitor();
    });
    monitorField('close').addEventListener('click', () => monitorDialog.close());
    monitorDialog.addEventListener('close', () => {
        clearTimeout(monitorTimer);
        clearTimeout(monitorCopyTimer);
        clearTimeout(awsMonitorTimer);
        awsMonitorRequest?.abort();
        awsMonitorRequest = undefined;
        awsMonitorData = undefined;
        peakRequest?.abort();
        if (peaks) {
            peaks.open = false;
            recorded = [];
            peakSelect.replaceChildren();
            renderPeak();
        }
        monitorRequest?.abort();
        monitorRequest = undefined;
        monitorData = undefined;
        monitorCursorAt = undefined;
        monitorHover.hidden = true;
        setText(monitorField('copy-status'), '');
        renderMonitor();
        scheduleRefresh();
    });
    for (const button of monitorDialog.querySelectorAll('[data-monitor-metric], [data-monitor-window]')) {
        button.addEventListener('click', () => {
            if (button.getAttribute('aria-pressed') === 'true') return;
            button.parentElement.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
            button.setAttribute('aria-pressed', 'true');
            monitorHover.hidden = true;
            monitorCursorAt = undefined;
            if (button.dataset.monitorMetric) monitorMetric = button.dataset.monitorMetric;
            else {
                monitorWindow = Number(button.dataset.monitorWindow);
                void loadMonitor();
            }
            drawMonitorChart();
        });
    }
    monitorSubject.addEventListener('change', () => {
        monitorHover.hidden = true;
        monitorCursorAt = undefined;
        renderMonitorTable(monitorData?.processes ?? []);
        drawMonitorChart();
    });
    monitorOverlay.addEventListener('change', drawMonitorChart);
    monitorCanvas.addEventListener('pointermove', event => {
        if (!monitorChart) return;
        const point = event.clientX - monitorCanvas.getBoundingClientRect().left;
        const { samples, x } = monitorChart;
        const first = samples[0].at;
        const last = samples.at(-1).at;
        const span = x(last) - x(first);
        inspectMonitorSample(span ? closestMonitorSample(first + (last - first) * (point - x(first)) / span) : 0);
    });
    monitorCanvas.addEventListener('pointerleave', () => { monitorHover.hidden = true; });
    monitorCanvas.addEventListener('blur', () => { monitorHover.hidden = true; });
    monitorCanvas.addEventListener('keydown', event => {
        if (!monitorChart || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const last = monitorChart.samples.length - 1;
        const step = event.key === 'ArrowLeft' ? -1 : 1;
        const index = event.key === 'Home' ? 0 : event.key === 'End' || !Number.isFinite(monitorCursorAt)
            ? last : closestMonitorSample(monitorCursorAt) + step;
        inspectMonitorSample(Math.min(last, Math.max(0, index)));
    });
    monitorTable.addEventListener('click', async event => {
        const button = event.target.closest('[data-monitor-pid]');
        if (!button) return;
        const pid = button.dataset.monitorPid;
        const status = monitorField('copy-status');
        clearTimeout(monitorCopyTimer);
        try {
            await navigator.clipboard.writeText(pid);
            if (monitorDialog.open) setText(status, `Copied PID ${pid}.`);
        } catch {
            if (monitorDialog.open) setText(status, `PID ${pid}.`);
        }
        if (monitorDialog.open) monitorCopyTimer = setTimeout(() => setText(status, ''), 2500);
    });
    new ResizeObserver(drawMonitorChart).observe(monitorCanvas);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = close.disabled = true;
        const pause = selected.dataset.action === 'pause';
        message.textContent = pause ? 'Pausing plan…' : 'Stopping activity…';
        try {
            const bot = selected.dataset.bot;
            if (pause) {
                await request(planUrl(bot), { action: 'pause' });
                keepPlanVisible(bot);
            } else await request('/bots/activity?bot=' + encodeURIComponent(bot), { bot, action: 'stop' });
            dialog.close();
            void refreshFleet(true);
        } catch (error) {
            if (error.status === 401) {
                setSignedIn(false);
                dialog.close();
                openSignIn(selected);
            } else {
                message.textContent = error.message;
            }
        } finally {
            submit.disabled = close.disabled = false;
        }
    });

    const planDialog = document.querySelector('#plan-dialog');
    const planForm = planDialog.querySelector('form');
    const planTitle = planDialog.querySelector('#plan-title');
    const planRoutineLink = planDialog.querySelector('#plan-routine-link');
    const planLive = planDialog.querySelector('#plan-live');
    const planName = planDialog.querySelector('#plan-bot-name');
    const planNewBotFields = planDialog.querySelector('#plan-new-bot-fields');
    const planGroup = planDialog.querySelector('#plan-bot-group');
    const planError = planDialog.querySelector('#plan-error');
    const planEvidence = planDialog.querySelector('#plan-evidence');
    const planSteps = planDialog.querySelector('#plan-steps');
    const planStepDetails = planDialog.querySelector('#plan-step-details');
    const planRepeat = planDialog.querySelector('#plan-repeat');
    const planReviewSettings = planDialog.querySelector('#plan-review-settings');
    const planAdd = planDialog.querySelector('#plan-add');
    const planCopy = planDialog.querySelector('#plan-copy');
    const planLoadRoutine = planDialog.querySelector('#plan-load-routine');
    const planSaveRoutine = planDialog.querySelector('#plan-save-routine');
    const planCopyDialog = document.querySelector('#plan-copy-dialog');
    const planCopySource = planCopyDialog.querySelector('#plan-copy-source');
    const planCopyDetail = planCopyDialog.querySelector('#plan-copy-detail');
    const planCopyPreview = planCopyDialog.querySelector('#plan-copy-preview');
    const planCopyStatus = planCopyDialog.querySelector('#plan-copy-status');
    const planCopyCancel = planCopyDialog.querySelector('#plan-copy-cancel');
    const planCopySubmit = planCopyDialog.querySelector('#plan-copy-submit');
    const planRoutineDialog = document.querySelector('#plan-routine-dialog');
    const planRoutineName = planRoutineDialog.querySelector('#plan-routine-name');
    const planRoutineStatus = planRoutineDialog.querySelector('#plan-routine-status');
    const planRoutineCancel = planRoutineDialog.querySelector('#plan-routine-cancel');
    const planRoutineSubmit = planRoutineDialog.querySelector('#plan-routine-submit');
    const planEdit = planDialog.querySelector('#plan-edit');
    const planNew = planDialog.querySelector('#plan-new');
    const planCancelEdit = planDialog.querySelector('#plan-cancel-edit');
    const planClear = planDialog.querySelector('#plan-clear');
    const planEditStatus = planDialog.querySelector('#plan-edit-status');
    const planSave = planDialog.querySelector('#plan-save');
    const planClose = planDialog.querySelector('#plan-close');
    const registerBotOpen = planDialog.querySelector('#register-bot-open');
    const registerBotDialog = document.querySelector('#register-bot-dialog');
    const registerBotForm = registerBotDialog.querySelector('form');
    const registerBotFields = registerBotDialog.querySelector('#register-bot-fields');
    const registerBotName = registerBotDialog.querySelector('#register-bot-name');
    const registerBotPassword = registerBotDialog.querySelector('#register-bot-password');
    const registerGroup = registerBotDialog.querySelector('#register-bot-group');
    const registerBotStatus = registerBotDialog.querySelector('#register-bot-status');
    const registerBotSubmit = registerBotDialog.querySelector('#register-bot-submit');
    const registerBotClose = registerBotDialog.querySelector('#register-bot-close');
    let planBot = null;
    let planState = null;
    let planCanRemoveCompleted = false;
    let planCanClear = false;
    let planControlMode = '';
    let planCanRegisterExisting;
    let newBotRuntimeGroups;
    let planCanFinishOnEssenceExhausted;
    let planCatalog = [];
    let planSkills = [];
    let sharedFinish;
    let routines;
    let routineLinks = false;
    let draftRoutine = null;
    let draftRepeat = null;
    let planSharkBank;
    let planObserved;
    let activityChoice = null;
    let copySourceKind;
    let copyPreview;
    let copyVersion = 0;
    let draft = [];
    let expandedPlanStep = null;
    let editing = null;
    let planEditBase = null;
    let removedCompletedIndexes = [];
    let planConflict = false;
    let planSubmitting = false;
    let planReloading = false;
    let planSaved = false;
    let planChanged = false;
    let planVersion = 0;
    let planWatch;
    let planReview;
    let planReviewBaseline;
    let registeredBot = false;

    const planUrl = (bot = planBot) => '/bots/activity?view=plan' + (bot ? '&bot=' + encodeURIComponent(bot) : '');
    const planCopySources = () => roster.filter(({ name, hasPlan }) => hasPlan && name !== planBot);
    function setNewBotGroups(groups, reset = false) {
        newBotRuntimeGroups = Array.isArray(groups) ? groups : undefined;
        for (const select of [planGroup, registerGroup]) {
            const previous = reset ? '' : select.value;
            const previousLabel = select.selectedOptions[0]?.label ?? previous;
            const choices = (newBotRuntimeGroups ?? []).map(group => new Option(group.name + (group.mode === 'client'
                ? ' · Shared Lite clients' : ' · Shared Lite clients and SDK tasks'), group.id));
            select.replaceChildren(new Option('Dedicated', ''), ...choices);
            const unavailable = previous && !choices.some(option => option.value === previous);
            if (unavailable) {
                const option = new Option(previousLabel, previous);
                option.disabled = true;
                select.add(option);
            }
            select.value = previous;
            select.setCustomValidity(unavailable ? 'This runtime group is unavailable. Choose another group or Dedicated.' : '');
            select.disabled = !newBotRuntimeGroups && !unavailable;
            select.parentElement.querySelector('[data-group-unavailable]').hidden = reset || !!newBotRuntimeGroups;
        }
    }
    for (const select of [planGroup, registerGroup]) select.addEventListener('change', () => select.setCustomValidity(''));
    async function refreshNewBotGroups(version) {
        try {
            const catalog = await request('/bots/activity?view=plan');
            if (planDialog.open && !planBot && planVersion === version) setNewBotGroups(catalog.runtimeGroups);
        } catch {
            // The submission error stays visible; the operator can retry or reopen the dialog.
        }
    }
    const metaFor = id => planCatalog.find(entry => entry.id === id);
    const displayActivityLabel = entry => entry.verification === 'verified' ? `${entry.label} · Verified`
        : entry.verification === 'lockstep-verified' ? `${entry.label} · Lockstep Verified`
        : entry.verification === 'unverified' ? `${entry.label} · Unverified` : entry.label;
    const labelFor = id => {
        const entry = metaFor(id);
        return entry ? displayActivityLabel(entry) : id === 'skip-tutorial' ? 'Skip Tutorial Island' : id;
    };
    const checkboxOptionsFor = (task, finish) => (metaFor(task)?.options ?? []).filter(option => option.type === 'checkbox' &&
        (option.id !== 'banking' || !finish || ![finish, ...finish.anyOf ?? []].some(rule => rule.type === 'shark-stock-low')) &&
        (option.id !== 'finishOnEssenceExhausted' || (!sharedFinish || !finish) && finish?.type !== 'essence-exhausted') &&
        (option.id !== 'rangedTraining' || !finish || !sharedFinish && (finish.type === 'minutes' || finish.type === 'forever')));
    const miningSiteOptionFor = task => metaFor(task)?.options?.find(option => option.id === 'miningSite' && option.type === 'choice');
    const playerOptionsFor = task => (metaFor(task)?.options ?? []).filter(option => option.type === 'player');
    const ammoOptionFor = (task, id = 'blockedRangedAmmo') => metaFor(task)?.options?.find(option => option.id === id && option.type === 'multiple');
    const isRangedStep = step => step.finish.version ? step.options?.rangedTraining === true : step.finish.type === 'level' ? step.finish.skill === 'Ranged'
        : (step.finish.type === 'minutes' || step.finish.type === 'forever') && step.options?.rangedTraining === true;
    const blockedAmmoFor = (step, option) => step.options?.[option.id] ?? option.defaults;
    const questChoices = () => planCatalog.filter(entry => entry.category === 'Quests');
    const draftCurrentIndex = () => draftRoutine ? 0 : planEditBase.index - removedCompletedIndexes.length;
    const canEditCompletePlan = () => planCanRemoveCompleted && planState?.status === 'complete' && planState.steps.length > 0;
    const changesRoutine = () => draftRoutine && (JSON.stringify(draft) !== JSON.stringify(draftRoutine.steps) ||
        JSON.stringify(draftRepeat) !== JSON.stringify(draftRoutine.repeat ?? null));
    const appliesRoutine = () => draftRoutine && (!planEditBase || planEditBase.routine?.name !== draftRoutine.name);
    const bankItem = meta => meta?.bankStockItem ?? meta?.stockTargetItem;
    const conditionLabel = (finish, stockItem) => finish.type === 'level' ? (Number.isFinite(finish.level) ? `Until ${finish.skill} ${finish.level}` : 'Set target level')
        : finish.type === 'melee-levels' ? (Object.entries(finish.levels ?? {}).map(([skill, level]) => skill + ' ' + level).join(' and ') || 'Choose a target')
        : finish.type === 'minutes' ? (Number.isFinite(finish.minutes) ? `${finish.minutes} min` : 'Set duration')
        : finish.type === 'essence-exhausted' ? 'Until rune essence runs out'
        : finish.type === 'alch-supplies-exhausted' ? 'Until yew longbows or Nature runes run out'
        : finish.type === 'shark-stock-low' ? (Number.isFinite(finish.quantity) ? `Until ${finish.quantity.toLocaleString()} or fewer cooked sharks` : 'Set shark stock threshold')
        : finish.type === 'bank-stock' ? `Until ${(Number.isFinite(finish.quantity) ? finish.quantity.toLocaleString('en-US') : '…')} ${stockItem ? stockItem + ' ' : ''}in bank`
        : finish.type === 'forever' ? 'Until stopped' : finish.type === 'complete' ? 'Until complete' : 'Choose a finish condition';
    const finishLabel = (finish, stockItem) => [finish, ...finish.anyOf ?? []].map(rule => conditionLabel(rule, stockItem)).join(' or ');
    const stepFinishLabel = step => finishLabel(step.finish, bankItem(metaFor(step.task))) +
        (step.options?.finishOnEssenceExhausted && step.finish.type !== 'essence-exhausted' ? ' or until rune essence runs out' : '');
    const requirementLabel = req => req.type === 'quest' ? labelFor(req.task) : `${req.skill} ${req.level}`;

    function pendingRequirements(step) {
        const requirements = [...(metaFor(step.task)?.requirements ?? []), ...step.requirements];
        return [...new Set(requirements.filter(req => {
            if (req.type === 'level') {
                const observed = planObserved?.levels?.[req.skill];
                return Number.isFinite(observed) && observed < req.level;
            }
            const observed = planObserved?.quests?.[metaFor(req.task)?.journal];
            return observed && observed !== 'complete';
        }).map(requirementLabel))];
    }

    function sharkBankProgress(step) {
        if (!planSharkBank || !(step.finish.type === 'shark-stock-low' ||
            step.finish.type === 'bank-stock' && bankItem(metaFor(step.task)) === 'cooked sharks')) return '';
        const count = planSharkBank.count.toLocaleString();
        const progress = step.finish.type === 'bank-stock'
            ? `${count} / ${step.finish.quantity.toLocaleString()} cooked sharks in bank` : `${count} cooked sharks last seen in bank`;
        return `${progress} · ${labelTime(planSharkBank.at)}`;
    }

    function node(tag, text, className) {
        const element = document.createElement(tag);
        if (text) element.textContent = text;
        if (className) element.className = className;
        return element;
    }

    function planButton(text, fn, title = text) {
        const button = node('button', text);
        button.type = 'button';
        button.title = title;
        button.setAttribute('aria-label', title);
        button.addEventListener('click', fn);
        return button;
    }

    function planField(label, input) {
        const field = node('label', label);
        input.setAttribute('aria-label', label);
        field.append(input);
        if (input.type === 'number') {
            const error = node('small', '', 'plan-field-error');
            const showError = () => {
                const invalid = !input.validity.valid;
                input.setAttribute('aria-invalid', String(invalid));
                setText(error, invalid ? input.validationMessage : '');
            };
            input.addEventListener('input', showError);
            input.addEventListener('invalid', showError);
            field.append(error);
            showError();
        }
        return field;
    }

    function planSelect(values, value, change) {
        const select = node('select');
        values.forEach(([id, text]) => select.append(new Option(text, id)));
        select.value = value;
        select.addEventListener('change', () => change(select.value));
        return select;
    }

    function planNumber(value, min, max, change) {
        const input = node('input');
        input.type = 'number';
        input.required = true;
        input.min = String(min);
        input.max = String(max);
        input.value = Number.isFinite(value) ? String(value) : '';
        input.addEventListener('input', () => change(input.valueAsNumber));
        return input;
    }

    function renderBlockedAmmo(step, option) {
        const allowed = option.id === 'allowedRangedAmmo';
        const section = node('fieldset', '', 'plan-blocked-ammo');
        const list = node('div', '', 'plan-ammo-list');
        const error = node('small', '', 'plan-field-error');
        const select = planSelect([['', 'Choose ammo'], ...option.choices.map(({ value, label }) => [value, label])], '', () => {
            add.disabled = !select.value;
        });
        const add = planButton(allowed ? 'Allow' : 'Block', () => {
            if (!select.value) return;
            save([...blockedAmmoFor(step, option), select.value]);
            select.focus();
        });
        const controls = node('div', '', 'plan-ammo-controls');
        controls.append(planField(allowed ? 'Ammo to allow' : 'Ammo to block', select), add);
        section.append(node('legend', option.label), list, controls, error);

        function save(values) {
            const selected = option.choices.filter(choice => values.includes(choice.value)).map(choice => choice.value);
            if (!allowed && selected.length === option.defaults.length && selected.every(value => option.defaults.includes(value))) {
                if (step.options) {
                    delete step.options[option.id];
                    if (!Object.keys(step.options).length) step.options = undefined;
                }
            } else (step.options ??= {})[option.id] = selected;
            refresh();
            renderPlanActions();
        }

        function refresh() {
            const selected = blockedAmmoFor(step, option);
            setText(error, allowed && !selected.length ? 'Choose at least one allowed ammo type.' : '');
            for (const choice of select.options) choice.disabled = selected.includes(choice.value);
            select.value = '';
            add.disabled = true;
            list.replaceChildren(...option.choices.filter(choice => selected.includes(choice.value)).map(choice => {
                const entry = node('div', '', 'plan-ammo-entry');
                const remove = planButton('Allow', () => {
                    save(selected.filter(value => value !== choice.value));
                    select.focus();
                }, `Allow ${choice.label.toLowerCase()}`);
                entry.append(node('span', choice.label), remove);
                return entry;
            }));
        }

        refresh();
        section.hidden = !isRangedStep(step);
        return section;
    }

    const finishNames = {
        minutes: 'Time spent', level: 'Skill level', 'melee-levels': 'Melee level targets', 'bank-stock': 'Bank total',
        'essence-exhausted': 'Rune essence runs out', 'alch-supplies-exhausted': 'Yew longbows or Nature runes run out', 'shark-stock-low': 'Cooked shark stock runs low',
        forever: 'Until stopped', complete: 'Quest completion',
    };
    const widePlan = window.matchMedia('(min-width:860px)');
    const compactFamilies = window.matchMedia('(max-width:540px)');
    const familyOrder = ['Mining', 'Fishing', 'Woodcutting', 'Fletching', 'Crafting', 'Thieving', 'Combat', 'Runecraft', 'Smithing', 'Agility', 'Quests'];
    widePlan.addEventListener('change', () => placePlanDetails());
    compactFamilies.addEventListener('change', () => {
        for (const nav of planForm.querySelectorAll('.plan-family-nav')) nav.setAttribute('aria-orientation', compactFamilies.matches ? 'horizontal' : 'vertical');
    });

    function finishModes(meta) {
        if (meta.finishModes) return meta.finishModes;
        // A web release can load while the worker still serves the previous catalog.
        if (meta.usage === 'once') return ['complete'];
        if (meta.stockTargetItem) return ['bank-stock'];
        return ['minutes', ...(meta.trains?.length ? ['level'] : []),
            ...(['craft-body-runes', 'craft-air-runes'].includes(meta.id) ? ['essence-exhausted'] : []),
            ...(meta.category === 'Mining' && meta.id.endsWith('-bank') ? ['bank-stock'] : []), 'forever'];
    }

    function defaultFinish(meta, type) {
        const rule = sharedFinish?.conditions[type];
        if (type === 'minutes') return { type, minutes: rule?.minutes.default ?? 30 };
        if (type === 'melee-levels') return { type, levels: { ...(rule?.defaults ?? { Attack: 50, Strength: 50, Defence: 50, Hitpoints: 60 }) }, style: 'Balanced' };
        if (type === 'level') return { type, skill: meta.trains[0], level: Math.max(rule?.level.default ?? 40, meta.minimumFinishLevel ?? 1) };
        if (rule?.quantity) return { type, quantity: rule.quantity.default };
        if (type === 'bank-stock') return { type, quantity: 250 };
        if (type === 'shark-stock-low') return { type, quantity: 0 };
        return { type };
    }

    function defaultStep(task) {
        const meta = metaFor(task);
        const modes = meta ? finishModes(meta) : ['complete'];
        const type = meta?.defaultFinish ?? (task === 'mine-iron-bank' && modes.includes('bank-stock') ? 'bank-stock' : modes[0]);
        return { task, requirements: [], finish: defaultFinish(meta, type) };
    }

    const levelKind = type => type === 'melee-levels' ? 'level' : type;
    const finishDraftValues = new WeakMap();
    const meleeStyleFor = step => step.options?.meleeStyle ?? [step.finish, ...step.finish.anyOf ?? []]
        .find(rule => rule.type === 'melee-levels')?.style ?? 'Balanced';

    function editableRules(step, ranged = isRangedStep(step)) {
        const meta = metaFor(step.task);
        const rules = [step.finish, ...step.finish.anyOf ?? []];
        if (sharedFinish && step.options?.finishOnEssenceExhausted && !rules.some(rule => rule.type === 'essence-exhausted')) {
            rules.push({ type: 'essence-exhausted' });
        }
        if (sharedFinish && meta?.meleeTraining && !ranged) return rules.map(rule => rule.type === 'level' && rule.skill !== 'Ranged'
            ? { type: 'melee-levels', levels: { [rule.skill]: rule.level } } : rule);
        return rules;
    }

    function saveFinishRules(step, rules, ranged = isRangedStep(step)) {
        const meleeStyle = meleeStyleFor(step);
        const [primary, ...alternates] = rules.map(({ anyOf, version, style, ...condition }) => condition);
        step.finish = { ...primary, version: sharedFinish.version, ...(alternates.length && { anyOf: alternates }) };
        const options = { ...step.options };
        delete options.finishOnEssenceExhausted;
        if (ranged) {
            options.rangedTraining = true;
            delete options.meleeStyle;
            if (options.allowedRangedAmmo) delete options.blockedRangedAmmo;
        } else {
            delete options.rangedTraining;
            delete options.allowedRangedAmmo;
            delete options.blockedRangedAmmo;
            if (metaFor(step.task)?.meleeTraining && meleeStyle !== 'Balanced') options.meleeStyle = meleeStyle;
        }
        if (rules.some(rule => rule.type === 'shark-stock-low')) options.banking = true;
        step.options = Object.keys(options).length ? options : undefined;
    }

    function renderCombatSettings(panel, step, index, meta) {
        if (!sharedFinish || !meta.meleeTraining) return;
        const section = node('fieldset', '', 'plan-section');
        section.append(node('legend', 'Training settings'));
        const ranged = isRangedStep(step);
        const modes = node('div', '', 'plan-end');
        if (ammoOptionFor(step.task)) {
            const method = planSelect([['melee', 'Melee'], ['ranged', 'Ranged']], ranged ? 'ranged' : 'melee', mode => {
                const useRanged = mode === 'ranged';
                const rules = editableRules(step).map(rule => levelKind(rule.type) !== 'level' ? rule : useRanged
                    ? { type: 'level', skill: 'Ranged', level: undefined } : { type: 'melee-levels', levels: {} });
                saveFinishRules(step, rules, useRanged);
                renderPlan(index, 'combat-method');
            });
            method.dataset.focusKey = 'combat-method';
            modes.append(planField('Combat method', method));
        }
        if (ranged) {
            const only = !!step.options?.allowedRangedAmmo;
            const policy = planSelect([['auto', 'Auto-select compatible ammo'], ['only', 'Use only selected ammo']], only ? 'only' : 'auto', mode => {
                if (mode === 'only') (step.options ??= {}).allowedRangedAmmo = [];
                else if (step.options) delete step.options.allowedRangedAmmo;
                saveFinishRules(step, editableRules(step), true);
                renderPlan(index, 'ammo-policy');
            });
            policy.dataset.focusKey = 'ammo-policy';
            modes.append(planField('Ammo policy', policy));
            section.append(modes, renderBlockedAmmo(step, ammoOptionFor(step.task, only ? 'allowedRangedAmmo' : 'blockedRangedAmmo')));
        } else {
            const style = planSelect(meta.meleeTraining.styles.map(key => [key, key]), meleeStyleFor(step), value => {
                (step.options ??= {}).meleeStyle = value;
                saveFinishRules(step, editableRules(step), false);
            });
            modes.append(planField('Melee style', style));
            section.append(modes);
        }
        panel.append(section);
    }

    function renderSharedFinish(panel, step, index, meta) {
        const ranged = isRangedStep(step);
        const rules = editableRules(step, ranged);
        const section = node('fieldset', '', 'plan-section');
        section.append(node('legend', 'Finish when'));
        const available = finishModes(meta).filter(type => {
            if (type === 'forever') return index === draft.length - 1 && !draftRepeat;
            if (meta.meleeTraining && levelKind(type) === 'level') return ranged ? type === 'level' : type === 'melee-levels';
            return true;
        });
        const alternateModes = available.filter(type => type !== 'forever');
        const values = finishDraftValues.get(step) ?? new Map();
        finishDraftValues.set(step, values);
        const selectRule = (position, type) => {
            const previous = rules[position];
            if (previous.type) values.set(previous.type, structuredClone(previous));
            rules[position] = values.has(type) ? structuredClone(values.get(type)) : defaultFinish(meta, type);
            if (type === 'level' && ranged) rules[position].skill = 'Ranged';
            if (type === 'level' && !ranged && !meta.trains.includes(rules[position].skill)) rules[position] = defaultFinish(meta, type);
            saveFinishRules(step, rules, ranged);
            renderPlan(index, 'finish-' + position);
        };
        for (const [position, rule] of rules.entries()) {
            const row = node('div', '', 'plan-condition');
            const fields = node('div', '', 'plan-end');
            const used = new Set(rules.filter((_, other) => position !== other).map(entry => levelKind(entry.type)));
            const modes = (position ? alternateModes : available).filter(type => !used.has(levelKind(type)));
            const choices = [['', 'Choose a condition'], ...modes.map(type => [type, sharedFinish.conditions[type].label])];
            const selected = modes.includes(rule.type) ? rule.type : '';
            const select = planSelect(choices, selected, type => selectRule(position, type));
            select.required = true;
            select.dataset.focusKey = 'finish-' + position;
            fields.append(planField(position ? 'Or finish when' : 'Condition', select));
            const save = () => saveFinishRules(step, rules, ranged);
            const spec = sharedFinish.conditions[rule.type];
            if (selected && rule.type === 'minutes') {
                fields.append(planField('Active minutes', planNumber(rule.minutes, spec.minutes.min, spec.minutes.max, value => {
                    rule.minutes = value;
                    save();
                })));
            } else if (selected && rule.type === 'level') {
                const skills = ranged ? ['Ranged'] : meta.trains;
                if (skills.length > 1) fields.append(planField('Skill', planSelect(skills.map(skill => [skill, skill]), rule.skill, value => {
                    rule.skill = value;
                    save();
                })));
                fields.append(planField(skills.length === 1 ? `${skills[0]} target level` : 'Target base level',
                    planNumber(rule.level, meta.minimumFinishLevel ?? spec.level.min, spec.level.max, value => { rule.level = value; save(); })));
            } else if (selected && rule.type === 'melee-levels') {
                const levels = node('div', '', 'plan-end plan-melee-levels');
                const error = node('p', '', 'plan-field-error');
                let first;
                const validateTargets = () => {
                    const message = Object.keys(rule.levels).length ? '' : 'Set at least one base-level target.';
                    first?.setCustomValidity(message);
                    setText(error, message);
                };
                for (const skill of meta.meleeTraining.skills) {
                    const input = planNumber(rule.levels[skill], spec.level.min, spec.level.max, value => {
                        if (Number.isFinite(value)) rule.levels[skill] = value;
                        else delete rule.levels[skill];
                        validateTargets();
                        save();
                    });
                    input.required = false;
                    first ??= input;
                    levels.append(planField(skill + ' target', input));
                }
                validateTargets();
                row.append(levels, error);
            } else if (selected && spec.quantity) {
                const item = spec.supply ?? bankItem(meta) ?? 'items';
                const label = item[0].toUpperCase() + item.slice(1) + (spec.supply ? ' remaining' : ' in bank');
                fields.append(planField(label, planNumber(rule.quantity, spec.quantity.min, spec.quantity.max, value => {
                    rule.quantity = value;
                    save();
                })));
            }
            if (selected && spec.evidence) {
                const evidence = [spec.evidence, ...spec.locations || []].join(' · ');
                row.append(node('p', evidence, 'plan-quantity-hint'));
            }
            if (position) fields.append(planButton('Remove', () => {
                if (rule.type) values.set(rule.type, structuredClone(rule));
                rules.splice(position, 1);
                save();
                renderPlan(index, 'finish-' + (position - 1));
            }, 'Remove alternate finish'));
            row.prepend(fields);
            section.append(row);
        }
        if (rules.length <= sharedFinish.maxAlternates && alternateModes.some(type =>
            !rules.some(rule => levelKind(rule.type) === levelKind(type)))) {
            section.append(planButton('Add alternate finish', () => {
                rules.push({ type: '' });
                saveFinishRules(step, rules, ranged);
                renderPlan(index, 'finish-' + (rules.length - 1));
            }));
        }
        panel.append(section);
    }

    function renderRequirement(item, step, index, stepIndex) {
        const row = node('div', '', 'plan-requirement');
        const kind = planSelect([['level', 'Skill level'], ['quest', 'Quest']], item.type, type => {
            step.requirements[index] = type === 'quest'
                ? { type, task: questChoices().find(q => q.id !== step.task)?.id }
                : { type, skill: planSkills[0], level: 10 };
            renderPlan(stepIndex, 'requirement-' + index);
        });
        kind.dataset.focusKey = 'requirement-' + index;
        const field = item.type === 'quest'
            ? planField('Quest', planSelect(questChoices().filter(q => q.id !== step.task)
                .map(q => [q.id, displayActivityLabel(q)]), item.task, task => { item.task = task; }))
            : planField('Skill', planSelect(planSkills.map(skill => [skill, skill]), item.skill, skill => { item.skill = skill; }));
        row.append(planField('Requirement type', kind), field);
        if (item.type === 'level') row.append(planField('Minimum level', planNumber(item.level, 1, 99, value => { item.level = value; })));
        row.append(planButton('Remove', () => {
            step.requirements.splice(index, 1);
            renderPlan(stepIndex, step.requirements.length ? 'requirement-' + Math.min(index, step.requirements.length - 1) : 'prerequisites');
        }, 'Remove this requirement'));
        return row;
    }

    function changePlanActivity(index, entry, focusKey) {
        const step = draft[index];
        if (!entry || !step) return;
        if (entry.id !== step.task) {
            const next = defaultStep(entry.id);
            const sameFamily = entry.category === metaFor(step.task)?.category;
            if (sharedFinish && sameFamily) {
                const supported = new Set((entry.options ?? []).map(option => option.id));
                next.options = Object.fromEntries(Object.entries(step.options ?? {}).filter(([id]) => supported.has(id)));
                const miningSiteOption = miningSiteOptionFor(entry.id);
                if (next.options.miningSite && !miningSiteOption?.choices.includes(next.options.miningSite)) delete next.options.miningSite;
                if (entry.meleeTraining && !isRangedStep(step)) next.options.meleeStyle = meleeStyleFor(step);
                const ranged = !!ammoOptionFor(entry.id) && isRangedStep(step);
                const rules = editableRules(step).map(rule => {
                    if (!finishModes(entry).includes(rule.type)) return { type: '' };
                    if (rule.type === 'level' && (!entry.trains?.includes(rule.skill) || (rule.skill === 'Ranged') !== ranged)) return { type: '' };
                    return rule;
                });
                saveFinishRules(next, rules, ranged);
            } else if (sameFamily && finishModes(entry).includes(step.finish.type) &&
                (step.finish.type !== 'level' || entry.trains?.includes(step.finish.skill))) {
                next.finish = step.finish.type === 'level'
                    ? { ...step.finish, level: Math.max(step.finish.level, entry.minimumFinishLevel ?? 1) }
                    : { ...step.finish };
            }
            next.requirements = step.requirements.filter(req => req.type !== 'quest' || req.task !== next.task);
            if (!sharedFinish || !sameFamily) {
                for (const { id } of checkboxOptionsFor(next.task)) {
                    if (step.options?.[id] === true) (next.options ??= {})[id] = true;
                }
            }
            expandedPlanStep = draft[index] = next;
        }
        renderPlan(index, focusKey);
    }

    function finishActivityChoice(index, entry, key) {
        if (!entry) return;
        const adding = activityChoice && !activityChoice.replacing;
        activityChoice = null;
        if (adding) {
            expandedPlanStep = defaultStep(entry.id);
            draft.splice(index, 0, expandedPlanStep);
            renderPlan(index, key);
        } else changePlanActivity(index, entry, key);
    }

    function chooseActivityFamily(index, family, current) {
        if (!activityChoice && current?.category === family) return;
        if (family === 'Quests') {
            activityChoice = { index, replacing: activityChoice?.replacing ?? true, family };
            renderPlan();
            planForm.querySelector('#plan-activity-choice .plan-quest-filter input')?.focus();
            return;
        }
        const entry = (family === 'Mining' ? metaFor('mine-iron-bank') : undefined) ?? planCatalog.find(entry => entry.category === family);
        finishActivityChoice(index, entry, 'family');
    }

    function activityFamilies(index, current, panelId) {
        const categories = new Set(planCatalog.map(entry => entry.category));
        const families = [...new Set([...familyOrder.filter(family => categories.has(family)), ...categories])];
        const nav = node('nav', '', 'plan-family-nav');
        const selected = activityChoice?.family ?? current?.category;
        nav.setAttribute('role', 'tablist');
        nav.setAttribute('aria-label', 'Activity family');
        nav.setAttribute('aria-orientation', compactFamilies.matches ? 'horizontal' : 'vertical');
        families.forEach((family, position) => {
            const button = planButton(family, () => chooseActivityFamily(index, family, current));
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-controls', panelId);
            button.setAttribute('aria-selected', String(family === selected));
            button.tabIndex = family === selected || (!selected && !position) ? 0 : -1;
            if (button.tabIndex === 0) button.dataset.focusKey = 'family';
            button.addEventListener('keydown', event => {
                const offset = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
                if (!offset && event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? families.length - 1
                    : (position + offset + families.length) % families.length;
                nav.children[next]?.click();
            });
            nav.append(button);
        });
        return nav;
    }

    function renderQuestSelector(panel, selected, choose) {
        const search = node('input');
        search.type = 'search';
        search.autocomplete = 'off';
        const filter = planField('Search quests', search);
        filter.classList.add('plan-quest-filter');
        const quests = questChoices().sort((a, b) => a.label.localeCompare(b.label));
        const select = planSelect([], '', task => { if (task) choose(metaFor(task)); });
        select.dataset.focusKey = 'quest';
        function refresh() {
            const query = search.value.trim().toLowerCase();
            const matches = quests.filter(entry => entry.label.toLowerCase().includes(query));
            select.replaceChildren(new Option(matches.length ? 'Choose a quest' : 'No matching quests', ''),
                ...matches.map(entry => new Option(displayActivityLabel(entry), entry.id)));
            select.value = matches.some(entry => entry.id === selected) ? selected : '';
        }
        search.addEventListener('input', refresh);
        refresh();
        panel.append(filter, planField('Quest', select));
    }

    function renderActivityChoice() {
        const { index, replacing, family } = activityChoice;
        const layout = node('div', '', 'plan-layout');
        layout.id = 'plan-activity-choice';
        const panel = node('div', '', 'plan-controls');
        panel.id = 'plan-activity-choice-controls';
        panel.setAttribute('role', 'tabpanel');
        panel.append(node('h3', replacing ? 'Change activity' : 'Add activity', 'plan-kind'));
        if (family === 'Quests') renderQuestSelector(panel, '', entry => finishActivityChoice(index, entry, 'quest'));
        panel.append(planButton(replacing ? 'Cancel change' : 'Cancel add', () => {
            activityChoice = null;
            renderPlan(index, 'family');
            if (!replacing) planAdd.focus();
        }));
        layout.append(activityFamilies(index, undefined, panel.id), panel);
        return layout;
    }

    function renderActivitySelectors(step, index, meta) {
        const category = meta?.category;
        const variants = planCatalog.filter(entry => entry.category === category);
        const layout = node('div', '', 'plan-layout');
        const panel = node('div', '', 'plan-controls');
        const choose = (entry, key) => changePlanActivity(index, entry, key);
        layout.dataset.stepIndex = String(index);
        panel.id = 'plan-controls-' + index;
        panel.setAttribute('role', 'tabpanel');
        layout.append(activityFamilies(index, meta, panel.id), panel);
        if (!meta) {
            return { layout, panel };
        }
        const heading = node('div', '', 'plan-detail-header');
        heading.append(node('h3', displayActivityLabel(meta)));
        panel.append(heading);
        if (category === 'Quests') {
            renderQuestSelector(panel, step.task, entry => choose(entry, 'quest'));
            return { layout, panel };
        }
        const fields = node('div', '', 'plan-step-head');
        const selectors = meta.selectors ?? [];
        const sameFields = selectors.length && variants.every(entry => entry.selectors?.length === selectors.length &&
            selectors.every(({ label }, i) => entry.selectors[i].label === label));
        if (sameFields) {
            selectors.forEach(({ label, value }, i) => {
                const candidates = variants.filter(entry => selectors.slice(0, i).every((selector, j) =>
                    entry.selectors[j].value === selector.value));
                const options = new Map(candidates.map(entry => {
                    const text = entry.selectors[i].value;
                    return [text, category === 'Quests' ? displayActivityLabel(entry) : text];
                }));
                const key = 'selector-' + i;
                const select = planSelect([...options], value, selected => {
                    const matches = candidates.filter(entry => entry.selectors[i].value === selected);
                    const suffix = selectors.slice(i + 1);
                    const matchesRemaining = entry => suffix.filter((selector, j) =>
                        entry.selectors[i + j + 1].value === selector.value).length;
                    const preferred = matches.reduce((best, entry) =>
                        matchesRemaining(entry) > matchesRemaining(best) ? entry : best, matches[0]);
                    choose(preferred, key);
                });
                select.dataset.focusKey = key;
                fields.append(planField(label, select));
            });
        } else if (variants.length > 1) {
            const select = planSelect(variants.map(entry => [entry.id, displayActivityLabel(entry)]), step.task,
                task => choose(metaFor(task), 'activity'));
            select.dataset.focusKey = 'activity';
            fields.append(planField('Activity', select));
        }
        if (fields.childElementCount) panel.append(fields);
        return { layout, panel };
    }

    function renderStep(step, index) {
        const meta = metaFor(step.task);
        const row = node('li', '', 'plan-step');
        const head = node('div', '', 'plan-step-line');
        const heading = node('div');
        const title = planButton(labelFor(step.task), () => {
            activityChoice = null;
            expandedPlanStep = step;
            renderPlan(index, 'heading');
        }, 'Edit activity ' + (index + 1) + ', ' + labelFor(step.task));
        title.className = 'plan-step-label';
        title.dataset.focusKey = 'heading';
        title.setAttribute('aria-expanded', String(step === expandedPlanStep));
        const summary = node('small', stepFinishLabel(step), 'plan-step-summary');
        heading.append(title, summary);
        head.append(heading);
        if (!planReview) {
            const ordering = node('div', '', 'plan-order');
            for (const [symbol, offset, title] of [['↑', -1, 'Move activity up'], ['↓', 1, 'Move activity down']]) {
                const next = index + offset;
                const button = planButton(symbol, () => {
                    activityChoice = null;
                    [draft[index], draft[next]] = [draft[next], draft[index]];
                    renderPlan(next, 'heading');
                }, title);
                button.disabled = next < (planEditBase ? draftCurrentIndex() : 0) || next >= draft.length ||
                    (step.finish.type === 'forever' && next !== draft.length - 1) ||
                    (draft[next]?.finish.type === 'forever' && index !== draft.length - 1);
                ordering.append(button);
            }
            ordering.append(planButton('Remove', () => {
                activityChoice = null;
                draft.splice(index, 1);
                const next = Math.min(index, draft.length - 1);
                if (expandedPlanStep === step) expandedPlanStep = draft[next];
                renderPlan(next, 'heading');
                if (!planSteps.children[next]?.querySelector('.plan-step-label')) planAdd.focus();
            }, 'Remove this activity'));
            head.append(ordering);
        }
        row.append(head);
        const { layout, panel } = renderActivitySelectors(step, index, meta);
        layout.id = 'plan-step-layout-' + index;
        title.setAttribute('aria-controls', layout.id);
        layout.hidden = !!activityChoice || step !== expandedPlanStep;
        row.append(layout);
        if (!meta) return row;
        const ammoOption = !sharedFinish && ammoOptionFor(step.task);
        const ammo = ammoOption && renderBlockedAmmo(step, ammoOption);
        const showAmmo = () => { if (ammo) ammo.hidden = !isRangedStep(step); };
        for (const option of checkboxOptionsFor(step.task, step.finish)) {
            const input = node('input');
            input.type = 'checkbox';
            input.checked = step.options?.[option.id] === true;
            input.addEventListener('change', () => {
                if (input.checked) (step.options ??= {})[option.id] = true;
                else if (step.options) {
                    delete step.options[option.id];
                    if (!Object.keys(step.options).length) step.options = undefined;
                }
                showAmmo();
            });
            const field = node('label', '', 'plan-option');
            field.append(input, option.label);
            panel.append(field);
        }
        for (const option of playerOptionsFor(step.task)) {
            const input = node('input');
            input.type = 'text';
            input.required = true;
            input.maxLength = 12;
            input.pattern = '[A-Za-z0-9][A-Za-z0-9 ]{0,11}';
            input.value = step.options?.[option.id] ?? '';
            input.addEventListener('input', () => {
                const value = input.value.trim();
                if (value) (step.options ??= {})[option.id] = value;
                else if (step.options) {
                    delete step.options[option.id];
                    if (!Object.keys(step.options).length) step.options = undefined;
                }
            });
            panel.append(planField(option.label, input));
        }
        if (['craft-body-runes', 'craft-air-runes'].includes(step.task) && step.finish.type !== 'essence-exhausted' && planCanFinishOnEssenceExhausted === false) {
            panel.append(node('p', 'Restart the Fleet Desk worker from Updates to enable the rune essence finish option.', 'plan-quantity-hint'));
        }
        const miningSiteOption = miningSiteOptionFor(step.task);
        if (miningSiteOption) {
            const options = miningSiteOption.choices.map(value => [value, value]);
            panel.append(planField(miningSiteOption.label, planSelect(options, step.options?.miningSite ?? 'Automatic', value => {
                if (value !== 'Automatic') (step.options ??= {}).miningSite = value;
                else if (step.options) {
                    delete step.options.miningSite;
                    if (!Object.keys(step.options).length) step.options = undefined;
                }
                renderPlanActions();
            })));
        }
        renderCombatSettings(panel, step, index, meta);
        const optionsEnd = panel.children.length;
        if (sharedFinish && meta.usage === 'repeatable') renderSharedFinish(panel, step, index, meta);
        else if (meta.usage === 'repeatable' || !finishModes(meta).includes(step.finish.type)) {
            const stopRow = node('div', '', 'plan-end');
            const modes = finishModes(meta).filter(type => type !== 'forever' || step.finish.type === 'forever' ||
                index === draft.length - 1 && !draftRepeat);
            if (modes.length > 1 || !modes.includes(step.finish.type)) {
                const finish = planSelect(modes.map(type => [type, finishNames[type]]), step.finish.type, type => {
                    step.finish = defaultFinish(meta, type);
                    renderPlan(index, 'finish');
                });
                finish.required = true;
                finish.dataset.focusKey = 'finish';
                stopRow.append(planField('Finish when', finish));
            }
            if (step.finish.type === 'melee-levels' && meta.meleeTraining) {
                const goal = step.finish;
                const style = planSelect(meta.meleeTraining.styles.map(key => [key, key]), goal.style || 'Balanced', value => { goal.style = value; });
                stopRow.append(planField('Style preference', style));
                const levels = node('div', '', 'plan-end plan-melee-levels');
                let first;
                function validateTargets() {
                    first?.setCustomValidity(Object.keys(goal.levels).length ? '' : 'Enter at least one minimum level.');
                }
                for (const skill of meta.meleeTraining.skills) {
                    const input = planNumber(goal.levels[skill], 1, 99, value => {
                        if (Number.isFinite(value)) goal.levels[skill] = value;
                        else delete goal.levels[skill];
                        validateTargets();
                    });
                    input.required = false;
                    first ??= input;
                    levels.append(planField('Minimum ' + skill, input));
                }
                validateTargets();
                stopRow.append(levels);
            } else if (step.finish.type === 'minutes') {
                stopRow.append(planField('Minutes', planNumber(step.finish.minutes, 1, 10080, value => { step.finish.minutes = value; })));
            } else if (step.finish.type === 'level') {
                stopRow.append(planField('Skill', planSelect((meta.trains ?? []).map(skill => [skill, skill]), step.finish.skill, skill => {
                    step.finish.skill = skill;
                    showAmmo();
                })),
                    planField('Target level', planNumber(step.finish.level, meta.minimumFinishLevel ?? 1, 99, value => { step.finish.level = value; })));
            } else if (step.finish.type === 'bank-stock') {
                const item = bankItem(meta);
                const label = item ? `${item[0].toUpperCase()}${item.slice(1)} in bank` : 'Quantity in bank';
                stopRow.append(planField(label,
                    planNumber(step.finish.quantity, 1, 100000, value => { step.finish.quantity = value; })));
            } else if (step.finish.type === 'shark-stock-low') {
                stopRow.append(planField('Cooked sharks remaining',
                    planNumber(step.finish.quantity, 0, 100000, value => { step.finish.quantity = value; })));
            }
            panel.append(stopRow);
        }
        for (const el of [...panel.children].slice(optionsEnd)) el.classList.add('finish-editor');
        if (ammo) panel.append(ammo);
        panel.addEventListener('input', () => { summary.textContent = stepFinishLabel(step); });
        panel.addEventListener('change', () => { summary.textContent = stepFinishLabel(step); });
        const requirements = node('details', '', 'plan-requirements');
        requirements.open = step.requirements.length > 0;
        const toggle = node('summary', 'Prerequisites' + (step.requirements.length ? ` (${step.requirements.length} added)` : ''));
        toggle.dataset.focusKey = 'prerequisites';
        requirements.append(toggle);
        if (meta?.requirements?.length) requirements.append(node('p', 'Automatic · ' + meta.requirements.map(requirementLabel).join(' · ')));
        step.requirements.forEach((item, i) => requirements.append(renderRequirement(item, step, i, index)));
        const add = planButton('Add prerequisite', () => {
            step.requirements.push({ type: 'level', skill: planSkills[0], level: 10 });
            renderPlan(index, 'requirement-' + (step.requirements.length - 1));
        });
        add.disabled = step.requirements.length >= 4;
        requirements.append(add);
        panel.append(requirements);
        return row;
    }

    const repeatChoices = [['', 'Run once'], ['forever', 'Until stopped'], ['cycles', 'Until a cycle count'],
        ['minutes', 'Until active time'], ['level', 'Until a skill level']];

    function repeatLabel(repeat) {
        if (!repeat) return 'Run once';
        if (repeat.type === 'forever') return 'Repeat until stopped';
        if (repeat.type === 'cycles') return `Run ${repeat.cycles} ${repeat.cycles === 1 ? 'cycle' : 'cycles'}`;
        if (repeat.type === 'minutes') return `Repeat until ${repeat.minutes} active min`;
        return `Repeat until ${repeat.skill} ${repeat.level}`;
    }

    function renderPlanRepeat() {
        planRepeat.replaceChildren();
        planRepeat.hidden = editing ? !routines || !!planReview : !planState?.repeat && !planState?.routine;
        if (planRepeat.hidden) return;
        if (!editing) {
            if (!planState.repeat) {
                planRepeat.append(node('strong', repeatLabel()));
                return;
            }
            const cycles = planState.cycles ?? 0;
            const progress = planState.status === 'complete' ? `${cycles} complete` : `Cycle ${cycles + 1}`;
            const time = planState.repeat.type === 'minutes' ? ` · ${Math.floor((planState.repeatElapsedMs ?? 0) / 60_000)} active min` : '';
            planRepeat.append(node('strong', `${repeatLabel(planState.repeat)} · ${progress}${time}`));
            return;
        }
        const fields = node('div', '', 'plan-end');
        const mode = planSelect(repeatChoices, draftRepeat?.type ?? '', type => {
            draftRepeat = type === 'cycles' ? { type, cycles: 2 }
                : type === 'minutes' ? { type, minutes: 60 }
                : type === 'level' ? { type, skill: 'Thieving', level: 90 }
                : type ? { type } : null;
            renderPlan();
            planRepeat.querySelector('select')?.focus();
        });
        fields.append(planField('Repeat', mode));
        if (draftRepeat?.type === 'cycles') fields.append(planField('Cycles',
            planNumber(draftRepeat.cycles, 1, 10000, value => { draftRepeat.cycles = value; })));
        if (draftRepeat?.type === 'minutes') fields.append(planField('Active minutes',
            planNumber(draftRepeat.minutes, 1, 10080, value => { draftRepeat.minutes = value; })));
        if (draftRepeat?.type === 'level') fields.append(planField('Skill',
            planSelect(planSkills.map(skill => [skill, skill]), draftRepeat.skill, value => { draftRepeat.skill = value; })),
            planField('Target level', planNumber(draftRepeat.level, 1, 99, value => { draftRepeat.level = value; })));
        planRepeat.append(fields);
    }

    let finishOnly = false;
    const planFull = planDialog.querySelector('#plan-full');
    function compactPlan(enabled) {
        finishOnly = enabled;
        planFull.hidden = !enabled;
        planDialog.classList.toggle('finish-only', enabled);
    }
    planFull.onclick = () => {
        compactPlan(false);
        placePlanDetails();
        renderPlanActions();
        planForm.querySelector('.plan-layout:not([hidden]) select')?.focus();
    };
    function placePlanDetails() {
        for (const layout of planForm.querySelectorAll('.plan-layout')) {
            const row = layout.id === 'plan-activity-choice' && !activityChoice?.replacing
                ? planSteps.querySelector('#plan-pending-step')
                : planSteps.querySelector(`[data-index="${layout.dataset.stepIndex ?? activityChoice?.index}"]`);
            const parent = widePlan.matches || finishOnly ? planStepDetails : row;
            if (parent && layout.parentElement !== parent) parent.append(layout);
        }
    }

    function focusPlanStep(index, key) {
        if (!key) return;
        const selector = '[data-focus-key="' + key + '"]';
        (planSteps.querySelector(`[data-index="${index}"]`)?.querySelector(selector) ??
            planForm.querySelector(`#plan-step-layout-${index} ${selector}`))?.focus();
    }

    function planDraftDirty() {
        if (draftRoutine) return appliesRoutine() || changesRoutine();
        if (editing === 'new') return draft.length > 0;
        return editing === 'update' && (removedCompletedIndexes.length > 0 || JSON.stringify(draft) !== JSON.stringify(planEditBase.steps) ||
            JSON.stringify(draftRepeat) !== JSON.stringify(planEditBase.repeat ?? null));
    }

    function submittedSteps(fromStart = false) {
        const editableFrom = fromStart || !planEditBase ? 0 : draftCurrentIndex();
        if (!sharedFinish || planReview) return draft;
        return draft.map((step, index) => {
            if (index < editableFrom || !metaFor(step.task)) return step;
            const before = planEditBase?.steps[index + removedCompletedIndexes.length];
            if (!fromStart && JSON.stringify(step) === JSON.stringify(before)) return step;
            const next = structuredClone(step);
            saveFinishRules(next, editableRules(next));
            return next;
        });
    }

    function planEditMessage() {
        if (planConflict) return 'Cancel edits to load the latest plan and routine.';
        if (draftRoutine) return appliesRoutine() && !changesRoutine() ? 'This bot will use future updates to the routine.'
            : 'Changes apply to all bots using this routine.';
        if (planControlMode && editing !== 'update') return 'Turn off ' + planControlMode + ' on the bot card to start or resume a plan.';
        if (editing !== 'update') return planSaved ? 'Changes saved.' : '';
        if (planReview) {
            if (planReview.state === 'queued') return 'Saving approves these settings for the next launch.';
            return planReview.checkpoint === 'unsupported' ? 'Pause this activity before saving reviewed settings.'
                : 'Saving applies the reviewed settings at a safe point.';
        }
        if (planCanClear && !draft.length) return 'Clear plan removes all saved activities.';
        if (!planCanRemoveCompleted && planEditBase.index > 0 && !planDraftDirty()) {
            return 'Restart the Fleet Desk worker from Updates to remove completed activities.';
        }
        if (planEditBase.status === 'complete') return draft.length > draftCurrentIndex()
            ? 'Save changes, then resume the new activities when ready.' : 'Save changes to the completed plan.';
        if (planEditBase.status !== 'running') return 'Save changes to this plan. Resume when ready.';
        const oldStep = planEditBase.steps[planEditBase.index];
        const nextStep = draft[draftCurrentIndex()];
        if (!nextStep) return 'Saving leaves no activities queued after the completed steps.';
        if (JSON.stringify(oldStep) === JSON.stringify(nextStep)) {
            if (JSON.stringify(draftRepeat) !== JSON.stringify(planEditBase.repeat ?? null)) return 'After save, Fleet Desk will use the new repeat rule.';
            return removedCompletedIndexes.length ? 'Removing completed activities keeps the current activity running.'
                : 'Changes to queued steps keep the current activity running.';
        }
        const skill = finish => finish.type === 'level' ? finish.skill : undefined;
        const target = (finish, type) => [finish, ...finish.anyOf ?? []].find(condition => condition.type === type)?.quantity;
        if (oldStep && (oldStep.finish.type === 'melee-levels' || nextStep.finish.type === 'melee-levels') &&
            JSON.stringify(oldStep.finish) !== JSON.stringify(nextStep.finish)) return 'Saving will recheck these targets and may relaunch the current activity.';
        if (!oldStep || oldStep.task !== nextStep.task || skill(oldStep.finish) !== skill(nextStep.finish) ||
            target(oldStep.finish, 'bank-stock') !== target(nextStep.finish, 'bank-stock') ||
            target(oldStep.finish, 'shark-stock-low') !== target(nextStep.finish, 'shark-stock-low')) {
            return `After save · ${labelFor(nextStep.task)} · ${stepFinishLabel(nextStep)}. Fleet Desk may switch the running task.`;
        }
        const ammo = ammoOptionFor(nextStep.task);
        if ((ammo && isRangedStep(nextStep) && JSON.stringify(blockedAmmoFor(oldStep, ammo)) !== JSON.stringify(blockedAmmoFor(nextStep, ammo))) ||
            JSON.stringify(oldStep.options?.allowedRangedAmmo) !== JSON.stringify(nextStep.options?.allowedRangedAmmo) ||
            meleeStyleFor(oldStep) !== meleeStyleFor(nextStep) || isRangedStep(oldStep) !== isRangedStep(nextStep) ||
            checkboxOptionsFor(nextStep.task).some(({ id }) => id !== 'finishOnEssenceExhausted' &&
            (oldStep.options?.[id] === true) !== (nextStep.options?.[id] === true)) ||
            playerOptionsFor(nextStep.task).some(({ id }) => oldStep.options?.[id] !== nextStep.options?.[id]) ||
            oldStep.options?.miningSite !== nextStep.options?.miningSite) {
            return 'Saving this change may restart the current activity with the new options.';
        }
        if (JSON.stringify(oldStep.requirements) !== JSON.stringify(nextStep.requirements) || planEditBase.work?.inserted) {
            return 'The current activity may change after Fleet Desk checks the updated step and its prerequisites.';
        }
        return 'The current task can continue if it still needs to reach the updated finish condition.';
    }

    function renderPlanActions() {
        planDialog.dataset.editing = String(!!editing);
        const routine = editing ? draftRoutine ?? planEditBase?.routine : planState?.routine;
        setText(planRoutineLink, routine ? `Routine · ${routine.name}` : '');
        planRoutineLink.hidden = !routine;
        const running = planState?.status === 'running' && (planState.work ?? planState.steps[planState.index]);
        setText(planLive, editing && running ? `Running now · ${labelFor(running.task)}` : '');
        planLive.hidden = !planLive.textContent;
        planNewBotFields.hidden = !!planBot || !editing;
        planName.disabled = planNewBotFields.hidden || planSubmitting;
        planGroup.disabled = planName.disabled || (!newBotRuntimeGroups && !planGroup.value);
        registerBotOpen.hidden = !!planBot;
        registerBotOpen.disabled = planSubmitting || planCanRegisterExisting === undefined;
        planSteps.inert = planStepDetails.inert = planRepeat.inert = planSubmitting;
        planAdd.hidden = !editing || !!planReview;
        planAdd.disabled = planSubmitting || !!activityChoice || draft.length >= 12;
        planCopy.hidden = !planBot || !editing || !!planReview || !!draftRoutine || !planCopySources().length;
        planCopy.disabled = planSubmitting || planReloading || planConflict;
        const invalidSteps = [planSteps, planStepDetails, planRepeat].some(section => section.querySelector('input:invalid, select:invalid')) ||
            !!editing && draft.slice(planEditBase ? draftCurrentIndex() : 0).some(step => !metaFor(step.task) ||
                isRangedStep(step) && step.options?.allowedRangedAmmo?.length === 0);
        const invalidRepeat = !!draftRepeat && draft.some(step => step.finish.type === 'forever');
        planLoadRoutine.hidden = !editing || !!planReview || !routines?.length;
        planSaveRoutine.hidden = !editing || !!planReview || !!draftRoutine || !routines;
        planLoadRoutine.disabled = planSubmitting || planReloading || planConflict;
        planSaveRoutine.disabled = planLoadRoutine.disabled || !!activityChoice || !draft.length || invalidSteps || invalidRepeat;
        planEdit.hidden = !!editing || !planState;
        planEdit.disabled = planSubmitting || planReloading;
        planEdit.textContent = planState?.routine && routineLinks ? 'Edit routine' :
            planState?.status === 'complete' && !canEditCompletePlan() ? 'New plan' : 'Edit plan';
        planNew.hidden = !!editing || !canEditCompletePlan();
        planNew.disabled = planSubmitting || planReloading;
        planCancelEdit.hidden = !editing || (!planState && editing === 'new' && !draftRoutine);
        planCancelEdit.disabled = planSubmitting;
        planClear.hidden = !planCanClear || !!editing || !planState;
        planClear.disabled = planSubmitting || planReloading;
        planClose.disabled = planSubmitting;
        planSave.hidden = !editing && (!planState || planState.status === 'complete');
        const clearingCompletedPlan = planEditBase?.status === 'complete' && removedCompletedIndexes.length > 0;
        const clearingPlan = editing === 'update' && !draftRoutine && planCanClear && !draft.length;
        planSave.disabled = planSubmitting || planReloading || !!activityChoice || (!!editing && !draft.length && !clearingCompletedPlan && !clearingPlan) ||
            (!!editing && (invalidSteps || invalidRepeat)) ||
            (planControlMode && (editing === 'new' || !editing && planState?.status !== 'running')) || planConflict ||
            (editing === 'update' && !planDraftDirty() && !planReview);
        if (finishOnly && (!editing || planConflict || planForm.querySelector('.plan-layout:not([hidden]) input:invalid:not(.finish-editor input)'))) {
            compactPlan(false);
            placePlanDetails();
        }
        planSave.textContent = finishOnly ? 'Save finish' : changesRoutine() ? 'Update shared routine'
            : appliesRoutine() ? editing === 'update' ? 'Apply routine' : planBot ? 'Start routine' : 'Create bot and start'
            : editing === 'update' ? planReview ? 'Save reviewed settings' : clearingPlan ? 'Clear plan' : 'Save changes' : editing ? planBot ? 'Start plan' : 'Create bot and start'
            : planState?.status === 'running' ? 'Pause plan' : 'Resume plan';
        setText(planEditStatus, editing && invalidRepeat ? 'Give every activity a finish condition before repeating the plan.' : planEditMessage());
        setHidden(planEditStatus, !planEditStatus.textContent);
    }

    function renderPlan(focusIndex, focusKey) {
        renderPlanRepeat();
        setHidden(planReviewSettings, !planReview || editing !== 'update');
        if (!planReviewSettings.hidden) {
            const saved = updateSettingsList(planReview.settings);
            planReviewSettings.replaceChildren(node('strong', `Review step ${planReview.index + 1}`));
            if (planReview.reason) planReviewSettings.append(node('p', planReview.reason));
            if (saved.childElementCount) planReviewSettings.append(node('small', 'Saved settings'), saved);
        }
        const list = editing ? draft : planState?.steps ?? [];
        const current = draftRoutine ? undefined : planEditBase ? draftCurrentIndex() : planState?.index;
        const completedIndexes = draftRoutine ? [] : planEditBase?.steps.slice(0, planEditBase.index).map((_, index) => index)
            .filter(index => !removedCompletedIndexes.includes(index));
        const editable = (index) => editing && (!!draftRoutine || editing !== 'update' ||
            index >= current && (!planReview || index === planReview.index));
        if (!list.some((step, index) => step === expandedPlanStep && editable(index))) {
            expandedPlanStep = list.find((_, index) => editable(index));
        }
        planStepDetails.replaceChildren();
        planSteps.replaceChildren(...list.map((step, index) => {
            const state = index < current ? 'done' : index === current ? 'current' : 'queued';
            const canEdit = editable(index);
            const row = canEdit ? renderStep(step, index) : node('li', '', 'plan-step plan-readonly');
            row.dataset.index = String(index);
            if (canEdit && planReview) row.dataset.review = 'true';
            if (!canEdit) {
                const heading = node('strong', labelFor(step.task));
                if (editing === 'update' && state === 'done' && planCanRemoveCompleted && !planReview) {
                    const title = node('div', '', 'plan-completed-heading');
                    const remove = planButton('Remove', () => {
                        activityChoice = null;
                        removedCompletedIndexes.push(completedIndexes[index]);
                        draft.splice(index, 1);
                        renderPlan();
                        const next = planSteps.children[index] ?? planSteps.children[index - 1];
                        (next?.querySelector('[data-remove-completed], select') ?? planSave).focus();
                    }, `Remove completed activity ${labelFor(step.task)}`);
                    remove.dataset.removeCompleted = 'true';
                    title.append(heading, remove);
                    row.append(title);
                } else row.append(heading);
                row.append(node('small', stepFinishLabel(step)));
                for (const option of checkboxOptionsFor(step.task, step.finish)) {
                    if (step.options?.[option.id] === true) row.append(node('small', option.label));
                }
                for (const option of playerOptionsFor(step.task)) {
                    if (step.options?.[option.id]) row.append(node('small', `${option.label} · ${step.options[option.id]}`));
                }
                if (step.options?.miningSite) row.append(node('small', `Mining site · ${step.options.miningSite}`));
                const ammo = ammoOptionFor(step.task);
                if (ammo && isRangedStep(step)) {
                    const blocked = ammo.choices.filter(choice => blockedAmmoFor(step, ammo).includes(choice.value)).map(choice => choice.label);
                    if (blocked.length) row.append(node('small', `${ammo.label} · ${blocked.join(', ')}`));
                }
            }
            if (editing !== 'new' && !draftRoutine) {
                row.dataset.stepState = state;
                const currentLabel = editing ? 'After save' : planState?.status === 'complete' ? 'Ended here' :
                    planState?.status === 'running' ? 'Current' : 'Next';
                const marker = node('small', { done: 'Done', current: currentLabel, queued: 'Queued' }[state], 'plan-kind plan-step-state');
                marker.dataset.stepState = state;
                row.prepend(marker);
            }
            const progress = state === 'current' && !editing && sharkBankProgress(step);
            if (progress) row.append(node('small', progress, 'plan-step-summary'));
            const pending = state !== 'done' && pendingRequirements(step);
            if (pending?.length) row.append(node('small', `Before starting · ${pending.join(' · ')}`, 'plan-step-summary'));
            return row;
        }));
        if (editing && activityChoice) {
            const row = planSteps.querySelector(`[data-index="${activityChoice.index}"]`);
            const choice = renderActivityChoice();
            if (activityChoice.replacing && row) row.append(choice);
            else {
                const placeholder = node('li', '', 'plan-step');
                placeholder.id = 'plan-pending-step';
                placeholder.append(node('strong', 'Choose an activity'), choice);
                planSteps.insertBefore(placeholder, row);
            }
        }
        placePlanDetails();
        renderPlanActions();
        focusPlanStep(focusIndex, focusKey);
        if (!editing && planState) {
            const work = planState.work;
            const timer = work && [work.finish, ...work.finish.anyOf ?? []].find(rule => rule.type === 'minutes');
            const progress = timer ? ` · ${Math.floor(planState.elapsedMs / 60000)} of ${timer.minutes} min` : '';
            planError.textContent = planState.message || planState.evidenceWait ||
                (work && planState.status === 'running'
                    ? `${work.inserted ? 'Prerequisite · ' : ''}${labelFor(work.task)}${progress}${work.reason ? ' · ' + work.reason : ''}`
                    : planState.status === 'running' ? 'Waiting for live game state…'
                        : planState.status === 'complete' ? 'Plan complete.' : 'Plan paused.');
        }
        const last = !editing && planState?.lastFinished;
        const observation = last && typeof last.observed === 'object'
            ? Object.entries(last.observed).map(([skill, value]) => `${skill} ${value}`).join(' · ') : last?.observed;
        planEvidence.hidden = !last;
        if (last) setText(planEvidence, [labelFor(last.task) + ' finished', conditionLabel(last.finish, bankItem(metaFor(last.task))),
            observation !== undefined && `Verified ${observation}`, last.source, last.at && labelTime(last.at)].filter(Boolean).join(' · '));
    }

    async function refreshPlan(version, initialLoad = false, focusStep, cached) {
        if (document.hidden && !initialLoad) {
            if (version === planVersion && planDialog.open) planWatch = setTimeout(() => void refreshPlan(version), 3000);
            return;
        }
        try {
            const bot = planBot;
            let data = cached;
            if (!data && bot && !planReloading && !planReview) {
                await planReadings.refresh(bot);
                data = planReadings.get(bot)?.data;
            }
            if (!data) data = await request(planUrl());
            if (version !== planVersion || !planDialog.open) return;
            planCatalog = data.catalog;
            planSkills = data.skills;
            sharedFinish = data.finishContract;
            planState = data.plan;
            routines = data.routines;
            routineLinks = data.routineLinks === true;
            planSharkBank = data.sharkBank;
            planObserved = data.observed;
            planCanRemoveCompleted = data.canRemoveCompleted === true;
            planCanClear = data.canClearPlan === true;
            planControlMode = data.controlMode === 'agent' ? 'Agent control' : data.manualControl ? 'Manual control' : '';
            planCanRegisterExisting = data.canRegisterExisting === true;
            if (!planBot) setNewBotGroups(data.runtimeGroups);
            planCanFinishOnEssenceExhausted = data.canFinishOnEssenceExhausted;
            if (editing && !initialLoad && !planReloading) {
                if (draftRoutine) {
                    if (routines?.find(routine => routine.name === draftRoutine.name)?.revision !== draftRoutine.revision) planConflict = true;
                } else if (editing === 'update' && planState?.revision !== planEditBase.revision) planConflict = true;
                renderPlanActions();
                if (planState?.status === 'running') planWatch = setTimeout(() => void refreshPlan(version), 3000);
                return;
            }
            let reviewChanged = false;
            if (initialLoad || !planState && !editing) {
                editing = planState ? null : 'new';
                draft = [];
                draftRepeat = null;
                draftRoutine = null;
                planError.textContent = planBot && !planState ? 'No saved plan.' : '';
                if (initialLoad && focusStep?.newPlan && planState?.status === 'complete') {
                    beginPlanEdit(true);
                    return;
                }
                // A queue click can race a plan update. Only expand the exact step we displayed.
                if (initialLoad && focusStep && planState && !planControlMode &&
                    planState.revision === focusStep.revision && focusStep.index >= planState.index &&
                    planState.steps[focusStep.index]?.task === focusStep.task && !planState.routine) {
                    compactPlan(!!focusStep.finishOnly && metaFor(focusStep.task)?.usage === 'repeatable');
                    beginPlanEdit(false, focusStep.index);
                    if (finishOnly) planForm.querySelector('.plan-layout:not([hidden]) .finish-editor :is(input, select)')?.focus();
                    if (focusStep.append && !planAdd.disabled) planAdd.click();
                    return;
                }
                if (planReview) {
                    if (planState?.revision === planReview.planRevision && planReview.index >= planState.index &&
                        planState.steps[planReview.index]) {
                        beginPlanEdit();
                        return;
                    }
                    planReview = undefined;
                    reviewChanged = true;
                }
            }
            renderPlan();
            if (reviewChanged) planError.textContent = 'This plan changed. Open Activity updates to review the latest settings.';
            if (!editing && planState?.status === 'running') planWatch = setTimeout(() => void refreshPlan(version), 3000);
        } catch (error) {
            if (version === planVersion) {
                planError.textContent = error.message;
                if (initialLoad && !planBot && error.status === 401) {
                    setSignedIn(false);
                    planDialog.close();
                    openSignIn(document.querySelector('#new-bot'));
                }
            }
        }
    }

    function openPlan(bot, review, focusStep) {
        compactPlan(false);
        clearTimeout(refresh);
        planBot = bot;
        planReview = review;
        planReviewBaseline = undefined;
        planState = null;
        planCanRemoveCompleted = false;
        planCanClear = false;
        planControlMode = '';
        planCanRegisterExisting = undefined;
        planCanFinishOnEssenceExhausted = undefined;
        sharedFinish = undefined;
        routines = planSharkBank = planObserved = undefined;
        routineLinks = false;
        draftRoutine = null;
        draft = [];
        activityChoice = null;
        draftRepeat = null;
        editing = planEditBase = null;
        removedCompletedIndexes = [];
        planChanged = planConflict = planSubmitting = planReloading = planSaved = false;
        planName.value = '';
        setNewBotGroups(undefined, true);
        planTitle.textContent = planBot ? `Activity plan · ${planBot}` : 'New bot';
        planError.textContent = 'Loading activities…';
        renderPlan();
        planDialog.showModal();
        const version = ++planVersion;
        const cached = !review && bot && planReadings.get(bot)?.data;
        if (cached) {
            // The shared reading is only a preview. Edits still carry the
            // saved revision and the immediate revalidation detects conflicts.
            void refreshPlan(version, true, focusStep, cached).then(() => {
                if (!planDialog.open || planBot !== bot) return;
                clearTimeout(planWatch);
                void refreshPlan(planVersion);
            });
        } else void refreshPlan(version, true, focusStep);
    }

    function beginPlanEdit(replacing = false, focusIndex) {
        if (!planState || planSubmitting) return;
        clearTimeout(planWatch);
        planVersion++;
        editing = replacing ? 'new' : 'update';
        activityChoice = null;
        planEditBase = replacing ? null : planState;
        draftRoutine = !replacing && !planReview && routineLinks && routines?.find(routine => routine.name === planState.routine?.name) || null;
        draft = replacing ? [] : structuredClone((draftRoutine ?? planState).steps);
        if (focusIndex !== undefined) expandedPlanStep = draft[focusIndex];
        draftRepeat = replacing ? null : structuredClone((draftRoutine ?? planState).repeat ?? null);
        removedCompletedIndexes = [];
        if (planReview) {
            const step = draft[planReview.index];
            if (step.options) {
                const supported = new Set((metaFor(step.task)?.options ?? []).map(option => option.id));
                const remaining = Object.entries(step.options).filter(([id]) => supported.has(id));
                step.options = remaining.length ? Object.fromEntries(remaining) : undefined;
            }
            planReviewBaseline = JSON.stringify(step);
        }
        planConflict = planSaved = false;
        planError.textContent = '';
        renderPlan();
        const expanded = planForm.querySelector('.plan-layout:not([hidden])');
        (expanded?.querySelector('[data-focus-key="family"]') ?? expanded?.querySelector('select') ?? planAdd).focus();
        if (planState.status === 'running') {
            const version = planVersion;
            planWatch = setTimeout(() => void refreshPlan(version), 3000);
        }
    }

    onButtonClick('#new-bot, [data-plan-bot]', async button => {
        await sessionReady;
        if (!signedIn) { openSignIn(button); return; }
        if (button.closest('.split .bot')) return inspectView('plan');
        openPlan(button.dataset.planBot || null);
    });

    onButtonClick('[data-open-game]', async button => {
        if (!signedIn) { openSignIn(button); return; }
        const endpoint = '/bots/activity?view=browser&bot=' + encodeURIComponent(button.dataset.openGame);
        const returning = button.dataset.return === 'true';
        const popup = returning ? null : window.open('about:blank', '_blank', 'popup,width=830,height=705');
        button.disabled = true;
        try {
            if (returning) await request(endpoint, { action: 'return' });
            else {
                if (!popup) throw new Error('Allow Fleet Desk to open a game window.');
                popup.opener = null;
                const ticket = await request(endpoint, { action: 'ticket' });
                popup.location.replace(endpoint + '#' + ticket.key);
            }
            await refreshFleet(true);
        } catch (error) {
            if (popup?.location.href === 'about:blank') popup.close();
            setText(refreshStatus, error.message);
            refreshStatus.hidden = false;
        } finally { button.disabled = false; }
    });

    onButtonClick('[data-manual-bot],[data-agent-bot]', async button => {
        await sessionReady;
        if (!signedIn) { openSignIn(button); return; }
        if (button.disabled) return;
        const card = button.closest('[data-bot-row]');
        const bot = card.dataset.name;
        const selectedMode = button.hasAttribute('data-agent-bot') ? 'agent' : 'manual';
        const enabled = button.getAttribute('aria-pressed') !== 'true';
        const buttons = [...card.querySelectorAll('[data-manual-bot],[data-agent-bot]')];
        buttons.forEach(control => { control.disabled = true; });
        try {
            const supportsAgent = card.querySelector('[data-agent-bot]');
            const view = supportsAgent ? 'control-mode' : 'manual-control';
            await request('/bots/activity?view=' + view + '&bot=' + encodeURIComponent(bot), supportsAgent
                ? { mode: enabled ? selectedMode : 'managed', expectedMode: card.dataset.controlMode }
                : { enabled });
            await refreshFleet(true);
        } catch (error) {
            if (error.status === 401) {
                setSignedIn(false);
                openSignIn(button);
            } else {
                setText(refreshStatus, error.message);
                refreshStatus.hidden = false;
            }
        } finally {
            buttons.forEach(control => { control.disabled = false; });
        }
    });

    const commandForm = commandDialog.querySelector('#command-form');
    const commandAction = commandDialog.querySelector('#command-action');
    const commandTravelOption = commandDialog.querySelector('#command-travel-option');
    const commandTravelFields = commandDialog.querySelector('#command-travel-fields');
    const commandPlace = commandDialog.querySelector('#command-place');
    const commandTravelBank = commandDialog.querySelector('#command-travel-bank');
    const commandTravelX = commandDialog.querySelector('#command-travel-x');
    const commandTravelY = commandDialog.querySelector('#command-travel-y');
    const commandTravelFloor = commandDialog.querySelector('#command-travel-floor');
    const commandTravelFloorField = commandDialog.querySelector('#command-travel-floor-field');
    const commandPartner = commandDialog.querySelector('#command-partner');
    let canUseDailyCommands = false;
    const bankTransfer = commandDialog.querySelector('#bank-transfer');
    const commandBankRecipient = commandDialog.querySelector('#command-bank-recipient');
    const commandManualRecipient = commandDialog.querySelector('#command-manual-recipient');
    const commandStatus = commandDialog.querySelector('#command-status');
    const commandSubmit = commandDialog.querySelector('#command-submit');
    const commandItems = commandDialog.querySelector('#command-items');
    const commandAdd = commandDialog.querySelector('#command-add-item');
    const commandTemplate = commandDialog.querySelector('#command-item-template');
    const commandRunNow = commandDialog.querySelector('#command-run-now');
    const commandStop = commandDialog.querySelector('#command-stop');
    const commandEditBack = commandDialog.querySelector('#command-edit-back');
    const commandEditTitle = commandDialog.querySelector('#command-edit-title');
    const commandComposer = commandDialog.querySelector('#command-composer');
    const commandIssued = commandDialog.querySelector('#command-issued');
    const commandIssuedActions = commandDialog.querySelector('#command-issued-actions');
    const commandHistoryOpen = commandDialog.querySelector('#command-history-open');
    const commandHistory = document.querySelector('#command-history');
    const commandHistoryIssued = commandHistory.querySelector('#command-history-issued');
    const commandHistorySteps = commandHistory.querySelector('#command-history-steps');
    const commandHistoryResult = commandHistory.querySelector('#command-history-result');
    const commandHistoryStatus = commandHistory.querySelector('#command-history-status');
    const commandHistoryLogs = commandHistory.querySelector('#command-history-logs');
    const commandWaitBank = commandDialog.querySelector('#command-wait-bank');
    const commandWaitField = commandDialog.querySelector('#command-wait-field');
    const commandReview = document.querySelector('#command-review');
    const commandReviewList = commandReview.querySelector('#command-review-actions');
    const commandReviewSend = commandReview.querySelector('#command-review-send');
    let reviewedCommand, commandHistoryRequest;
    const commandCancelQueued = commandDialog.querySelector('#command-cancel-queued');
    const commandStatuses = { waiting: 'Waiting', running: 'Running', succeeded: 'Completed', failed: 'Failed', uncertain: 'Unconfirmed', stopped: 'Stopped' };
    const latestCommands = new Map();
    const travelStops = new Map();
    let commandView, commandPoll, commandRead, refreshActivity;
    let commandVersion = 0;
    let canRunCommandNow = false;
    let canEditCommand = false;
    let canStopCommand = false;
    let canQueueAtBank = false;
    const commandIsActive = command => command?.status === 'waiting' || command?.status === 'running' || !!command?.resuming;
    const commandMessage = command => command ?
        (command.sequence ? 'Action ' + command.sequence.position + ' of ' + command.sequence.total + ' · ' : '') +
        command.message + (command.resuming ? ' Resuming the prior activity…' : '') : '';

    const itemDesk = createItemDesk({
        host: document.querySelector('#item-desk'), request, readings:planReadings, submit: submitTemporaryCommand, accept: acceptCommand,
        readingsChanged: scheduleRoster,
        countChanged: n => {
            modern?.setTrayCount(n);
            const tray = document.querySelector('#commands-open');
            setText(tray, n ? 'Command tray (' + n + ')' : 'Command tray');
            if (n) document.querySelector('#updates-open').before(tray);
            else document.querySelector('#desk-tools>div').prepend(tray);
        },
        compose: (bot, draft, save) => openActionEditor(bot, { draft, save }),
        inspect: bot => openActionEditor(bot),
        label: (bot, command) => commandLabel(bot, { bot, command }, true),
        selection: () => [...selectedPlans],
        navigate: (name, tab, query) => modern?.inspect(name,tab,query),
        draftCount: count => {
            const badge = document.querySelector('#draft-count');
            badge.hidden = !count;
            badge.dataset.count = count;
            setText(badge, count ? count + ' draft' + (count === 1 ? '' : 's') : '');
        },
        activity: bot => openHistory(bot ?? deskSelected ?? cards[0]?.dataset.name),
        busy: name => commandIsActive(latestCommands.get(name)),
        roster: () => cards.map(card => ({
            name: card.dataset.name, status: card.querySelector('.bot-status').textContent,
            job: card.querySelector('[data-activity]')?.textContent ?? '',
            manual: card.dataset.controlMode === 'manual',
            location: card.querySelector('.location-line strong').textContent,
            managed: !!card.querySelector('[data-command-bot]') && card.dataset.controlMode === 'managed',
        })),
    });
    let activityNames = {};
    const itemVerbs = { equip: 'Equip', unequip: 'Unequip', eat: 'Eat', drop: 'Drop', 'visit-bank': 'Visit bank' };

    function commandLabel(bot, record, allItems = false) {
        if (record.command.action === 'travel') {
            const { x, y, bank, level } = record.command;
            if (record.command.coalPlanRevision) return 'Travel to ' + describe({ x, z: y, level }) + ' → Mine and bank coal';
            if (bank || level != null) return 'Travel to ' + describe({ x, z: y, level: bank ? 0 : level });
            return 'Travel to (' + x + ', ' + y + ')';
        }
        const { action, items, partner } = record.command;
        if (action === 'visit-bank') return 'Visit bank and refresh';
        const visibleItems = allItems ? items : items.slice(0, 1);
        const contents = visibleItems.map(({ quantity, noted, item, label }) =>
            quantity.toLocaleString() + ' × ' + (noted ? 'noted ' : '') + (label || activityNames[item] || item)).join(', ') +
            (visibleItems.length < items.length ? ' + ' + (items.length - visibleItems.length) + ' more' : '');
        if (action === 'trade' && record.command.transfer) {
            const {source, destination, reserve, target} = record.command.transfer;
            const [from, to] = reserve != null ? [partner, record.bot] : [record.bot, partner];
            if (destination === 'here') return 'Deliver to ' + to + ' · ' + from + ' (' + source + ') → current location · ' + contents +
                (reserve != null ? ' · Keep ' + reserve + ' in bank' : target != null ? ' · Backpack target ' + target : '');
            const rule = reserve != null ? 'Collect · keep ' + reserve : target != null ? 'Restock to ' + target : 'Transfer';
            return rule + ' · ' + from + ' (' + source + ') → ' + to + ' (' + destination + ') · ' + contents;
        }
        if (action === 'trade' && record.command.bankTransfer) return 'Bank transfer · ' + record.bot + ' → ' + partner + ' · ' + contents;
        if (action === 'trade') return record.bot === bot
            ? 'Trade ' + contents + ' to ' + partner : 'Receive ' + contents + ' from ' + record.bot;
        if (itemVerbs[action]) return itemVerbs[action] + ' ' + contents;
        return (action === 'deposit' ? 'Deposit ' : 'Withdraw ') + contents;
    }

    // Command IDs change on later steps. Never use a previous attempt's origin
    // (or the bot's moving position) as the starting tile.
    const origins = new Map();
    function recordedOrigin(events) {
        for (const event of events) {
            const match = /^Game client ready at \((\d+), (\d+)\) on floor ([0-3])\b/.exec(event.message);
            if (match) return { x: +match[1], z: +match[2], level: +match[3] };
        }
    }
    function updateJourney(card) {
        const name = card.dataset.name;
        const line = card.querySelector('.desk-journey');
        const record = latestCommands.get(name);
        const active = commandIsActive(record) && !record.resuming && record.command.action === 'travel';
        const step = record?.sequence?.position ?? 1;
        const key = active && JSON.stringify([record.id, step]);
        let origin = origins.get(name);
        if (origin && origin.key !== key) {
            origin.request?.abort();
            origins.delete(name);
            origin = undefined;
        }
        let to;
        if (active) {
            const { x, y, level, bank } = record.command;
            if (!origin) {
                origin = { key, attempts: 0 };
                origins.set(name, origin);
            }
            if (record.status === 'running' && !origin.tile && !origin.request && origin.attempts < 4) {
                origin.attempts++;
                const controller = origin.request = new AbortController();
                request('/bots/activity?view=diagnostics&bot=' + encodeURIComponent(name), undefined, controller.signal)
                    .then(({ commandEvents = [] }) => {
                        if (controller.signal.aborted || origins.get(name) !== origin) return;
                        const id = step === 1 ? record.id : commandEvents[0]?.commandId;
                        const events = commandEvents.filter(e => e.commandId === id && e.action === 'travel' &&
                            (step === 1 || Date.parse(e.at) >= record.issuedAt));
                        if (events.some(e => ['failed', 'stopped', 'uncertain', 'succeeded'].includes(e.kind))) return;
                        origin.tile = recordedOrigin(events);
                        if (origin.tile) renderCommandCards();
                    }).catch(() => {}).finally(() => { origin.request = undefined; });
            }
            const floor = bank ? 0 : level ?? origin.tile?.level;
            to = floor == null ? x + ', ' + y + ' · Floor unknown' : { x, z: y, level: floor };
        } else if (!commandIsActive(record)) {
            to = roster.find(row => row.name === name)?.walkingTo;
        }
        const { route, location } = locations.status(deskPosition(card), origin?.tile, to);
        if (location) descriptions.set(name, location);
        const useful = /unknown.*unknown|unavailable.*unavailable/i.test(route) ? '' :
            route.replace(/^From Unknown → /, '').replace(/ → To Unknown$/, '');
        setText(line, useful);
        line.hidden = !useful;
    }

    function renderCommandCards(render = true) {
        for (const card of cards) {
            updateJourney(card);
            const monitor = card.querySelector('[data-command-monitor]');
            if (!monitor) continue;
            const bot = card.dataset.name;
            const record = latestCommands.get(bot);
            const visible = commandIsActive(record);
            setHidden(monitor, !visible);
            if (!visible) continue;
            monitor.dataset.status = record.status;
            setText(monitor.querySelector('[data-command-label]'), commandLabel(bot, record));
            setText(monitor.querySelector('[data-command-state]'), record.stopping ? 'Stopping' : record.waitingForBank ? 'Queued'
                : record.status === 'waiting' && record.immediate ? 'Interrupting' : commandStatuses[record.status]);
            setText(monitor.querySelector('[data-command-detail]'), commandMessage(record));
        }
        if (render && view === 'fleet-panel') renderView();
        refreshActivity?.();
    }

    function clearCommandMonitor() {
        itemDesk.clear();
        planReadings.preload([]);
        queueViews.clear();
        detailRead?.abort();
        detailRead = undefined;
        clearTimeout(commandPoll);
        commandVersion++;
        latestCommands.clear();
        canRunCommandNow = false;
        canEditCommand = canStopCommand = false;
        setBankQueueAvailability(false);
        setTravelAvailability(false);
        if (commandHistory.open) commandHistory.close();
        if (commandReview.open) commandReview.close();
        if (commandDialog.open) commandDialog.close();
        renderCommandCards();
    }

    function refreshCommands() {
        clearTimeout(commandPoll);
        if (commandRead || !signedIn || document.hidden || !document.querySelector('[data-command-monitor]')) return;
        const version = commandVersion;
        commandRead = request('/bots/activity?view=command').then(data => {
            if (!signedIn || version !== commandVersion || !Array.isArray(data.commands)) return;
            canUseDailyCommands = data.canUseDailyCommands === true;
            canRunCommandNow = data.canRunNow === true;
            canEditCommand = data.canEditCommand === true;
            canStopCommand = data.canStopCommand === true;
            setBankQueueAvailability(data.canQueueAtBank === true);
            setTravelAvailability(data.canTravel === true);
            for (const { bot, command } of data.commands) {
                const previous = latestCommands.get(bot);
                if (command?.bot !== bot || !commandIsActive(previous) || commandIsActive(command) || previous.id !== command.id) continue;
                sessionEvents.unshift({ names: [bot, command.command.partner].filter(Boolean), at: Date.now(), kind:command.command.action, status:command.status, id:command.id,
                    label: commandLabel(bot, command) + ' · ' + command.status });
                sessionEvents.length = Math.min(100, sessionEvents.length);
            }
            latestCommands.clear();
            for (const { bot, command } of data.commands) latestCommands.set(bot, command);
            itemDesk.sync(latestCommands);
            renderCommandCards();
            if (commandView && !commandView.loading && !commandView.writing) showCommand(commandView, latestCommands.get(commandView.bot));
        }).catch(error => {
            if (signedIn && version === commandVersion && error.status === 401) setSignedIn(false);
        }).finally(() => {
            commandRead = undefined;
            if (signedIn) {
                const delay = version !== commandVersion ? 0 : [...latestCommands.values()].some(commandIsActive) ? 2500 : refreshMs;
                commandPoll = setTimeout(refreshCommands, delay);
            }
        });
    }

    function acceptCommand(record) {
        if (!signedIn) return;
        commandVersion++;
        latestCommands.set(record.bot, record);
        if (record.command.action === 'trade' && !record.command.manualRecipient) latestCommands.set(record.command.partner, record);
        renderCommandCards();
        refreshCommands();
    }

    function commandRowsChanged() {
        commandAdd.disabled = commandItems.children.length >= 28;
        for (const button of commandItems.querySelectorAll('[data-remove-command-item]')) {
            button.hidden = commandItems.children.length < 2;
        }
    }

    function addCommandRow() {
        commandItems.append(commandTemplate.content.cloneNode(true));
        commandRowsChanged();
    }

    function commandCanWaitForBank(action) {
        return canQueueAtBank && (action === 'deposit' || action === 'withdraw');
    }

    function commandActionChanged() {
        const trade = commandAction.value === 'trade';
        const travel = commandAction.value === 'travel';
        const transfer = commandView?.editing?.transfer ?? commandView?.draft?.transfer;
        commandDialog.querySelector('#command-title').textContent = commandView?.editing ? 'Edit issued action'
            : !commandView?.draft || commandComposer.hidden ? 'Commands' : travel ? 'Travel' : trade ? 'Trade' : 'Bank action';
        commandDialog.querySelector('#command-partner-field').hidden = !trade;
        commandPartner.disabled = !trade;
        commandPartner.readOnly = !!commandView?.editing || !!transfer;
        commandDialog.querySelector('#command-partner-field').firstChild.textContent =
            transfer?.reserve != null ? 'Worker sending goods ' : 'Recipient ';
        commandAction.disabled = !!commandView?.editing || !!transfer;
        commandPartner.required = trade;
        commandDialog.querySelector('#command-manual-recipient-field').hidden = !trade;
        commandManualRecipient.disabled = !trade || !!commandView?.editing || !!transfer;
        commandDialog.querySelector('#command-bank-recipient-field').hidden = !trade || commandManualRecipient.checked;
        bankTransfer.parentElement.hidden = bankTransfer.disabled = !trade || !!transfer || commandManualRecipient.checked || !canUseDailyCommands;
        if (bankTransfer.disabled) bankTransfer.checked = false;
        commandBankRecipient.disabled = !trade || !!transfer || commandManualRecipient.checked;
        if (commandManualRecipient.checked) commandBankRecipient.checked = false;
        commandTravelFields.hidden = !travel;
        for (const control of [commandTravelBank, commandTravelX, commandTravelY]) control.disabled = !travel;
        commandTravelFloorField.hidden = Boolean(commandTravelBank.value);
        commandTravelFloor.disabled = !travel || commandTravelFloorField.hidden;
        commandItems.hidden = travel;
        commandAdd.hidden = travel;
        for (const input of commandItems.querySelectorAll('input')) input.disabled = travel;
        commandWaitField.hidden = !!commandView?.editing || !commandCanWaitForBank(commandAction.value);
        commandWaitBank.disabled = commandWaitField.hidden || commandSubmit.disabled;
    }


    function resetCommandDraft() {
        commandForm.reset();
        commandPlace.textContent = 'Search destinations…';
        commandItems.replaceChildren();
        addCommandRow();
        commandActionChanged();
    }

    commandManualRecipient.addEventListener('change', commandActionChanged);

    function readCommandDraft() {
        const action = commandAction.value;
        if (action === 'travel') return { action, x: commandTravelX.valueAsNumber, y: commandTravelY.valueAsNumber,
            ...(commandView?.editing?.coalPlanRevision && { coalPlanRevision: commandView.editing.coalPlanRevision }),
            ...(commandTravelBank.value ? { bank: true } :
                commandTravelFloor.value !== '' ? { level: Number(commandTravelFloor.value) } : {}) };
        const items = Array.from(commandItems.children, row => {
            const item = row.querySelector('[data-command-item]');
            const label = item.value.trim();
            const selected = item.dataset.selectedName === label ? item.dataset.selectedId : undefined;
            return { item: selected ?? label, ...(selected && { label }),
                quantity: row.querySelector('[data-command-quantity]').valueAsNumber,
                noted: row.querySelector('[data-command-noted]').checked };
        });
        const transfer = commandView?.editing?.transfer ?? commandView?.draft?.transfer;
        return { action: transfer && commandView?.editing ? 'transfer' : action, items, ...(action === 'trade' && { partner: commandPartner.value.trim(),
            ...(transfer && { transfer }),
            ...(bankTransfer.checked && { bankTransfer: true }),
            ...(commandManualRecipient.checked ? { manualRecipient: true } : commandBankRecipient.checked ? { bankRecipientItems: true } : {}) }),
            ...(commandCanWaitForBank(action) && !commandWaitBank.disabled && commandWaitBank.checked && { queueAtBank: true }) };
    }

    function setBankQueueAvailability(supported) {
        canQueueAtBank = supported;
        commandActionChanged();
    }

    function setTravelAvailability(supported) {
        commandTravelOption.hidden = !supported;
        commandTravelOption.disabled = !supported;
        if (!supported && commandAction.value === 'travel') {
            commandAction.value = 'deposit';
            commandActionChanged();
        }
    }

    function canEditIssuedStep(view, record, position) {
        const current = record?.sequence?.position ?? 1;
        const submitting = record?.sequence?.id === record?.id && record?.bankQueueLocked;
        return canEditCommand && record?.bot === view.bot && !record.stopping && !record.resuming && !submitting &&
            (record.status === 'waiting' && position >= current || record.status === 'running' && position > current);
    }

    function commandStepEntries(record) {
        if (!record) return [];
        const steps = record.steps ?? [{ command: record.command, waitForBank: record.waitingForBank }];
        const first = record.steps ? (record.sequence?.total ?? 1) - steps.length + 1 : record.sequence?.position ?? 1;
        return steps.map((step, index) => ({ ...step, position: first + index }));
    }

    function commandStepStatus(record, position) {
        const current = record.sequence?.position ?? 1;
        if (position < current) return 'Completed';
        if (position > current) return commandIsActive(record) && !record.resuming && !record.stopping ? 'Upcoming' : 'Skipped';
        return record.stopping ? 'Stopping' : commandStatuses[record.status];
    }

    function commandStepDescription(view, record, step) {
        return commandLabel(view.bot, { bot: record.bot, command: step.command }, true) +
            (step.waitForBank ? ' · Wait for bank' : '') + (step.command.action === 'trade'
                ? step.command.manualRecipient ? ' · Manual recipient' : ' · Bank recipient items if needed ' + (step.command.bankRecipientItems ? 'on' : 'off') : '');
    }

    function renderIssuedActions(view, record) {
        const key = JSON.stringify([record?.id, record?.steps, record?.command, record?.sequence, record?.status,
            record?.stopping, record?.resuming, record?.immediate, record?.bankQueueLocked, canEditCommand]);
        if (key === view.issuedKey) return;
        const opened = new Set([...commandIssuedActions.querySelectorAll('details[open]')].map(row => row.dataset.position));
        const current = record?.sequence?.position ?? 1;
        const steps = commandStepEntries(record).filter(step => step.position >= current);
        commandIssued.hidden = !steps.length;
        commandIssuedActions.start = steps[0]?.position ?? 1;
        commandIssuedActions.replaceChildren(...steps.map(step => {
            const { position } = step;
            const row = document.createElement('li');
            const details = document.createElement('details');
            details.dataset.position = String(position);
            details.open = view.issuedKey ? opened.has(String(position)) : position === current;
            const summary = document.createElement('summary');
            summary.append(commandLabel(view.bot, { bot: record.bot, command: step.command }));
            const status = document.createElement('span');
            status.className = 'command-action-state';
            status.textContent = commandStepStatus(record, position);
            summary.append(status);
            const info = document.createElement('p');
            info.textContent = commandStepDescription(view, record, step);
            details.append(summary, info);
            if (!itemVerbs[step.command.action] && canEditIssuedStep(view, record, position)) {
                const edit = document.createElement('button');
                edit.type = 'button';
                edit.textContent = 'Edit action ' + position;
                edit.addEventListener('click', () => {
                    if (!view.writing) editIssuedStep(view, step, position);
                });
                details.append(edit);
            }
            row.append(details);
            return row;
        }));
        view.issuedKey = key;
    }

    const historyAccount = document.querySelector('#history-account');
    const historySearch = document.querySelector('#history-search');
    const historyOutcome = document.querySelector('#history-outcome');
    const historyTrips = document.querySelector('#history-trips');
    const historyCommand = document.querySelector('#history-command');
    const historyRaw = document.querySelector('#history-raw');
    let attempts = [], historySelected;

    function commandAttempts(events, latest, marks) {
        // Diagnostics is a bounded, newest-first log. An absent outcome does
        // not prove that the command is still running.
        const groups = new Map();
        for (const event of events) {
            if (!groups.has(event.commandId)) groups.set(event.commandId, []);
            groups.get(event.commandId).push(event);
        }
        const labels = { travel: 'Travel', trade: 'Trade', deposit: 'Deposit', withdraw: 'Withdraw' };
        const trips = [];
        for (const [id, entries] of groups) {
            const last = entries[0], first = entries.at(-1);
            const outcome = entries.find(e => ['failed', 'stopped', 'uncertain', 'succeeded'].includes(e.kind));
            const current = latest?.id === id ? latest : undefined;
            const status = outcome?.kind ?? current?.status ?? 'unknown';
            const result = outcome?.message ?? current?.message ?? last.message;
            const action = first.action;
            const command = current?.command;
            let tile;
            if (action === 'travel') {
                const match = /(?:Arrived at|Could not confirm arrival at) (?:[^()\n]+ )?\((\d+), (\d+)\) on floor ([0-3])\b/i.exec(result);
                if (match) tile = [+match[1], +match[2], +match[3]];
                else if (command?.action === 'travel' && !current.sequence && (Number.isInteger(command.level) || command.bank)) {
                    tile = [command.x, command.y, command.level ?? 0];
                }
            }
            const bookmark = tile && marks.find(m => m.x === tile[0] && m.z === tile[1] && m.level === tile[2]);
            const destination = tile && (tile[0] + ', ' + tile[1] + ' · Floor ' + tile[2]);
            const endpoint = tile && { x: tile[0], z: tile[1], level: tile[2] };
            const departure = recordedOrigin(entries);
            const title = bookmark?.name || (endpoint && locations.resolve(endpoint).label) || labels[action] || action;
            const route = action === 'travel' && (departure || endpoint) ? locations.journey(departure, endpoint) : '';
            const recovered = destination && status === 'failed' && trips.find(t =>
                t.status === 'succeeded' && t.destination === destination && Date.parse(t.first.at) > Date.parse(last.at));
            const duration = auditDuration(Date.parse(last.at) - Date.parse(first.at));
            const events = [...entries].reverse();
            const milestones = events.filter(e => e.kind === 'queued' || e.kind === 'progress' ||
                /^(Game client ready|Verified |Using .*teleport|Opened the bank)|landing differed|replanning\./i.test(e.message));
            const message = result.includes('transports.json') && result.includes('flatMap')
                ? 'Fleet Desk could not read the transport list.' : result;
            const lastPosition = entries.find(e => /^(Game client ready at|Landed at) \(\d+, \d+\) on floor \d/.test(e.message))?.message;
            trips.push({ id, entries, title, status, first, duration, message, milestones, destination, recovered, lastPosition,
                tile: endpoint, route,
                text: [title, destination, action, route, ...events.map(e => e.message)].join(' ').toLowerCase() });
        }
        return trips;
    }

    function renderAttempts() {
        const matches = attempts.filter(trip => (!historyOutcome.value || trip.status === historyOutcome.value) &&
            trip.text.includes(historySearch.value.trim().toLowerCase()));
        historyTrips.replaceChildren();
        if (!matches.length) {
            historyTrips.append(node('p', attempts.length ? 'No matching commands.' : 'No recent command events recorded.', 'empty'));
            return;
        }
        const list = node('div', '', 'trip-list');
        const detail = node('div', '', 'trip-detail');
        historyTrips.append(list, detail);
        for (const trip of matches) {
            const button = node('button');
            button.type = 'button';
            button.append(node('span', commandStatuses[trip.status] ?? 'Outcome unknown', 'trip-state'),
                node('strong', trip.title), node('small', labelTime(trip.first.at)));
            button.dataset.status = trip.status;
            button.onclick = () => selectTrip(trip);
            list.append(button);
        }
        function selectTrip(trip) {
            historySelected = trip.id;
            matches.forEach((item, i) => list.children[i].setAttribute('aria-pressed', String(item === trip)));
            detail.dataset.status = trip.status;
            detail.replaceChildren(node('h3', trip.title), node('small', labelTime(trip.first.at) + ' · ' + trip.duration + ' recorded'),
                node('strong', commandStatuses[trip.status] ?? 'Outcome unknown', 'trip-state'), node('p', trip.message, 'trip-result'));
            if (trip.route) detail.append(node('p', trip.route, 'desk-journey'));
            if (trip.status === 'failed' || trip.status === 'uncertain') {
                const at = trip.milestones.at(-1);
                if (at) detail.append(node('p', 'Last recorded step · ' + at.message));
                if (trip.lastPosition && trip.lastPosition !== at?.message) detail.append(node('p', trip.lastPosition));
                if (trip.status === 'uncertain') detail.append(node('p', 'Check the bot’s current state before repeating this command.'));
            }
            if (trip.recovered) {
                const link = node('button', 'Later trip succeeded · ' + labelTime(trip.recovered.first.at));
                link.type = 'button';
                link.onclick = () => {
                    historyOutcome.value = historySearch.value = '';
                    historySelected = trip.recovered.id;
                    renderAttempts();
                    historyTrips.querySelector('[aria-pressed=true]')?.focus();
                };
                detail.append(link);
            }
            const timeline = node('ol', '', 'trip-timeline');
            for (const e of trip.milestones) {
                const row = node('li');
                row.append(node('time', auditTime(e.at)), node('span', (e.actor ? e.actor + ' · ' : '') + e.message));
                timeline.append(row);
            }
            const log = node('div');
            log.innerHTML = renderCommandEvents(trip.entries);
            const trace = log.querySelector('details');
            trace.open = false;
            trace.querySelector('summary').textContent = 'Technical log · ' + trip.entries.length + ' events';
            const copy = node('button', 'Copy summary');
            copy.type = 'button';
            copy.onclick = async () => {
                const text = [historyAccount.value, trip.title, labelTime(trip.first.at), trip.status, trip.message,
                    ...trip.milestones.map(e => auditTime(e.at) + ' ' + e.message)].join('\n');
                try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
                catch { const value = node('textarea'); value.readOnly = true; value.value = text; copy.replaceWith(value); value.select(); }
            };
            detail.append(timeline, trace, copy);
            if (!commandDialog.open && (trip.tile || historyCommand.hidden === false)) {
                const mapLink = node('button', trip.tile ? 'View on map · ' + trip.destination : 'Plan another trip');
                mapLink.type = 'button';
                mapLink.className = 'trip-map';
                mapLink.onclick = () => openTripOnMap(historyAccount.value, trip.tile);
                detail.append(mapLink);
            }
            detail.scrollTop = 0;
        }
        selectTrip(matches.find(item => item.id === historySelected) ?? matches[0]);
    }

    async function openHistory(bot) {
        const nested = commandDialog.open;
        const view = nested ? commandView : { bot, command: latestCommands.get(bot) };
        if (!view) return;
        historyAccount.replaceChildren(...cards.map(card => new Option(card.dataset.name, card.dataset.name)));
        historyAccount.value = view.bot;
        historyAccount.disabled = nested;
        historyCommand.hidden = nested || !cards.find(card => card.dataset.name === view.bot)?.querySelector('[data-command-bot]');
        historySearch.value = historyOutcome.value = '';
        historyRaw.open = false;
        attempts = [];
        historyTrips.replaceChildren();
        historySelected = undefined;
        const record = view.command;
        const active = commandIsActive(record) && !record.resuming;
        const steps = commandStepEntries(record).filter(step => !active || step.position < (record.sequence?.position ?? 1));
        commandHistory.querySelector('#command-history-bot').textContent = view.bot;
        commandHistoryIssued.hidden = !steps.length;
        commandHistoryIssued.open = false;
        commandHistoryResult.textContent = active ? '' : commandMessage(record);
        commandHistorySteps.start = steps[0]?.position ?? 1;
        commandHistorySteps.replaceChildren(...steps.map(step => {
            const row = document.createElement('li');
            row.textContent = commandStepStatus(record, step.position) + ' · ' + commandStepDescription(view, record, step);
            return row;
        }));
        commandHistoryStatus.textContent = 'Loading command logs…';
        commandHistoryLogs.replaceChildren();
        commandHistoryRequest?.abort();
        const controller = commandHistoryRequest = new AbortController();
        if (!commandHistory.open) commandHistory.showModal();
        try {
            const [{ commandEvents = [] }, marks] = await Promise.all([
                request('/bots/activity?view=diagnostics&bot=' + encodeURIComponent(view.bot), undefined, controller.signal),
                request('/bots/activity?view=map-bookmarks', undefined, controller.signal).catch(() => ({})),
            ]);
            if (controller.signal.aborted) return;
            commandHistoryStatus.textContent = '';
            commandHistoryLogs.innerHTML = renderCommandEvents(commandEvents);
            if (!commandEvents.length && steps.length) commandHistoryIssued.open = true;
            attempts = commandAttempts(commandEvents, record, marks.bookmarks ?? []);
            renderAttempts();
        } catch (error) {
            if (!controller.signal.aborted) commandHistoryStatus.textContent = error.message;
        }
    }
    historyAccount.onchange = () => openHistory(historyAccount.value);
    historySearch.oninput = historyOutcome.onchange = renderAttempts;
    historyCommand.onclick = () => {
        const bot = historyAccount.value;
        commandHistory.close();
        void openActionEditor(bot);
    };
    commandDialog.querySelector('#activity-items').onclick = () => {
        const bot = commandView.bot;
        commandDialog.close();
        if (!document.querySelector('#item-desk').open) void itemDesk.open(bot,'tray');
    };
    commandHistoryOpen.onclick = () => openHistory(commandView.bot);
    onButtonClick('[data-history-bot]', async button => {
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        const bot = button.dataset.historyBot ?? deskSelected ?? cards[0]?.dataset.name;
        if (bot) await openHistory(bot);
    });
    commandHistory.querySelector('#command-history-close').addEventListener('click', () => commandHistory.close());
    commandHistory.addEventListener('close', () => {
        if (!commandHistory.open) { commandHistoryRequest?.abort(); scheduleRefresh(); }
    });

    function editIssuedStep(view, step, position) {
        if (!canEditIssuedStep(view, view.command, position)) return;
        view.editing = { id: view.command.id, position, revision: view.command.editRevision };
        view.editing.transfer = step.command.transfer;
        restoreDraft(view, step.command);
        showCommand(view, view.command);
        commandEditTitle.focus();
    }

    function restoreDraft(view, command) {
        resetCommandDraft();
        commandAction.value = command.action;
        if (command.action === 'travel') {
            if (view.editing && command.coalPlanRevision) view.editing.coalPlanRevision = command.coalPlanRevision;
            commandTravelX.value = command.x ?? '';
            commandTravelY.value = command.y ?? '';
            commandTravelBank.value = command.bank ? command.x + ',' + command.y : '';
            commandTravelFloor.value = command.level ?? '';
            commandPlace.textContent = commandTravelBank.value ? commandTravelBank.selectedOptions[0].textContent : command.x == null ? 'Search destinations…' : 'Custom coordinates';
        } else {
            commandPartner.value = command.partner ?? '';
            commandManualRecipient.checked = command.manualRecipient === true;
            bankTransfer.checked = command.bankTransfer === true;
            commandBankRecipient.checked = command.bankRecipientItems === true;
            commandItems.replaceChildren();
            for (const item of command.items) {
                addCommandRow();
                const row = commandItems.lastElementChild;
                const field = row.querySelector('[data-command-item]');
                field.value = item.label ?? item.item;
                if (item.label) {
                    field.dataset.selectedName = item.label;
                    field.dataset.selectedId = item.item;
                }
                row.querySelector('[data-command-quantity]').value = item.quantity ?? '';
                row.querySelector('[data-command-noted]').checked = item.noted;
            }
        }
        commandWaitBank.checked = !!command.queueAtBank;
        commandActionChanged();
    }

    function showCommand(view, command) {
        if (view !== commandView || view.writing) return;
        view.command = command;
        const active = commandIsActive(command);
        const inProgress = active && !command.resuming;
        const editing = view.editing;
        const editable = editing && command?.id === editing.id && command.editRevision === editing.revision &&
            canEditIssuedStep(view, command, editing.position);
        const composing = !!view.draft;
        commandComposer.hidden = !editing && (!composing || active);
        commandDialog.querySelector('#activity-tools').hidden = !commandComposer.hidden;
        commandDialog.querySelector('#activity-items').hidden = document.querySelector('#item-desk').open;
        commandEditBack.hidden = !editing;
        commandEditTitle.hidden = !editing;
        commandEditTitle.textContent = editing ? 'Edit action ' + editing.position : '';
        commandSubmit.hidden = commandComposer.hidden;
        commandSubmit.textContent = editing ? 'Save action' : view.draft?.reviewOnly ? 'Update review'
            : view.draft?.revising ? 'Update tray' : 'Add to tray';
        commandSubmit.disabled = editing ? !editable : active || !composing;
        commandStop.hidden = !canStopCommand || !active || !!command.resuming;
        commandStop.disabled = !!command?.stopping;
        commandStop.textContent = command?.stopping ? 'Stopping…' : command?.sequence ? 'Stop queue' : 'Stop action';
        const waitingSequence = command?.sequence?.id === command?.id && !!command?.sequence;
        commandCancelQueued.hidden = canStopCommand || !((command?.waitingForBank || waitingSequence) && command.status === 'waiting');
        commandCancelQueued.textContent = waitingSequence ? 'Cancel remaining actions'
            : command?.command.action === 'withdraw' ? 'Cancel queued withdrawal' : 'Cancel queued deposit';
        commandCancelQueued.disabled = !!command?.bankQueueLocked;
        commandRunNow.hidden = !(canRunCommandNow && (command?.status === 'waiting' || command?.status === 'running' && command.parallelDelivery) && !command.immediate &&
            !command.waitingForBank && !waitingSequence && !command.bankQueueLocked && !command.stopping);
        commandRunNow.disabled = false;
        commandRunNow.textContent = command?.parallelDelivery ? 'Run now · all workers' : 'Run now';
        commandStatus.textContent = editing && !editable ? 'This action changed or started. Go back to review its status.'
            : inProgress ? commandMessage(command) : active ? 'Resuming the prior activity…' : composing ? '' : 'No active command.';
        commandActionChanged();
        renderIssuedActions(view, inProgress ? command : null);
    }

    // Activity manages issued work. The tray owns all unsent drafts.
    async function openActionEditor(bot, options = {}) {
        const view = commandView = { loading: true, bot, path: '/bots/activity?view=command&bot=' + encodeURIComponent(bot), ...options };
        resetCommandDraft();
        commandDialog.querySelector('#activity-tools').hidden = true;
        commandPartner.pattern = '[A-Za-z0-9][A-Za-z0-9 ]{0,11}';
        const names = cards.flatMap(card => {
            const name = card.querySelector('[data-command-bot]')?.dataset.commandBot;
            if (!name || name === bot) return [];
            const option = document.createElement('option');
            option.value = name;
            return [option];
        });
        commandDialog.querySelector('#command-bots').replaceChildren(...names);
        // Keep exact-ID selection available while drafting or editing a queued step.
        const stock = commandDialog.querySelector('#command-stock');
        stock.replaceChildren();
        if (view.draft?.action !== 'travel') {
            const read = source => request('/bots/activity?view=' + source + '&bot=' + encodeURIComponent(bot)).catch(() => null);
            void Promise.all([read('inventory'), read('bank')]).then(([pack, saved]) => {
                if (view !== commandView) return;
                const options = new Map();
                for (const item of [...(pack?.items ?? []), ...(saved?.bank?.items ?? [])]) {
                    options.set(item.id, new Option(item.name, String(item.id)));
                }
                stock.replaceChildren(...options.values());
            });
        }
        commandDialog.querySelector('#workspace-account').textContent = bot;
        commandDialog.querySelector('#command-title').textContent = 'Commands';
        commandSubmit.disabled = true;
        commandWaitBank.disabled = true;
        commandCancelQueued.hidden = true;
        commandRunNow.hidden = true;
        commandStop.hidden = true;
        commandEditBack.hidden = true;
        commandEditTitle.hidden = true;
        commandIssued.hidden = true;
        commandComposer.hidden = true;
        commandSubmit.hidden = true;
        commandStatus.textContent = 'Loading command status…';
        clearTimeout(refresh);
        commandDialog.showModal();
        try {
            const version = commandVersion;
            const data = await request(view.path);
            if (view !== commandView) return;
            canUseDailyCommands = data.canUseDailyCommands === true;
            canRunCommandNow = data.canRunNow === true;
            canEditCommand = data.canEditCommand === true;
            canStopCommand = data.canStopCommand === true;
            setBankQueueAvailability(data.canQueueAtBank === true);
            setTravelAvailability(data.canTravel === true);
            if (view.draft) {
                if (view.draft.action === 'travel' && !data.canTravel) throw Error('Travel unavailable.');
                restoreDraft(view, view.draft);
            }
            view.loading = false;
            showCommand(view, version === commandVersion ? data.command : latestCommands.get(bot));
        } catch (error) {
            if (view === commandView) commandStatus.textContent = error.message;
        }
    }

    onButtonClick('[data-deliver], [data-command-bot], [data-command-monitor], #commands-open', async button => {
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        if (button.dataset.commandMonitor) return openActionEditor(button.dataset.commandMonitor);
        if (button.dataset.deliver) return itemDesk.open(button.dataset.deliver, 'deliver');
        await itemDesk.open(button.dataset.commandBot ?? deskSelected, button.id === 'commands-open' ? 'tray' : 'trade',
            button.dataset.commandBot ? {fromCard:true} : {});
    });
    commandDialog.addEventListener('close', () => {
        if (commandDialog.open) return;
        if (commandHistory.open) commandHistory.close();
        if (commandReview.open) commandReview.close();
        commandView = undefined;
    });
    commandReview.querySelector('#command-review-back').addEventListener('click', () => commandReview.close());
    commandReview.addEventListener('close', () => { reviewedCommand = undefined; });
    commandReviewSend.addEventListener('click', async () => {
        const review = reviewedCommand;
        commandReview.close();
        if (review?.onSend) return review.onSend();
    });
    commandCancelQueued.addEventListener('click', async () => {
        const view = commandView;
        if (!view?.command || view.writing || commandCancelQueued.hidden || commandCancelQueued.disabled) return;
        await writeCommand(view, { action: 'cancel-queued', commandId: view.command.id });
    });
    commandStop.addEventListener('click', async () => {
        const view = commandView;
        if (!view?.command || view.writing || commandStop.hidden || commandStop.disabled) return;
        await writeCommand(view, { action: 'stop-command', commandId: view.command.id });
    });
    commandEditBack.addEventListener('click', () => {
        const view = commandView;
        if (!view || view.writing) return;
        const position = view.editing?.position;
        view.editing = undefined;
        resetCommandDraft();
        showCommand(view, view.command);
        commandIssuedActions.querySelector('details[data-position="' + position + '"] summary')?.focus();
    });
    commandRunNow.addEventListener('click', async () => {
        const view = commandView;
        const record = view?.command;
        if (view?.writing || commandRunNow.hidden || commandRunNow.disabled || !record || record.immediate) return;
        if (!window.confirm('Interrupt the participating bots’ current activities and run this command now?')) return;
        await writeCommand(view, { action: 'run-now', commandId: record.id });
    });

    function travelStopState(bot) {
        const record = latestCommands.get(bot);
        if (!canStopCommand || !commandIsActive(record) || record.resuming || record.bot !== bot ||
            record.command.action !== 'travel') return;
        const pending = travelStops.get(bot);
        return { id: record.id, position: record.sequence?.position, total: record.sequence?.total,
            stopping: !!record.stopping || pending === record.id };
    }

    async function stopTravel(bot, travel) {
        const current = travelStopState(bot);
        if (!current || current.stopping || current.id !== travel.id || current.position !== travel.position) return;
        if (current.position < current.total &&
            !window.confirm('Stop travel for ' + bot + ' and skip the remaining actions in this queue?')) return;
        travelStops.set(bot, current.id);
        renderCommandCards();
        try {
            const { command } = await submitTemporaryCommand(bot, { action: 'stop-command', commandId: current.id });
            if (travelStopState(bot)?.id === current.id) acceptCommand(command);
        } finally {
            travelStops.delete(bot);
            renderCommandCards();
            refreshCommands();
        }
    }

    function submitTemporaryCommand(bot, payload) {
        return request('/bots/activity?view=command&bot=' + encodeURIComponent(bot), payload);
    }

    async function writeCommand(view, payload) {
        view.writing = true;
        commandSubmit.disabled = true;
        commandWaitBank.disabled = true;
        commandCancelQueued.disabled = true;
        commandRunNow.disabled = true;
        commandStop.disabled = true;
        try {
            const { command } = await submitTemporaryCommand(view.bot, payload);
            acceptCommand(command);
            view.writing = false;
            if (view === commandView && payload.action === 'edit-command-step') {
                view.editing = undefined;
                resetCommandDraft();
            }
            showCommand(view, command);
        } catch (error) {
            view.writing = false;
            if (view === commandView) {
                showCommand(view, view.command);
                commandStatus.textContent = error.message;
            }
            refreshCommands();
        }
    }
    commandAction.addEventListener('change', commandActionChanged);
    function reviewableRoute(status) {
        return ['ready','requirements','unknown','unrouted'].includes(status);
    }
    function installTravelPicker() {
        const map = document.querySelector('#travel-map');
        const field = id => document.querySelector('#map-' + id);
        const canvas = field('canvas');
        const ctx = canvas.getContext('2d');
        const place = field('place');
        const region = field('region');
        const floor = field('floor');
        const status = field('status');
        const apply = field('apply');
        const origin = field('origin');
        const destination = field('destination');
        const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
        const band = z => z >= 6400 ? 'underground' : z >= 4000 || z < 2688 ? 'other' : 'surface';
        const here = p => p && p.level === Number(floor.value) && band(p.z) === region.value;
        const coords = p => p.x + ', ' + p.z + ' · Floor ' + p.level;
        const bounds = { surface: [2688, 4031], underground: [9088, 10367], other: [4416, 4991] };
        let atlas, view, active, check, from, target, hover, drag;
        let legs = [], scale = 3, cx = 3222, cz = 3218;
        const screenX = x => canvas.clientWidth / 2 + (x - cx) * scale;
        const screenY = z => canvas.clientHeight / 2 + (cz - z) * scale;
        const lookup = (x, y) => ({
            x: Math.round(cx + (x - canvas.clientWidth / 2) / scale),
            z: Math.round(cz - (y - canvas.clientHeight / 2) / scale), level: Number(floor.value),
        });

        const canApply = () => reviewableRoute(status.dataset.status);
        const pins = field('pins');
        const list = field('roster');
        const feed = field('feed');
        const note = field('live-note');
        const openFleet = document.querySelector('#fleet-map-open');
        const mapTitle = document.querySelector('#travel-map-title');
        let fleet;

        const bookmarks = field('bookmarks');
        const save = field('save');
        const library = field('library');
        const places = field('library-list');
        const form = field('bookmark-form');
        const input = field('bookmark-name');
        const submit = field('bookmark-submit');
        const feedback = field('bookmark-error');
        const bookmarkPath = '/bots/activity?view=map-bookmarks';
        const sameTile = (a, b) => a && b && a.x === b.x && a.z === b.z && a.level === b.level;
        const at = tile => saved.find(entry => sameTile(entry, tile));
        const bookmarkTile = () => target || (fleet ? currentBot()?.position : from);
        let saved = [], edit, read, saving = false, tileStatus, tileMessage;

        // One searchable menu for both map navigation and the manual command.
        const picker = document.querySelector('#destination-picker');
        const query = picker.querySelector('#destination-query');
        const groups = picker.querySelector('#destination-groups');
        const results = picker.querySelector('#destination-results');
        const notice = picker.querySelector('#destination-feedback');
        const custom = picker.querySelector('#destination-custom');
        const categories = ['All', 'Bookmarks', 'Cities & towns', 'Banks', 'Guilds', 'Landmarks', 'Regions'];
        const bankEntries = Array.from(commandTravelBank.options).slice(1).map(option => {
            const [x, z] = option.value.split(',').map(Number);
            return { name: option.textContent, x, z, level: 0, group: 'Banks' };
        });
        const normalize = text => text.normalize('NFKD').toLowerCase().replace(/[’'\u0300-\u036f]/g, '')
            .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        let category, source, options, highlighted, pickerLoad, pickerMessage, loadingPlaces;
        const byName = (a, b) => a.name.localeCompare(b.name) || a.x - b.x || a.z - b.z || a.level - b.level;

        function highlight(index) {
            const previous = options[highlighted];
            if (previous) previous.setAttribute('aria-selected', 'false');
            highlighted = index;
            const row = options[index];
            if (!row) return query.removeAttribute('aria-activedescendant');
            row.setAttribute('aria-selected', 'true');
            query.setAttribute('aria-activedescendant', row.id);
            row.scrollIntoView({ block: 'nearest' });
        }

        function chooseDestination(entry) {
            picker.close();
            const { x, z, level } = entry;
            if (source === place) {
                centre(entry, 4);
                // Even an unmapped label must clear an earlier route and disable its Apply button.
                void select({ x, z, level });
                return;
            }
            if (commandAction.value !== 'travel' || commandView?.writing) return;
            commandTravelBank.value = entry.group === 'Banks' ? x + ',' + z : '';
            commandTravelX.value = x;
            commandTravelY.value = z;
            commandTravelFloor.value = level;
            commandPlace.textContent = (entry.group === 'Bookmarks' ? '★ ' : '') + entry.name;
            commandActionChanged();
        }

        function renderDestinations() {
            const words = normalize(query.value).split(' ');
            const entries = loadingPlaces ? [] : [
                ...saved.map(entry => ({ ...entry, group: 'Bookmarks' })),
                ...bankEntries, ...(atlas?.destinations ?? []),
            ].filter(entry => {
                if (entry.mapOnly && source !== place) return false;
                if (category !== 'All' && category !== entry.group) return false;
                const label = entry.group === 'Cities & towns' ? 'city town' : entry.group;
                const text = normalize(entry.name + ' ' + label + ' ' + coords(entry));
                return words.every(word => text.includes(word));
            });
            for (const button of groups.children) button.setAttribute('aria-pressed', String(button.dataset.group === category));
            results.replaceChildren();
            options = [];
            highlighted = -1;
            query.removeAttribute('aria-activedescendant');
            for (const group of categories.slice(1)) {
                const matches = entries.filter(entry => entry.group === group).sort(byName);
                if (!matches.length) continue;
                const section = node('div');
                section.setAttribute('role', 'group');
                section.setAttribute('aria-label', group);
                section.append(node('div', group + ' · ' + matches.length, 'destination-heading'));
                for (const entry of matches) {
                    const row = node('div', '', 'destination-option');
                    row.id = 'destination-' + options.length;
                    row.setAttribute('role', 'option');
                    row.setAttribute('aria-selected', 'false');
                    row.append(node('span', (group === 'Bookmarks' ? '★ ' : '') + entry.name),
                        node('small', entry.mapOnly ? 'Map only' : coords(entry)));
                    row.onmousedown = event => event.preventDefault();
                    row.onclick = () => chooseDestination(entry);
                    options.push(row);
                    section.append(row);
                }
                results.append(section);
            }
            results.scrollTop = 0;
            notice.textContent = pickerMessage || (options.length ? '' : category === 'Bookmarks' && !saved.length
                ? 'No bookmarks yet. Select a tile on the map and choose Bookmark tile.' : 'No matches. Try another name or category.');
            notice.hidden = !notice.textContent;
            if (query.value && options.length) highlight(0);
        }

        for (const name of categories) {
            const button = node('button', name === 'Bookmarks' ? '★ Bookmarks' : name);
            button.type = 'button';
            button.dataset.group = name;
            button.onclick = () => {
                category = name;
                renderDestinations();
                query.focus();
            };
            groups.append(button);
        }
        query.oninput = () => renderDestinations();
        query.onkeydown = event => {
            if (event.isComposing || !options.length) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const next = event.key === 'ArrowDown' ? highlighted + 1 : highlighted <= 0 ? options.length - 1 : highlighted - 1;
                highlight(next % options.length);
            } else if (event.key === 'Enter') {
                event.preventDefault();
                options[highlighted]?.click();
            }
        };
        custom.onclick = () => {
            picker.close();
            commandTravelBank.value = commandTravelX.value = commandTravelY.value = commandTravelFloor.value = '';
            commandPlace.textContent = 'Custom coordinates';
            commandActionChanged();
            commandTravelX.focus();
        };
        picker.querySelector('#destination-close').onclick = () => picker.close();
        picker.onclick = event => {
            const rect = picker.getBoundingClientRect();
            if (event.target === picker && (event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom)) picker.close();
        };
        picker.onclose = () => {
            if (picker.open) return;
            pickerLoad?.abort();
            source.setAttribute('aria-expanded', 'false');
        };

        async function openDestinations(trigger, initialCategory = 'All') {
            const load = pickerLoad = new AbortController();
            source = trigger;
            category = initialCategory;
            query.value = '';
            custom.hidden = source === place;
            source.setAttribute('aria-expanded', 'true');
            loadingPlaces = true;
            pickerMessage = 'Loading destinations…';
            renderDestinations();
            picker.showModal();
            const rect = trigger.getBoundingClientRect();
            picker.style.left = clamp(rect.left, 8, window.innerWidth - picker.offsetWidth - 8) + 'px';
            const space = window.innerHeight - picker.offsetHeight - 8;
            const top = rect.top > picker.offsetHeight + 12 && rect.bottom + 5 > space
                ? rect.top - picker.offsetHeight - 5 : rect.bottom + 5;
            picker.style.top = clamp(top, 8, space) + 'px';

            read?.abort();
            const [world, marks] = await Promise.allSettled([
                atlas ?? request('/bots/activity?view=travel-map', undefined, load.signal),
                request(bookmarkPath, undefined, load.signal),
            ]);
            if (load.signal.aborted || !picker.open || load !== pickerLoad) return;
            if (world.reason?.status === 401 || marks.reason?.status === 401) {
                picker.close();
                return showSignInPage();
            }
            if (!atlas && world.value?.sheets) prepareMap(world.value);
            loadingPlaces = false;
            if (Array.isArray(marks.value?.bookmarks)) {
                saved = marks.value.bookmarks;
                useBookmarks(saved);
                if (map.open) { refreshBookmark(); draw(); }
            }
            pickerMessage = !marks.value ? 'Could not refresh bookmarks. Reopen to retry.' :
                !atlas?.destinations ? 'Named places unavailable. Reopen to retry.' : '';
            renderDestinations();
        }
        commandPlace.onclick = () => openDestinations(commandPlace);
        place.onclick = () => openDestinations(place);

        // Saved locations and common destinations use the same selection and
        // validation path as clicking a tile, including when editing a sequence.
        const quick = field('quick');
        function quickPlaces() {
            quick.hidden = !view || !!target || !atlas || status.dataset.status !== 'idle';
            if (quick.hidden) return;
            const key = JSON.stringify(saved);
            if (quick.dataset.key === key) return;
            quick.dataset.key = key;
            const action = (title, run) => {
                const button = node('button', title);
                button.type = 'button';
                button.onclick = run;
                return button;
            };
            const searchPlaces = action('Search by name or coordinates…', () => openDestinations(place));
            quick.replaceChildren(searchPlaces);
            const sections = [['Bookmarks', saved], ['Cities & towns', (atlas.destinations ?? []).filter(entry =>
                entry.group === 'Cities & towns' && !entry.mapOnly)], ['Banks', bankEntries]];
            for (const [heading, entries] of sections) {
                const title = action(heading + ' · ' + entries.length + '  ›', () => {
                    void openDestinations(place, heading);
                });
                title.className = 'quick-heading';
                quick.append(title);
                if (!entries.length && heading === 'Bookmarks') quick.append(node('small', 'Choose a tile to save a bookmark.'));
                for (const entry of [...entries].sort(byName).slice(0, heading === 'Bookmarks' ? 5 : 3)) {
                    const button = action((heading === 'Bookmarks' ? '★ ' : '') + entry.name, () => {
                        centre(entry, 4);
                        void select({ x: entry.x, z: entry.z, level: entry.level });
                    });
                    button.append(node('small', coords(entry)));
                    quick.append(button);
                }
            }
        }

        function showChecks(data) {
            const panel = field('checks');
            const { checklist, needs = [] } = data;
            const rows = [];
            const bank = needs.some(text => text.startsWith('Bring '));
            if (bank) rows.push(node('p', 'Bank check needed · Stock unverified. The command will check for supplies before departure.', 'bank-note'));
            const add = (label, value) => {
                const line = node('div', label);
                line.append(node('b', value));
                rows.push(line);
            };
            if (checklist) {
                const { baseFare, fare, coins, skills } = checklist;
                if (baseFare) add('Route fares', number(baseFare) + ' gp');
                if (fare > baseFare) add('Extra if admission is due', number(fare - baseFare) + ' gp');
                if (fare) add('Carried', number(coins) + ' gp');
                for (const { name, required, current } of skills) {
                    add(name[0].toUpperCase() + name.slice(1) + ' ' + required,
                        current == null ? 'Unknown' : current >= required ? 'Met · ' + current : 'Current · ' + current);
                }
            }
            if (data.status === 'ready' || data.status === 'requirements') {
                rows.push(node('small', 'Route may change after banking. No teleport jewelry.'));
            }
            panel.replaceChildren(...rows);
            panel.hidden = !rows.length;
            return rows.map(row => row.lastElementChild ? row.firstChild.textContent + ' ' + row.lastElementChild.textContent : row.textContent);
        }

        function refreshBookmark() {
            quickPlaces();
            const overview = fleet && !view;
            const tile = bookmarkTile();
            const entry = at(tile);
            const canSave = target ? (overview ? tileStatus === 'valid' : canApply()) : !!tile;
            place.disabled = bookmarks.disabled = !atlas || !!view?.writing || (!!view && status.dataset.status === 'opening');
            save.disabled = !atlas || !canSave || !!view?.writing;
            setText(save, entry ? '★ Saved' : !target && tile ? '☆ Save bot location' : '☆ Bookmark tile');
            save.title = entry?.name || (tile ? coords(tile) : 'Choose a tile on the map');
            if (view && target) setText(destination, describe(target));
            const info = field('tile-info');
            info.hidden = field('clear-tile').hidden = !overview || !target;
            if (!info.hidden) {
                info.dataset.status = tileStatus;
                setText(info, describe(target) + ' · ' + tileMessage);
            }
        }

        function libraryMode(title, editing) {
            field('library-title').textContent = title;
            places.hidden = editing;
            form.hidden = !editing;
            feedback.hidden = true;
            if (!library.open) library.showModal();
        }

        function editBookmark(tile, entry, remove = false) {
            const { x, z, level } = tile;
            edit = entry ? { action: remove ? 'remove' : 'rename', id: entry.id, previous: entry.name }
                : { action: 'add', x, z, level };
            libraryMode(remove ? 'Remove bookmark?' : entry ? 'Rename bookmark' : 'Save bookmark', true);
            field('bookmark-tile').textContent = (remove ? entry.name + ' · ' : '') + coords(tile);
            field('bookmark-label').hidden = input.disabled = remove;
            input.value = entry?.name || '';
            submit.textContent = remove ? 'Remove bookmark' : entry ? 'Rename' : 'Save bookmark';
            if (remove) field('bookmark-cancel').focus();
            else { input.focus(); input.select(); }
        }

        function listBookmarks() {
            libraryMode('Bookmarks', false);
            if (!saved.length) {
                places.textContent = 'No bookmarks yet. Select a tile on the map, then choose Bookmark tile.';
                return;
            }
            places.replaceChildren(...saved.map(entry => {
                const row = document.createElement('div');
                const action = (text, click) => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = text;
                    button.onclick = click;
                    row.append(button);
                    return button;
                };
                const choose = action(entry.name, () => {
                    const { x, z, level } = entry;
                    library.close();
                    centre(entry, Math.max(scale, 4));
                    void select({ x, z, level });
                });
                const detail = document.createElement('span');
                detail.textContent = coords(entry);
                choose.append(detail);
                action('Rename', () => editBookmark(entry, entry)).setAttribute('aria-label', 'Rename ' + entry.name);
                action('Remove', () => editBookmark(entry, entry, true)).setAttribute('aria-label', 'Remove ' + entry.name);
                return row;
            }));
        }

        function showBookmarkError(error) {
            if (error.status === 401) return showSignInPage();
            feedback.textContent = error.message;
            feedback.hidden = false;
        }

        async function loadBookmarks(show) {
            read?.abort();
            const current = read = new AbortController();
            if (show) {
                libraryMode('Bookmarks', false);
                places.textContent = 'Loading bookmarks…';
            }
            try {
                const data = await request(bookmarkPath, undefined, current.signal);
                if (current.signal.aborted) return;
                if (!Array.isArray(data.bookmarks)) throw Error('Bookmarks are unavailable. Reopen the map to try again.');
                saved = data.bookmarks;
                useBookmarks(saved);
                refreshBookmark();
                draw();
                if (show && library.open && form.hidden) listBookmarks();
            } catch (error) {
                if (!current.signal.aborted && show && library.open && form.hidden) {
                    places.textContent = '';
                    showBookmarkError(error);
                }
            }
        }

        bookmarks.onclick = () => loadBookmarks(true);
        save.onclick = () => {
            const tile = bookmarkTile();
            if (tile && !save.disabled) editBookmark(tile, at(tile));
        };
        field('library-close').onclick = () => library.close();
        field('bookmark-cancel').onclick = () => edit.action === 'add' ? library.close() : listBookmarks();
        library.oncancel = event => { if (saving) event.preventDefault(); };
        form.onsubmit = async event => {
            event.preventDefault();
            if (saving) return;
            read?.abort();
            feedback.hidden = true;
            const payload = edit.action === 'remove' ? edit : { ...edit, name: input.value.trim() };
            const busy = value => {
                saving = submit.disabled = field('library-close').disabled = field('bookmark-cancel').disabled = value;
                input.readOnly = value;
            };
            busy(true);
            try {
                const data = await request(bookmarkPath, payload);
                saved = data.bookmarks;
                useBookmarks(saved);
                refreshBookmark();
                draw();
                if (payload.action === 'add') library.close();
                else listBookmarks();
            } catch (error) {
                showBookmarkError(error);
            } finally {
                busy(false);
            }
        };


        field('clear-tile').onclick = () => {
            check?.abort();
            target = undefined;
            refreshBookmark();
            draw();
        };

        async function checkOverview(tile, signal) {
            tileStatus = 'loading';
            tileMessage = 'Checking tile…';
            refreshBookmark();
            draw();
            try {
                const data = await request('/bots/activity?view=travel-tile&' + new URLSearchParams(tile), undefined, signal);
                if (signal.aborted) return;
                tileStatus = data.status;
                tileMessage = data.message || 'Valid tile · Choose a bot to preview travel';
            } catch (error) {
                if (signal.aborted) return;
                tileStatus = 'invalid';
                tileMessage = error.message;
            }
            refreshBookmark();
            draw();
        }

        function pointerTile(x, y) {
            let tile = lookup(x, y);
            // At low zoom a star spans several tiles. Prefer the closest star
            // under the pointer and leave precise selection to the tile grid.
            let radius = scale < 10 ? 8 : 0;
            for (const entry of saved) {
                if (!here(entry) || sameTile(entry, target)) continue;
                const distance = Math.hypot(screenX(entry.x) - x, screenY(entry.z) - y);
                if (distance >= radius) continue;
                radius = distance;
                tile = { x: entry.x, z: entry.z, level: entry.level };
            }
            return tile;
        }

        function drawBookmarks(w, h) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 21px system-ui';
            ctx.strokeStyle = '#271c0e';
            ctx.fillStyle = '#ffdb7a';
            ctx.lineWidth = 3;
            ctx.lineJoin = 'round';
            for (const entry of saved) {
                if (!here(entry) || sameTile(entry, target)) continue;
                const x = screenX(entry.x), y = screenY(entry.z);
                if (x < 0 || x >= w || y < 0 || y >= h) continue;
                ctx.strokeText('★', x, y);
                ctx.fillText('★', x, y);
            }
            ctx.restore();
        }


        function mapMode() {
            const overview = !!fleet && !view;
            mapTitle.textContent = overview ? 'Fleet map' : 'Travel · ' + view.bot;
            feed.hidden = pins.hidden = !fleet;
            field('browse').hidden = !fleet;
            field('fit-fleet').hidden = !overview;
            field('all').hidden = !fleet || overview;
            field('party').hidden = !fleet;
            field('jump').hidden = !fleet || overview;
            field('party').textContent = 'Travel party' + (fleet?.party ? ' · ' + fleet.party.length : '');
            field('selection').hidden = field('refresh').hidden = apply.hidden = overview;
            apply.textContent = fleet ? 'Review travel' : 'Use in draft';
            note.hidden = true;
            refreshBookmark();
            map.querySelector('.map-info').scrollTop = 0;
        }

        function fitFleet(initial = false) {
            const located = fleet.rows.filter(row => row.position);
            if (initial) {
                const layers = new Map();
                for (const { position: p } of located) {
                    const key = band(p.z) + p.level;
                    if (!layers.has(key)) layers.set(key, { ...p, count: 0 });
                    layers.get(key).count++;
                }
                const focus = [...layers.values()].sort((a, b) => b.count - a.count || a.level - b.level)[0];
                region.value = focus ? band(focus.z) : 'surface';
                floor.value = focus?.level ?? 0;
            }
            const points = located.map(row => row.position).filter(here);
            if (!points.length) {
                const [low, high] = bounds[region.value];
                centre({ x: 2752, z: (low + high) / 2, level: Number(floor.value) }, Math.max(.25, canvas.clientWidth / 1856));
                return;
            }
            const xs = points.map(p => p.x), zs = points.map(p => p.z);
            const x = Math.min(...xs), z = Math.min(...zs);
            const dx = Math.max(...xs) - x, dz = Math.max(...zs) - z;
            const zoom = Math.min(3, (canvas.clientWidth - 150) / (dx || 1), (canvas.clientHeight - 112) / (dz || 1));
            centre({ x: x + dx / 2, z: z + dz / 2, level: Number(floor.value) }, Math.max(.1, zoom));
        }

        function showRoster() {
            const rows = fleet.rows;
            const group = fleet.group;
            const located = rows.filter(row => row.position).length;
            setText(field('party'), 'Travel party · ' + travelers().length);
            field('party-clear').disabled = !travelers().length || !!view?.writing;
            field('party-all').disabled = !rows.some(row => row.mode === 'managed' && row.position) || !!view?.writing;
            field('show-all').hidden = !group;
            setText(field('count'), group ? 'Choose a bot' : located + ' of ' + rows.length + ' located');
            const visible = group ? rows.filter(row => group.includes(row.name)) : rows;
            // Keep focus and pointer targets stable while coordinates change.
            const key = JSON.stringify(visible.map(row => row.name));
            if (list.dataset.key !== key) {
                list.dataset.key = key;
                list.replaceChildren(...visible.map(({ name }) => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    const title = document.createElement('strong');
                    title.textContent = name;
                    button.append(title, document.createElement('span'));
                    const line = node('div','','party-member');
                    const box = node('input');
                    box.type = 'checkbox';
                    box.setAttribute('aria-label','Include ' + name + ' in travel party');
                    box.onchange = () => {
                        const next = new Set(travelers());
                        if (box.checked) next.add(name);
                        else next.delete(name);
                        changeTravelers([...next]);
                        box.focus({preventScroll:true});
                    };
                    button.onclick = () => {
                        fleet.party = undefined;
                        pickBot(name);
                        showRoster();
                    };
                    line.append(box,button);
                    return line;
                }));
            }
            visible.forEach(({ position, status, mode }, i) => {
                const line = list.children[i];
                const box = line.firstElementChild;
                const button = line.lastElementChild;
                box.checked = travelers().includes(visible[i].name);
                box.disabled = !!view?.writing || (!box.checked && (!position || mode !== 'managed'));
                button.disabled = !position || !!view?.writing;
                button.classList.toggle('on-map', !!here(position));
                const detail = position ? describe(position) : status === 'offline' ? 'Offline' : 'Position unavailable';
                setText(button.lastElementChild, detail + (mode === 'managed' ? '' : ' · ' + mode));
            });
        }

        function choosePins(names) {
            if (names.length === 1) return pickBot(names[0]);
            fleet.group = names;
            showRoster();
            map.querySelector('.map-info').scrollTop = 0;
            list.querySelector('button:enabled')?.focus({ preventScroll: true });
        }

        function drawBots(w, h) {
            const groups = [];
            for (const { name, position } of fleet.rows) {
                if (!here(position)) continue;
                const x = screenX(position.x), y = screenY(position.z);
                if (x < 0 || y < 0 || x >= w || y >= h) continue;
                if (view && view.bot !== name) continue;
                marker(position, '#72daf9');
                if (view) continue;
                const nearby = groups.find(group => Math.abs(group.x - x) < 112 && Math.abs(group.y - y) < 38);
                if (nearby) nearby.names.push(name);
                else groups.push({ x, y, names: [name] });
            }
            const key = JSON.stringify(groups.map(group => group.names));
            if (pins.dataset.key !== key) {
                pins.dataset.key = key;
                pins.replaceChildren(...groups.map(({ names }) => {
                    const pin = document.createElement('button');
                    pin.type = 'button';
                    pin.className = names.length > 1 ? 'grouped' : '';
                    pin.textContent = names.length === 1 ? names[0] : names.length + ' bots';
                    pin.title = names.join(', ');
                    pin.onclick = () => choosePins(names);
                    return pin;
                }));
            }
            groups.forEach(({ x, y }, i) => {
                const pin = pins.children[i];
                pin.style.left = x + 'px';
                pin.style.top = y + 'px';
            });
        }

        function browseFleet() {
            check?.abort();
            target = from = view = hover = fleet.group = fleet.party = undefined;
            legs = [];
            mapMode();
            showRoster();
            fitFleet(true);
        }

        const currentBot = () => fleet?.rows.find(row => row.name === view?.bot);
        function pickBot(name, keepView = false) {
            const bot = fleet.rows.find(row => row.name === name);
            if (!bot?.position) return;
            field('instructions').hidden = true;
            if (fleet.party && !fleet.party.includes(name)) fleet.party = undefined;
            check?.abort();
            const selectedTile = tileStatus !== 'invalid' ? target : undefined;
            view = { bot: name };
            target = undefined;
            from = bot.position;
            legs = [];
            mapMode();
            if (!keepView || from.level !== Number(floor.value)) centre(from, Math.max(3, scale));
            result('idle', 'Select a destination', '');
            if (selectedTile) {
                centre(selectedTile, Math.max(3, scale));
                void select(selectedTile);
            }
            showRoster();
            canvas.focus({ preventScroll: true });
        }

        function syncTravel() {
            refreshBookmark();
            if (!fleet || !view) return;
            const bot = currentBot();
            const live = bot?.position;
            setText(apply, fleet.party ? 'Review travel · ' + fleet.party.length : 'Review travel');
            const problem = view.writing ? 'Sending travel command…'
                : !live ? 'Waiting for a live position.'
                : bot.mode !== 'managed' ? 'Turn off ' + bot.mode + ' control on the bot card to issue travel.'
                : !fleet.canTravel ? 'Travel is unavailable on this runtime.'
                : commandIsActive(latestCommands.get(view.bot)) ? 'This bot already has a temporary command.' : '';
            const moved = target && from && live && coords(from) !== coords(live);
            setText(origin, view.bot + (live ? ' · ' + describe(live) : ' · No live position'));
            origin.disabled = !live;
            field('all').disabled = !!view.writing;
            field('refresh').disabled = !!view.writing || !target || status.dataset.status === 'loading';
            apply.disabled = !!problem || !target || !canApply();
            const message = problem || (moved ? 'The bot moved after this preview. Recheck the route for its latest position.' : '');
            note.hidden = !message || status.dataset.status === 'sent';
            setText(note, message);
        }

        function renderFleet(data) {
            fleet.rows = data.bots;
            fleet.canTravel = data.canTravel;
            if (fleet.focus && !view) {
                const account = fleet.focus;
                fleet.focus = undefined;
                if (data.bots.find(row => row.name === account)?.position) pickBot(account);
                else {
                    const snapshot = roster.find(row => row.name === account)?.position;
                    if (snapshot && !fleet.tile) {
                        centre(snapshot, 4);
                        fleet.fitted = true;
                    }
                    field('instructions').hidden = false;
                    field('instructions').textContent = account + ' has no live position.' +
                        (snapshot && !fleet.tile ? ' Showing the last snapshot · ' + describe(snapshot) : ' Choose a located bot.');
                }
                if (fleet.tile) {
                    centre(fleet.tile, 4);
                    void select(fleet.tile);
                }
            }
            feed.dataset.live = String(!!data.sampledAt);
            setText(feed, data.sampledAt ? (data.source === 'world' ? 'Live' : 'Client positions') + ' · ' +
                new Date(data.sampledAt).toLocaleTimeString() : 'Positions unavailable · Retrying');
            if (view) { syncTravel(); showRoster(); }
            else {
                if (fleet.group && !data.bots.some(row => fleet.group.includes(row.name))) fleet.group = undefined;
                if (!fleet.fitted && !target && data.bots.some(row => row.position)) {
                    fleet.fitted = true;
                    fitFleet(true);
                }
                showRoster();
            }
            draw();
        }

        function startTracking(signal) {
            let timer, stale, reading;
            const unavailable = () => {
                if (!signal.aborted && fleet && active?.signal === signal) renderFleet({ bots: fleet.rows.map(({ name, mode }) => ({ name, mode, status: 'unknown' })) });
            };
            async function tick() {
                if (signal.aborted || document.hidden || reading) return;
                reading = true;
                try {
                    const data = await request('/bots/activity?view=fleet-positions', undefined, signal);
                    if (signal.aborted || active?.signal !== signal || !fleet || !map.open) return;
                    clearTimeout(stale);
                    renderFleet(data);
                    stale = setTimeout(unavailable, 5000);
                } catch (error) {
                    if (signal.aborted) return;
                    if (error.status === 401) return showSignInPage();
                    unavailable();
                } finally {
                    reading = false;
                    if (!signal.aborted && !document.hidden) timer = setTimeout(tick, 1000);
                }
            }
            document.addEventListener('visibilitychange', () => {
                clearTimeout(timer);
                if (!document.hidden) void tick();
            }, { signal });
            signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(stale); }, { once: true });
            void tick();
        }

        field('show-all').onclick = () => { fleet.group = undefined; showRoster(); };
        function travelers() {
            return fleet.party ?? (currentBot()?.mode === 'managed' ? [view.bot] : []);
        }
        function changeTravelers(names) {
            if (!fleet || view?.writing) return;
            if (!names.length) return browseFleet();
            const anchor = fleet.rows.find(row => names.includes(row.name) && row.position && row.mode === 'managed');
            if (!anchor) return browseFleet();
            const keep = names.includes(view?.bot) && currentBot()?.position;
            fleet.party = names.length > 1 ? names : undefined;
            if (!keep) pickBot(anchor.name, true);
            syncTravel();
            showRoster();
            draw();
        }
        function showDestination() {
            const info = map.querySelector('.map-info');
            info.scrollTop += field('selection').getBoundingClientRect().top - info.getBoundingClientRect().top - 12;
        }
        field('jump').onclick = () => {
            showDestination();
            field('selection').querySelector('button:enabled')?.focus({preventScroll:true});
        };
        field('party-all').onclick = () => changeTravelers(fleet.rows.filter(row =>
            row.position && row.mode === 'managed').map(row => row.name));
        field('party-clear').onclick = browseFleet;
        field('all').onclick = browseFleet;
        field('fit-fleet').onclick = () => fitFleet();
        openFleet.onclick = () => openFleetMap();
        onButtonClick('[data-travel-bot], [data-locate], [data-show-position]', button =>
            openFleetMap(button.dataset.travelBot ?? button.dataset.locate ?? button.dataset.showPosition));

        async function openFleetMap(focus, tile, party) {
            const trigger = document.activeElement;
            await sessionReady;
            if (!signedIn) return openSignIn(trigger);
            if (map.open) return;
            if (active) disposeMap();
            const load = active = new AbortController();
            fleet = { rows: [], fitted: false, focus, tile, party:party?.length > 1 ? party : undefined };
            field('instructions').hidden = true;
            field('instructions').textContent = '';
            mapMode();
            list.replaceChildren();
            delete list.dataset.key;
            field('show-all').hidden = true;
            field('count').textContent = 'Locating bots…';
            feed.textContent = 'Connecting…';
            feed.dataset.live = 'false';
            field('fit-fleet').disabled = true;
            map.showModal();
            centre({ x: 2752, z: 3328, level: 0 }, .6);
            try {
                const world = atlas ?? await readMapIndex();
                if (load.signal.aborted) return;
                if (!atlas) prepareMap(world);
                refreshBookmark();
                void loadBookmarks(false);
                field('fit-fleet').disabled = false;
                startTracking(load.signal);
                draw();
            } catch (error) {
                if (load.signal.aborted) return;
                feed.textContent = 'Map unavailable';
                field('count').textContent = error.message;
            }
        };

        async function reviewTravel() {
            syncTravel();
            if (apply.disabled) return;
            if (fleet.party) {
                const party = fleet.party;
                const destination = target;
                map.close();
                return reviewTeam(party, 'travel', destination);
            }
            const selected = view;
            const tile = target;
            const travel = { action: 'travel', x: tile.x, y: tile.z, level: tile.level };
            const mine = mines.find(m => m.name === 'Coal Trucks');
            const nearCoal = mine && tile.level === 0 && Math.max(Math.abs(tile.x - mine.x), Math.abs(tile.z - mine.z)) <= 20;
            const data = await request(planUrl(selected.bot)).catch(() => null);
            if (!fleet || !map.open || view !== selected || tile !== target || selected.writing || commandReview.open) return;
            const plan = data?.plan;
            const current = plan?.steps[plan.index];
            const label = data?.catalog?.find(entry => entry.id === current?.task)?.label ?? current?.task;
            reviewActions(selected, [travel], async () => {
                if (!fleet || !map.open || view !== selected || tile !== target || selected.writing) return;
                syncTravel();
                if (apply.disabled) return;
                selected.writing = true;
                syncTravel();
                try {
                    const { command } = await submitTemporaryCommand(selected.bot, travel);
                    acceptCommand(command);
                    if (view !== selected) return;
                    selected.writing = false;
                    target = undefined;
                    legs = [];
                    result('sent', 'Travel command issued', commandLabel(selected.bot, command));
                } catch (error) {
                    if (view !== selected) return;
                    selected.writing = false;
                    result('error', 'Could not issue travel', error.message);
                    refreshCommands();
                }
            });
            reviewStage.hidden = false;
            reviewStage.onclick = () => {
                if (!fleet || view !== selected || tile !== target || selected.writing) return;
                commandReview.close();
                map.close();
                void itemDesk.addStep(selected.bot, travel);
            };
            const arrival = document.querySelector('#arrival-plan');
            arrival.hidden = false;
            arrival.replaceChildren(node('p', 'After arrival · ' + (plan?.status === 'running' && label ? 'Resume ' + label :
                plan?.status === 'paused' ? 'Keep plan paused' : 'Keep existing plan settings')));
            if (nearCoal && canUseDailyCommands && current && plan.revision && plan.status === 'running' &&
                !plan.repeat && !plan.routine && plan.index === plan.steps.length - 1) {
                const toggle = node('input');
                toggle.type = 'checkbox';
                const choice = node('label', '', 'command-wait');
                choice.append(toggle, 'Replace ' + label + ' with mining and banking coal at Coal Trucks indefinitely');
                toggle.onchange = () => {
                    if (toggle.checked) travel.coalPlanRevision = plan.revision;
                    else delete travel.coalPlanRevision;
                    arrival.firstChild.textContent = 'After arrival · ' + (toggle.checked ? 'Mine and bank coal' : 'Resume ' + label);
                };
                arrival.append(choice);
            }
        }


        const images = new Map();
        const imageState = field('image-state');
        const names = field('names');
        names.onchange = draw;

        async function loadSheet(id, entry) {
            const signal = AbortSignal.any([entry.controller.signal, AbortSignal.timeout(15000)]);
            try {
                const response = await fetch('/bots/activity?view=travel-map&sheet=' + id, { signal });
                if (!response.ok) throw Error('Map image unavailable');
                const image = await createImageBitmap(await response.blob());
                if (images.get(id) !== entry) return image.close();
                entry.image = image;
            } catch {
                if (images.get(id) !== entry) return;
                entry.failed = true;
            }
            draw();
        }

        function releaseSheet(id, entry) {
            images.delete(id);
            entry.controller.abort();
            entry.image?.close();
        }

        imageState.onclick = () => {
            for (const [id, entry] of images) if (entry.failed) releaseSheet(id, entry);
            draw();
        };

        function drawSheets(w, h, dpr) {
            const size = scale <= 1 ? 1024 : 256;
            const [south, north] = bounds[region.value];
            let loading = false, failed = false;
            const visible = new Set();
            const align = v => Math.round(v * dpr) / dpr;
            ctx.imageSmoothingEnabled = scale * dpr < 1024 / size;
            ctx.imageSmoothingQuality = 'high';
            for (const sheet of atlas.sheets) {
                if (sheet.level !== Number(floor.value) || sheet.size !== size) continue;
                if (sheet.z + size <= south || sheet.z > north) continue;
                // A sheet is anchored at the southwest corner. Its top row is north.
                // Round shared edges once in device pixels to avoid seams at fractional zoom.
                const left = align(screenX(sheet.x - .5)), top = align(screenY(sheet.z + size - .5));
                const right = align(screenX(sheet.x + size - .5)), bottom = align(screenY(sheet.z - .5));
                if (left >= w || top >= h || right <= 0 || bottom <= 0) continue;
                const id = sheet.id;
                visible.add(id);
                let entry = images.get(id);
                if (!entry) {
                    entry = { controller: new AbortController() };
                    images.set(id, entry);
                    loadSheet(id, entry);
                }
                if (entry.image) ctx.drawImage(entry.image, left, top, right - left, bottom - top);
                else if (entry.failed) failed = true;
                else loading = true;
            }
            // Retain nearby images across short pans. HTTP caching covers revisits.
            for (const [id, entry] of images) {
                if (!visible.has(id) && (!entry.image || images.size > 12)) releaseSheet(id, entry);
            }
            imageState.hidden = !failed && !loading;
            if (imageState.hidden) return;
            imageState.disabled = !failed;
            const message = failed ? 'Map incomplete · Retry' : 'Loading map…';
            if (imageState.textContent !== message) imageState.textContent = message;
        }

        function marker(p, fill, diamond) {
            if (!here(p)) return;
            ctx.save();
            ctx.translate(screenX(p.x), screenY(p.z));
            ctx.beginPath();
            if (diamond) { ctx.rotate(Math.PI / 4); ctx.rect(-6, -6, 12, 12); }
            else ctx.arc(0, 0, 7, 0, Math.PI * 2);
            ctx.fillStyle = fill;
            ctx.strokeStyle = '#142029';
            ctx.lineWidth = 3;
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        function draw() {
            if (!map.open || !atlas) return;
            const w = canvas.clientWidth, h = canvas.clientHeight;
            const dpr = window.devicePixelRatio || 1;
            if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
            if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, w, h);
            drawSheets(w, h, dpr);
            if (scale >= 10) {
                ctx.beginPath();
                for (let x = screenX(Math.floor(cx) - .5) % scale; x < w; x += scale) {
                    ctx.moveTo(x, 0); ctx.lineTo(x, h);
                }
                for (let y = screenY(Math.floor(cz) + .5) % scale; y < h; y += scale) {
                    ctx.moveTo(0, y); ctx.lineTo(w, y);
                }
                ctx.strokeStyle = '#1118'; ctx.lineWidth = .7; ctx.stroke();
            }
            if (names.checked && floor.value === '0') drawLabels(w, h);
            if (saved.length) drawBookmarks(w, h);
            if (fleet?.party && here(target)) {
                ctx.save();
                ctx.setLineDash([5,6]);
                ctx.strokeStyle = '#efc580';
                ctx.lineWidth = 2;
                for (const row of fleet.rows) {
                    if (!fleet.party.includes(row.name) || !here(row.position) || view?.bot === row.name) continue;
                    ctx.beginPath();
                    ctx.moveTo(screenX(row.position.x), screenY(row.position.z));
                    ctx.lineTo(screenX(target.x), screenY(target.z));
                    ctx.stroke();
                }
                ctx.restore();
            }
            drawRoute();
            if (fleet) drawBots(w, h);
            else marker(from, '#72daf9');
            marker(target, (view ? status.dataset.status : tileStatus) === 'invalid' ? '#ff715c' : '#ffca65', true);
            if (here(hover)) {
                const size = Math.max(4, scale);
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                ctx.strokeRect(screenX(hover.x) - size / 2, screenY(hover.z) - size / 2, size, size);
            }
        }


        function drawLabels(w, h) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            const placed = [];
            for (const label of atlas.labels) {
                if (band(label.z) !== region.value || scale < [2.7, .85, .35][label.size]) continue;
                const x = screenX(label.x), y = screenY(label.z);
                if (x < 0 || x > w || y < 10 || y > h - 10) continue;
                ctx.font = label.size === 2 ? 'bold 15px Georgia, serif' : '600 ' + (label.size ? 13 : 11) + 'px system-ui';
                const radius = ctx.measureText(label.name).width / 2 + 4;
                if (x < radius || x > w - radius) continue;
                if (placed.some(p => Math.abs(p.y - y) < 19 && Math.abs(p.x - x) < radius + p.radius)) continue;
                placed.push({ x, y, radius });
                ctx.strokeStyle = '#17201bd9';
                ctx.lineWidth = 3;
                ctx.strokeText(label.name, x, y);
                ctx.fillStyle = label.size === 2 ? '#ffe3a7' : '#fff9e9';
                ctx.fillText(label.name, x, y);
            }
        }

        function prepareMap(world) {
            atlas = world;
            atlas.labels.sort((a, b) => b.size - a.size);
            atlas.labels.push(...atlas.banks.map(bank => ({ ...bank, size: 0 })));
        }

        function drawRoute() {
            ctx.lineCap = ctx.lineJoin = 'round';
            for (const leg of legs) {
                if (!here(leg.start)) continue;
                ctx.beginPath();
                ctx.moveTo(screenX(leg.start.x), screenY(leg.start.z));
                for (const [x, z] of leg.points) ctx.lineTo(screenX(x), screenY(z));
                ctx.lineWidth = 6; ctx.strokeStyle = '#202319df'; ctx.stroke();
                ctx.lineWidth = 3; ctx.strokeStyle = '#ffe064'; ctx.stroke();
                if (leg.landing) {
                    const [x, z] = leg.points.at(-1);
                    if (here(leg.landing)) {
                        ctx.beginPath();
                        ctx.moveTo(screenX(x), screenY(z));
                        ctx.lineTo(screenX(leg.landing.x), screenY(leg.landing.z));
                        ctx.setLineDash([5, 6]); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
                    }
                    marker({ x, z, level: leg.start.level }, '#fff');
                }
            }
            for (const leg of legs) marker(leg.landing, '#fff');
        }

        function centre(p, zoom = scale) {
            if (!p) return;
            region.value = band(p.z);
            floor.value = p.level;
            cx = p.x; cz = p.z; scale = zoom;
            hover = undefined;
            field('pointer').textContent = '';
            draw();
        }

        function fit(parts) {
            const points = parts.flatMap(leg => [[leg.start.x, leg.start.z], ...leg.points,
                ...(leg.landing && here(leg.landing) ? [[leg.landing.x, leg.landing.z]] : [])]);
            if (!points.length) return centre(target);
            const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
            const x = Math.min(...xs), z = Math.min(...zs);
            const dx = Math.max(...xs) - x, dz = Math.max(...zs) - z;
            centre({ x: x + dx / 2, z: z + dz / 2, level: parts[0].start.level },
                Math.min(10, (canvas.clientWidth - 72) / (dx || 1), (canvas.clientHeight - 72) / (dz || 1)));
        }

        function result(kind, title, message = '') {
            status.dataset.status = kind;
            status.textContent = title;
            field('message').textContent = message;
            field('route').hidden = !legs.length;
            field('needs').hidden = true;
            field('checks').hidden = true;
            field('route-count').textContent = 'Route · ' + legs.length + (legs.length === 1 ? ' step' : ' steps');
            apply.disabled = !canApply();
            field('refresh').disabled = !target || kind === 'loading';
            destination.disabled = !target;
            destination.textContent = target ? describe(target) : 'Select a tile';
            origin.textContent = view.bot + (from ? ' · ' + coords(from) : ' · No live position');
            origin.disabled = !from;
            syncTravel();
            draw();
        }

        const endpoint = () => '/bots/activity?view=travel-route&bot=' + encodeURIComponent(view.bot);
        async function select(tile) {
            if (!atlas || (!fleet && !view) || view?.writing || (view && status.dataset.status === 'opening')) return;
            check?.abort();
            const current = check = new AbortController();
            target = tile;
            if (view) view.routePreview = undefined;
            legs = [];
            if (!view) return checkOverview(tile, current.signal);
            showDestination();
            if (tile.x < 1792 || tile.x >= 3648 || tile.z < 1280 || tile.z >= 10368) {
                result('invalid', 'Invalid destination', 'Outside the mapped area.');
                return;
            }
            result('loading', 'Checking tile and route…');
            try {
                const data = await request(endpoint() + '&' + new URLSearchParams(tile), undefined, current.signal);
                if (current.signal.aborted || !map.open) return;
                from = data.from;
                legs = data.legs ?? [];
                const titles = { invalid: 'Invalid destination', ready: 'Valid tile · Route found',
                    requirements: data.needs?.length && data.needs.every(text => text.startsWith('Bring '))
                        ? 'Valid tile · Check bank' : 'Valid tile · Review requirements', unknown: 'Valid tile · Route unknown',
                    unrouted: 'Valid tile · Route unconfirmed' };
                result(data.status, titles[data.status], data.message ?? (data.needs?.length
                    ? 'Check the requirements below before traveling.' : 'No missing requirements found.'));
                const summary = showChecks(data);
                view.routePreview = { tile, lines: [status.textContent, ...summary, ...(data.needs ?? [])] };
                field('needs').replaceChildren(...(data.needs ?? []).map(text => {
                    const li = document.createElement('li');
                    li.textContent = text;
                    return li;
                }));
                field('needs').hidden = !data.needs?.length;
                field('legs').replaceChildren(...legs.map(leg => {
                    const li = document.createElement('li');
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = leg.via ?? 'Walk to destination';
                    button.onclick = () => { centre(leg.start); fit([leg]); };
                    li.append(button);
                    return li;
                }));
                const visible = legs.filter(leg => here(leg.start));
                if (visible.some(leg => leg.points.some(([x, z]) => screenX(x) < 12 || screenY(z) < 12 ||
                    screenX(x) > canvas.clientWidth - 12 || screenY(z) > canvas.clientHeight - 12))) fit(visible);
            } catch (error) {
                if (!current.signal.aborted) result('error', 'Could not check destination', error.message);
            }
        }


        function pan(x, z) {
            const [min, max] = bounds[region.value];
            cx = clamp(x, 1792, 3647);
            cz = clamp(z, min, max);
            draw();
        }

        function zoom(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
            const next = clamp(scale * factor, .25, 32);
            const shift = 1 / scale - 1 / next;
            scale = next;
            pan(cx + (x - canvas.clientWidth / 2) * shift, cz - (y - canvas.clientHeight / 2) * shift);
        }

        canvas.addEventListener('wheel', event => {
            event.preventDefault();
            zoom(event.deltaY < 0 ? 1.35 : 1 / 1.35, event.offsetX, event.offsetY);
        }, { passive: false });
        canvas.onpointerdown = e => {
            if (e.button !== 0 || !e.isPrimary || !atlas || (!fleet && (!view || status.dataset.status === 'opening'))) return;
            canvas.setPointerCapture(e.pointerId);
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx, cz };
        };
        canvas.onpointermove = e => {
            if (!e.isPrimary) return;
            if (drag?.id === e.pointerId) {
                const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
                if (Math.hypot(dx, dy) > 4) drag.moved = true;
                if (drag.moved) pan(drag.cx - dx / scale, drag.cz + dy / scale);
            }
            hover = pointerTile(e.offsetX, e.offsetY);
            const entry = at(hover);
            field('pointer').textContent = (entry ? entry.name + ' · ' : '') + coords(hover);
            draw();
        };
        canvas.onpointerup = e => {
            if (drag?.id !== e.pointerId) return;
            if (!drag.moved && fleet && !view) {
                const hits = fleet.rows.filter(({ position: p }) => here(p) &&
                    Math.hypot(screenX(p.x) - e.offsetX, screenY(p.z) - e.offsetY) <= 10);
                if (hits.length) choosePins(hits.map(row => row.name));
                else select(pointerTile(e.offsetX, e.offsetY));
            } else if (!drag.moved) select(pointerTile(e.offsetX, e.offsetY));
            drag = undefined;
        };
        canvas.onlostpointercapture = () => { drag = undefined; };
        canvas.onpointerleave = () => { hover = undefined; field('pointer').textContent = ''; draw(); };
        canvas.onkeydown = e => {
            if (e.key === 'Enter') { e.preventDefault(); return select(hover ?? lookup(canvas.clientWidth / 2, canvas.clientHeight / 2)); }
            const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
            if (!delta) return;
            e.preventDefault();
            const p = hover ?? lookup(canvas.clientWidth / 2, canvas.clientHeight / 2);
            pan(p.x + delta[0], p.z + delta[1]);
            hover = lookup(canvas.clientWidth / 2, canvas.clientHeight / 2);
            field('pointer').textContent = coords(hover);
            draw();
        };
        field('plus').onclick = () => zoom(1.6);
        field('minus').onclick = () => zoom(1 / 1.6);
        field('fit').onclick = () => fit(legs.filter(leg => here(leg.start)));
        field('refresh').onclick = () => select(target);
        field('close').onclick = () => map.close();
        origin.onclick = () => centre(fleet ? currentBot()?.position : from, Math.max(scale, 3));
        destination.onclick = () => centre(target, Math.max(scale, 6));
        floor.onchange = () => {
            if (fleet && !view && fleet.rows.some(row => here(row.position))) return fitFleet();
            centre({ x: cx, z: cz, level: Number(floor.value) });
        };
        region.onchange = () => {
            if (fleet && !view) {
                const match = fleet.rows.find(row => row.position && band(row.position.z) === region.value);
                if (match) { floor.value = match.position.level; return fitFleet(); }
            }
            const [min, max] = bounds[region.value];
            const focus = [target, from].find(p => p && band(p.z) === region.value);
            centre(focus ?? { x: 2752, z: (min + max) / 2, level: 0 }, focus ? 3 : Math.max(.25, canvas.clientWidth / 1856));
        };
        new ResizeObserver(draw).observe(canvas);
        apply.onclick = () => {
            if (fleet) return reviewTravel();
            if (!target || view !== commandView || view.writing || commandComposer.hidden || commandAction.value !== 'travel') return;
            commandTravelBank.value = '';
            commandTravelX.value = target.x;
            commandTravelY.value = target.z;
            commandTravelFloor.value = target.level;
            const bookmark = at(target);
            const named = atlas.destinations?.find(entry => !entry.mapOnly && sameTile(entry, target));
            commandPlace.textContent = bookmark ? '★ ' + bookmark.name : named?.name ?? 'Custom coordinates';
            commandActionChanged();
            map.close();
        };
        // A dialog close event may arrive after another bot has already
        // opened the map. Dispose the old session before starting a new one.
        function disposeMap() {
            if (source === place) picker.close();
            active?.abort();
            active = undefined;
            check?.abort();
            read?.abort();
            saved = [];
            if (library.open) library.close();
            for (const [id, entry] of images) releaseSheet(id, entry);
            if (fleet) {
                pins.replaceChildren();
                delete pins.dataset.key;
                list.replaceChildren();
                delete list.dataset.key;
            }
            fleet = view = drag = hover = target = from = undefined;
            legs = [];
        }
        map.onclose = () => { if (!map.open && active) disposeMap(); };
        commandDialog.addEventListener('close', () => {
            if (source === commandPlace) picker.close();
            if (!fleet) map.close();
            if (!map.open) saved = [];
        });
        document.querySelector('#command-open-map').onclick = async () => {
            if (map.open) return;
            if (active) disposeMap();
            const load = active = new AbortController();
            view = commandView;
            mapMode();
            from = target = undefined;
            legs = [];
            result('opening', 'Loading map…');
            map.showModal();
            try {
                const [world, location] = await Promise.all([
                    atlas ?? request('/bots/activity?view=travel-map', undefined, load.signal),
                    request(endpoint(), undefined, load.signal),
                ]);
                if (load.signal.aborted || view !== commandView) return;
                if (!world.sheets) throw Error('Map update in progress. Reopen the map to try again.');
                if (!atlas) prepareMap(world);
                void loadBookmarks(false);
                from = location.from;
                const x = commandTravelX.valueAsNumber, z = commandTravelY.valueAsNumber;
                if (Number.isInteger(x) && Number.isInteger(z)) {
                    const level = commandTravelBank.value ? 0 : Number(commandTravelFloor.value || from?.level || 0);
                    centre({ x, z, level });
                    result('idle', 'Checking tile…');
                    await select({ x, z, level });
                } else {
                    centre(from ?? { x: 3222, z: 3218, level: 0 }, from ? 3 : .8);
                    result('idle', 'Select a destination', from ? '' : 'No live position. You can still check tiles.');
                }
            } catch (error) {
                if (!load.signal.aborted) result('error', 'Map unavailable', error.message);
            }
        };
        return openFleetMap;
    }
    const openTripOnMap = installTravelPicker();


    commandTravelFields.addEventListener('input', event => {
        if ([commandTravelX, commandTravelY, commandTravelFloor].includes(event.target)) {
            commandTravelBank.value = '';
            commandPlace.textContent = 'Custom coordinates';
            commandActionChanged();
        }
    });
    commandAdd.addEventListener('click', addCommandRow);
    commandItems.addEventListener('click', event => {
        const remove = event.target.closest('[data-remove-command-item]');
        if (!remove || commandItems.children.length < 2) return;
        remove.closest('.command-item').remove();
        commandRowsChanged();
    });
    commandForm.addEventListener('submit', event => {
        event.preventDefault();
        if (!commandView || commandSubmit.disabled) return;
        const view = commandView;
        if (view.editing) {
            if (!commandForm.reportValidity()) return;
            const { id, position, revision } = view.editing;
            void writeCommand(view, { action: 'edit-command-step', commandId: id, position, revision, command: readCommandDraft() });
            return;
        }
        if (!view.save || !commandForm.reportValidity()) return;
        const command = readCommandDraft();
        if (command.action === 'trade' && command.bankTransfer && command.items.some(row => row.noted)) {
            commandStatus.textContent = 'Bank transfers require unnoted items.';
            return;
        }
        if (command.items?.some(row => !row.item)) {
            commandStatus.textContent = 'Enter an item name or ID.';
            return;
        }
        try {
            view.save(command);
            commandDialog.close();
        } catch (error) { commandStatus.textContent = error.message; }
    });

    const reviewStage = document.querySelector('#review-stage');
    function reviewActions(view, steps, onSend) {
        document.querySelector('#arrival-plan').hidden = true;
        reviewStage.hidden = true;
        reviewStage.onclick = null;
        reviewedCommand = { view, steps, onSend };
        commandReview.querySelector('#command-review-travel').hidden = !steps.some(step => step.action === 'travel');
        commandReview.querySelector('#command-review-bot').textContent = view.bot + ' · ' + steps.length + (steps.length === 1 ? ' action' : ' actions');
        const preview = view.routePreview;
        const summary = commandReview.querySelector('#desk-review-route');
        const matching = preview && steps.some(step => step.action === 'travel' && step.x === preview.tile.x &&
            step.y === preview.tile.z && step.level === preview.tile.level);
        summary.hidden = !matching;
        summary.textContent = matching ? 'Map preview · ' + preview.tile.x + ', ' + preview.tile.z +
            ' · Floor ' + preview.tile.level + ' · ' + preview.lines.join(' · ') : '';
        commandReviewList.replaceChildren(...steps.map(step => {
            const row = document.createElement('li');
            row.textContent = commandLabel(view.bot, { bot: view.bot, command: step }, true) +
                (step.queueAtBank ? ' · Wait for bank' : '') +
                (step.bankTransfer ? ' · Withdraw, trade and deposit on receipt' : '') +
                (step.manualRecipient ? ' · Manual recipient' : step.bankRecipientItems ? ' · Bank recipient items if needed' : '');
            return row;
        }));
        commandReviewSend.textContent = steps.length === 1 ? 'Send action' : 'Send actions';
        commandReview.showModal();
    }

    const agentActivityDialog = document.querySelector('#agent-activity-dialog');
    const agentActivityForm = document.querySelector('#agent-activity-form');
    const agentActivityTask = document.querySelector('#agent-activity-task');
    const agentActivityStatus = document.querySelector('#agent-activity-status');
    const agentActivitySubmit = document.querySelector('#agent-activity-submit');
    let agentActivityBot, agentActivityPoll, agentActivityRunning, agentActivityBusy;
    const agentActivityPath = () => '/bots/activity?view=agent-activity&bot=' + encodeURIComponent(agentActivityBot);

    async function refreshAgentActivity() {
        const bot = agentActivityBot;
        try {
            const data = await request(agentActivityPath());
            if (!agentActivityDialog.open || bot !== agentActivityBot || agentActivityBusy) return;
            agentActivityRunning = Boolean(data.task?.agentRun || data.startingAgentRun);
            const task = data.task?.agentRun ? data.task.name : data.startingAgentRun ? data.starting : data.lastTask?.agentRun ? data.lastTask.name : null;
            if (task && agentActivityRunning) agentActivityTask.value = task;
            const label = [...agentActivityTask.options].find(option => option.value === task)?.textContent ?? task;
            agentActivitySubmit.textContent = agentActivityRunning ? 'Stop activity' : 'Start activity';
            agentActivitySubmit.disabled = Boolean(data.task && !data.task.agentRun || data.starting && !data.startingAgentRun);
            agentActivityTask.disabled = agentActivityRunning;
            agentActivityStatus.textContent = data.agentStartError ? data.startError
                : data.startingAgentRun ? 'Starting ' + label + '…'
                    : data.task?.agentRun ? (data.task.stopping ? 'Stopping ' : 'Running ') + label
                        : data.lastTask?.agentRun ? label + (data.lastTask.exitCode === 0 ? ' finished.' : ' failed. See Audit history.')
                            : agentActivitySubmit.disabled ? 'Another activity is active on this bot.' : 'Choose an activity to run.';
        } catch (error) {
            if (bot === agentActivityBot && !agentActivityBusy) {
                agentActivitySubmit.disabled = true;
                agentActivityStatus.textContent = error.message;
            }
        } finally {
            if (agentActivityDialog.open && bot === agentActivityBot && !agentActivityBusy) {
                clearTimeout(agentActivityPoll);
                agentActivityPoll = setTimeout(refreshAgentActivity, 3000);
            }
        }
    }

    onButtonClick('[data-agent-activity]', async button => {
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        agentActivityBot = button.dataset.agentActivity;
        agentActivitySubmit.disabled = true;
        document.querySelector('#agent-activity-title').textContent = 'Agent activity · ' + agentActivityBot;
        agentActivityStatus.textContent = 'Loading activity status…';
        agentActivityDialog.showModal();
        void refreshAgentActivity();
    });
    document.querySelector('#agent-activity-close').addEventListener('click', () => agentActivityDialog.close());
    agentActivityDialog.addEventListener('close', () => clearTimeout(agentActivityPoll));
    document.querySelector('#agent-activity-audit').addEventListener('click', () => {
        agentActivityDialog.close();
        openAudit(new URLSearchParams({ mode: 'runs', bot: agentActivityBot }));
    });
    agentActivityForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (agentActivitySubmit.disabled || agentActivityBusy) return;
        agentActivityBusy = true;
        agentActivitySubmit.disabled = true;
        clearTimeout(agentActivityPoll);
        try {
            await request(agentActivityPath(), { bot: agentActivityBot, action: agentActivityRunning ? 'stop' : 'start', task: agentActivityTask.value });
        } catch (error) {
            agentActivityStatus.textContent = error.message;
            agentActivityBusy = false;
            agentActivityPoll = setTimeout(refreshAgentActivity, 3000);
            return;
        }
        agentActivityBusy = false;
        if (agentActivityDialog.open) void refreshAgentActivity();
    });

    registerBotOpen.addEventListener('click', () => {
        if (!signedIn) { openSignIn(registerBotOpen); return; }
        registeredBot = false;
        registerBotForm.reset();
        registerGroup.value = planGroup.value;
        registerGroup.setCustomValidity(planGroup.validationMessage);
        registerBotFields.hidden = registerBotSubmit.hidden = !planCanRegisterExisting;
        registerBotStatus.textContent = planCanRegisterExisting ? ''
            : 'Restart the Fleet Desk worker from Updates to enable registration.';
        registerBotDialog.showModal();
        (planCanRegisterExisting ? registerBotName : registerBotClose).focus();
    });
    registerBotClose.addEventListener('click', () => registerBotDialog.close());
    registerBotDialog.addEventListener('cancel', event => {
        if (registerBotClose.disabled) event.preventDefault();
    });
    registerBotDialog.addEventListener('close', () => {
        registerBotForm.reset();
        if (registeredBot) {
            planChanged = true;
            planDialog.close();
        }
    });
    registerBotForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (registerBotSubmit.hidden || registerBotSubmit.disabled) return;
        const name = registerBotName.value.trim();
        if (!name) {
            registerBotStatus.textContent = 'Enter the name of the game account.';
            registerBotName.focus();
            return;
        }
        const result = request(planUrl(), { action: 'register', name, password: registerBotPassword.value,
            ...(registerGroup.value && { groupId: registerGroup.value }) });
        registerBotSubmit.disabled = registerBotClose.disabled = registerBotName.disabled = registerBotPassword.disabled = true;
        registerGroup.disabled = true;
        registerBotStatus.textContent = 'Registering bot…';
        try {
            const { bot } = await result;
            registeredBot = true;
            registerBotForm.reset();
            registerBotFields.hidden = registerBotSubmit.hidden = true;
            registerBotStatus.textContent = `Registered ${bot}.`;
        } catch (error) {
            if (error.code === 'runtime-group-unavailable') await refreshNewBotGroups(planVersion);
            else registerBotPassword.value = '';
            if (error.createdBot) {
                registeredBot = true;
                registerBotFields.hidden = registerBotSubmit.hidden = true;
            }
            if (error.status === 401) {
                setSignedIn(false);
                openSignIn();
            } else {
                registerBotStatus.textContent = error.message;
            }
        } finally {
            registerBotSubmit.disabled = registerBotClose.disabled = registerBotName.disabled = registerBotPassword.disabled = false;
            registerGroup.disabled = !newBotRuntimeGroups && !registerGroup.value;
            if (registerBotDialog.open && !signIn.open) (registeredBot ? registerBotClose :
                !registerGroup.validity.valid ? registerGroup : registerBotPassword).focus();
        }
    });

    planAdd.addEventListener('click', () => {
        const last = draft.length - 1;
        const min = planEditBase ? draftCurrentIndex() : 0;
        const index = last >= min && draft[last]?.finish.type === 'forever' ? last : draft.length;
        activityChoice = { index, replacing: false };
        renderPlan();
        planForm.querySelector('#plan-activity-choice [data-focus-key="family"]')?.focus();
    });

    function openPlanCopy(kind) {
        copySourceKind = kind;
        copyVersion++;
        copyPreview = undefined;
        const fromRoutine = kind === 'routine';
        setText(planCopyDialog.querySelector('#plan-copy-title'), fromRoutine ? 'Load routine' : 'Copy activity plan');
        setText(planCopyDialog.querySelector('#plan-copy-label'), fromRoutine ? 'Routine' : 'Source bot');
        setText(planCopySubmit, fromRoutine ? 'Load into draft' : 'Copy to draft');
        planCopySource.replaceChildren(new Option(fromRoutine ? 'Choose a routine' : 'Choose a bot', ''),
            ...(fromRoutine ? routines : planCopySources()).map(({ name }) => new Option(name, name)));
        planCopyPreview.hidden = true;
        planCopySubmit.disabled = true;
        const linking = fromRoutine && routineLinks;
        const firstEditable = !linking && planEditBase ? draftCurrentIndex() : 0;
        const replaced = draft.slice(firstEditable).map(step => labelFor(step.task));
        setText(planCopyDetail, linking ? 'Apply a saved routine to keep this bot in sync with future edits.'
            : replaced.length ? `Replaces ${replaced.length === 1 ? 'this step' : 'these steps'} in your draft · ${replaced.join(' · ')}` : '');
        setHidden(planCopyDetail, !planCopyDetail.textContent);
        setText(planCopyStatus, '');
        planCopyDialog.showModal();
    }

    planCopy.addEventListener('click', () => openPlanCopy('bot'));
    planLoadRoutine.addEventListener('click', () => openPlanCopy('routine'));
    planCopyCancel.addEventListener('click', () => planCopyDialog.close());
    planCopySource.addEventListener('change', async () => {
        const source = planCopySource.value;
        const version = ++copyVersion;
        planCopyPreview.hidden = true;
        planCopySubmit.disabled = true;
        copyPreview = undefined;
        setText(planCopyStatus, source ? 'Loading steps…' : '');
        if (!source) return;
        try {
            const preview = copySourceKind === 'routine' ? routines.find(routine => routine.name === source) : (await request(planUrl(source))).plan;
            if (!planCopyDialog.open || copyVersion !== version) return;
            if (!preview?.steps.length) throw new Error(`${source} has no activities to copy.`);
            const linking = copySourceKind === 'routine' && routineLinks;
            const firstEditable = !linking && planEditBase ? draftCurrentIndex() : 0;
            const list = node('ol');
            for (const step of preview.steps) list.append(node('li', `${labelFor(step.task)} · ${stepFinishLabel(step)}`));
            planCopyPreview.replaceChildren(node('strong', repeatLabel(preview.repeat)), list);
            planCopyPreview.hidden = false;
            if (firstEditable + preview.steps.length > 12) throw new Error('These steps and the completed steps exceed the 12-activity limit.');
            copyPreview = preview;
            setText(planCopyStatus, '');
            planCopySubmit.disabled = false;
        } catch (error) {
            if (planCopyDialog.open && copyVersion === version) setText(planCopyStatus, error.message);
        }
    });
    planCopyDialog.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        if (planCopySubmit.disabled || !copyPreview) return;
        activityChoice = null;
        draftRoutine = copySourceKind === 'routine' && routineLinks ? copyPreview : null;
        if (draftRoutine) removedCompletedIndexes = [];
        const firstEditable = planEditBase ? draftCurrentIndex() : 0;
        draft = [...draft.slice(0, firstEditable), ...structuredClone(copyPreview.steps)];
        draftRepeat = structuredClone(copyPreview.repeat ?? null);
        expandedPlanStep = draft[firstEditable];
        setText(planError, `Loaded ${planCopySource.value} into the draft.`);
        planCopyDialog.close();
        renderPlan(firstEditable, 'heading');
    });

    planSaveRoutine.addEventListener('click', () => {
        planRoutineName.value = '';
        planRoutineSubmit.disabled = true;
        setText(planRoutineStatus, '');
        setText(planRoutineSubmit, 'Save routine');
        planRoutineDialog.showModal();
    });
    planRoutineName.addEventListener('input', () => {
        const name = planRoutineName.value.trim();
        const existing = routines?.some(routine => routine.name.toLowerCase() === name.toLowerCase());
        setText(planRoutineSubmit, existing ? 'Update routine' : 'Save routine');
        setText(planRoutineStatus, existing && routineLinks ? 'Changes apply to all bots using this routine.' : '');
        planRoutineSubmit.disabled = !name;
    });
    planRoutineCancel.addEventListener('click', () => planRoutineDialog.close());
    planRoutineDialog.addEventListener('cancel', event => { if (planRoutineCancel.disabled) event.preventDefault(); });
    planRoutineDialog.querySelector('form').addEventListener('submit', async event => {
        event.preventDefault();
        const name = planRoutineName.value.trim();
        if (!name || planRoutineSubmit.disabled) return;
        planRoutineSubmit.disabled = planRoutineCancel.disabled = planRoutineName.disabled = true;
        try {
            const existing = routines?.find(routine => routine.name.toLowerCase() === name.toLowerCase());
            const result = await request(planUrl(null), { action: 'save-routine', name, steps: submittedSteps(true), repeat: draftRepeat,
                ...(routineLinks && { expectedRoutineRevision: existing?.revision ?? null }) });
            routines = result.routines;
            planChanged = true;
            planRoutineDialog.close();
            setText(planError, `Saved ${result.routine.name}.`);
            renderPlanActions();
        } catch (error) {
            setText(planRoutineStatus, error.message);
        } finally {
            planRoutineSubmit.disabled = planRoutineCancel.disabled = planRoutineName.disabled = false;
        }
    });

    async function saveSharedRoutine() {
        clearTimeout(planWatch);
        const version = ++planVersion;
        planSubmitting = true;
        renderPlanActions();
        try {
            const attaching = appliesRoutine();
            const { name, revision } = draftRoutine;
            const result = await request(planUrl(null), { action: 'save-routine', name, expectedRoutineRevision: revision,
                steps: submittedSteps(true), repeat: draftRepeat });
            if (version !== planVersion) return;
            routines = result.routines;
            planChanged = true;
            planSaved = true;
            if (attaching) {
                draftRoutine = result.routine;
                draft = structuredClone(draftRoutine.steps);
                draftRepeat = structuredClone(draftRoutine.repeat ?? null);
                renderPlan();
            } else {
                editing = planEditBase = draftRoutine = null;
                await refreshPlan(version);
            }
            setText(planError, `Updated ${result.routine.name}.`);
        } catch (error) {
            if (version === planVersion) {
                if (error.status === 409) planConflict = true;
                setText(planError, error.message);
            }
        } finally {
            if (version === planVersion) {
                planSubmitting = false;
                renderPlanActions();
                if (!editing) planEdit.focus();
            }
        }
    }

    planForm.addEventListener('invalid', event => {
        // Native validation must be able to focus an invalid input in a collapsed step.
        if (event.target !== planForm.querySelector('input:invalid, select:invalid')) return;
        event.target.closest('details')?.setAttribute('open', '');
        const layout = event.target.closest('.plan-layout');
        if (!layout?.hidden) return;
        expandedPlanStep = draft[Number(layout.dataset.stepIndex)];
        for (const panel of planForm.querySelectorAll('.plan-layout')) {
            panel.hidden = panel !== layout;
            planSteps.querySelector(`[data-index="${panel.dataset.stepIndex}"]`)?.querySelector('.plan-step-label')
                ?.setAttribute('aria-expanded', String(!panel.hidden));
        }
    }, true);
    planEdit.addEventListener('click', () => beginPlanEdit(planState?.status === 'complete' && !canEditCompletePlan()));
    planNew.addEventListener('click', () => beginPlanEdit(true));
    planCancelEdit.addEventListener('click', async () => {
        if (planSubmitting) return;
        if (finishOnly) { planDialog.close(); return; }
        editing = planEditBase = null;
        removedCompletedIndexes = [];
        planReview = undefined;
        planConflict = false;
        planReloading = true;
        activityChoice = null;
        draft = [];
        draftRepeat = null;
        draftRoutine = null;
        const version = ++planVersion;
        renderPlan();
        planError.textContent = 'Loading the saved plan…';
        await refreshPlan(version);
        if (version !== planVersion) return;
        planReloading = false;
        renderPlanActions();
        planEdit.focus();
    });
    planForm.addEventListener('input', () => { if (editing) renderPlanActions(); });
    planForm.addEventListener('change', () => { if (editing) renderPlanActions(); });
    const canClosePlan = () => !planSubmitting && (!planDraftDirty() || window.confirm('Discard unsaved plan changes?'));
    planClose.addEventListener('click', () => { if (canClosePlan()) planDialog.close(); });
    planDialog.addEventListener('cancel', event => { if (!canClosePlan()) event.preventDefault(); });
    planDialog.addEventListener('close', () => {
        planVersion++;
        clearTimeout(planWatch);
        if (planChanged) void refreshFleet(true);
        else scheduleRefresh();
    });
    planForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (planSave.disabled || planSave.hidden) return;
        if (editing === 'update' && !draftRoutine && planCanClear && !draft.length) {
            await clearPlan(planEditBase);
            return;
        }
        if (planReview && planReviewBaseline === JSON.stringify(draft[planReview.index]) &&
            !window.confirm(`Use the displayed settings for step ${planReview.index + 1} with the new release?`)) return;
        if (editing && draft.some((step, index) => step.finish.type === 'forever' && index !== draft.length - 1)) {
            planError.textContent = 'Move the indefinite grind to the end of the plan.';
            return;
        }
        if (changesRoutine()) {
            await saveSharedRoutine();
            return;
        }
        const action = editing === 'update' ? 'update' : editing ? planBot ? 'start' : 'create'
            : planState.status === 'running' ? 'pause' : 'resume';
        const payload = action === 'update' ? { action, steps: submittedSteps(), expectedRevision: planEditBase.revision,
            ...(removedCompletedIndexes.length && { removedCompletedIndexes }),
            ...(planReview && { reviewedStep: planReview.index, reviewedRevision: planReview.revision }) }
            : editing ? { action, steps: submittedSteps(), ...(!planBot ? { name: planName.value.trim(),
                ...(planGroup.value && { groupId: planGroup.value }) } : {}) } : { action };
        if (draftRoutine) {
            payload.routine = { name: draftRoutine.name, revision: draftRoutine.revision };
            delete payload.steps;
            if (action === 'update') payload.expectedRevision = planState.revision;
        } else if (editing && routines && !planReview) payload.repeat = draftRepeat;
        await submitPlan(payload);
    });
    planClear.addEventListener('click', () => {
        if (!planClear.disabled && !planClear.hidden) void clearPlan(planState);
    });

    async function clearPlan(plan) {
        const message = plan.status === 'running' ? 'Pause the running activity and clear this plan?' : 'Clear all activities from this plan?';
        if (window.confirm(message)) await submitPlan({ action: 'clear', expectedRevision: plan.revision });
    }

    async function submitPlan(payload) {
        const { action } = payload;
        clearTimeout(planWatch);
        const version = ++planVersion;
        planSubmitting = true;
        renderPlanActions();
        try {
            const data = await request(planUrl(), payload);
            if (version !== planVersion) return;
            planBot = data.bot;
            if (action === 'pause' || action === 'resume') keepPlanVisible(planBot);
            planState = data.plan;
            planCanRemoveCompleted = data.canRemoveCompleted === true;
            planChanged = true;
            planSaved = action === 'update';
            if (planSaved && finishOnly && !data.awaitingCheckpoint) {
                editing = planEditBase = null;
                planDialog.close();
                return;
            }
            planTitle.textContent = `Activity plan · ${planBot}`;
            editing = action === 'clear' ? 'new' : null;
            planEditBase = null;
            draftRoutine = null;
            if (action === 'clear') draft = [];
            removedCompletedIndexes = [];
            planReview = undefined;
            planConflict = false;
            renderPlan();
            if (action === 'clear') {
                planError.textContent = 'Plan cleared.';
                planAdd.focus();
            }
            if (data.awaitingCheckpoint) planError.textContent = 'Waiting for a safe point to apply the reviewed settings.';
            if (planState?.status === 'running') planWatch = setTimeout(() => void refreshPlan(version), 1500);
        } catch (error) {
            if (version === planVersion) {
                if ((action === 'update' || payload.routine && !error.createdBot) && error.status === 409) planConflict = true;
                if (action === 'clear' && error.status === 409) {
                    if (editing === 'update') planConflict = true;
                    else await refreshPlan(version);
                }
                if (action === 'create' && error.createdBot) {
                    planChanged = true;
                    planBot = error.createdBot;
                    planTitle.textContent = `Activity plan · ${planBot}`;
                    const unsaved = draft;
                    const unsavedRepeat = draftRepeat;
                    const unsavedRoutine = draftRoutine;
                    await refreshPlan(version, true);
                    if (version !== planVersion) return;
                    if (!planState) {
                        editing = 'new';
                        draft = unsaved;
                        draftRepeat = unsavedRepeat;
                        draftRoutine = unsavedRoutine;
                        renderPlan();
                    }
                }
                planError.textContent = error.message;
                if (action === 'create' && error.code === 'runtime-group-unavailable') await refreshNewBotGroups(version);
                if (action === 'create' && error.status === 401) {
                    setSignedIn(false);
                    openSignIn();
                }
            }
        } finally {
            if (version === planVersion) {
                planSubmitting = false;
                renderPlanActions();
            }
        }
    }

    const daily = document.querySelector('#daily-dialog');
    const dailyBody = daily.querySelector('#daily-body');
    const dailyClose = daily.querySelector('[data-daily-close]');
    const groupOpen = document.querySelector('#group-plan-open');
    const selectedPlans = new Set();
    const sessionEvents = [];
    dailyClose.onclick = () => daily.close();
    daily.addEventListener('close', () => modern?.refreshSelection());
    daily.oncancel = event => { if (dailyClose.disabled) event.preventDefault(); };
    daily.onclose = scheduleRefresh;

    function dailyPanel(title) {
        daily.querySelector('h2').textContent = title;
        const body = node('div', '', 'daily-stack');
        dailyBody.replaceChildren(body);
        daily.showModal();
        return body;
    }

    const allVisible = document.querySelector('#select-visible');
    document.querySelector('#desk-fleet').prepend(document.querySelector('#selection-tools'));
    allVisible.onchange = () => {
        for (const card of cards) if (!card.hidden) {
            if (allVisible.checked) selectedPlans.add(card.dataset.name);
            else selectedPlans.delete(card.dataset.name);
        }
        syncSelection();
    };
    document.querySelector('#reset-filters').onclick = () => {
        search.value = '';
        deskStatus = 'all';
        updateCards();
        renderDesk();
        saveView();
    };
    function syncSelection() {
        const visible = cards.filter(c => !c.hidden);
        const checked = visible.filter(c => selectedPlans.has(c.dataset.name)).length;
        allVisible.checked = !!checked && visible.length === checked;
        allVisible.indeterminate = !!checked && checked !== visible.length;
        setText(document.querySelector('#visible-count'), visible.length + ' of ' + cards.length + ' accounts');
        document.querySelector('#selection-tools').hidden = !selectedPlans.size;
        setText(document.querySelector('#selected-names'), [...selectedPlans].join(' · '));
        for (const input of deskRows.querySelectorAll('[data-group-name]')) input.checked = selectedPlans.has(input.dataset.groupName);
        setText(document.querySelector('#selection-count'), selectedPlans.size ? selectedPlans.size + ' selected' : '');
        const managed = cards.filter(c => selectedPlans.has(c.dataset.name) && c.dataset.controlMode === 'managed' &&
            !commandIsActive(latestCommands.get(c.dataset.name)));
        for (const [action, states] of [['pause',['running']], ['resume',['paused','blocked']]]) {
            const button = document.querySelector('[data-team="' + action + '"]');
            button.disabled = !managed.some(c => states.includes(c.dataset.planState));
            button.title = button.disabled ? 'No selected plan can ' + action : '';
        }
        groupOpen.textContent = 'Group plan' + (selectedPlans.size ? ' (' + selectedPlans.size + ')' : '');
    }

    onButtonClick('[data-team]', async button => {
        const action = button.dataset.team;
        if (['clear','miners','fishers','all'].includes(action)) {
            selectedPlans.clear();
            for (const card of cards) {
                if (!card.hidden && (action === 'all' || action === 'fishers' && /\b(fish|fishing|fisher|sharks)\b/i.test(card.querySelector('.card-task').textContent) || action === 'miners' && /\b(mining|mine|miner)\b/i.test(card.querySelector('.card-task').textContent)))
                    selectedPlans.add(card.dataset.name);
            }
            if ((action === 'miners' || action === 'fishers') && selectedPlans.size) {
                deskSelected = selectedPlans.values().next().value;
                detailView = 'plan';
                renderDesk();
                saveView();
            }
            return syncSelection();
        }
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        const names = [...selectedPlans];
        if (!names.length) return;
        if (action === 'plan') return groupPlans();
        if (action === 'travel') return openTripOnMap(names[0], undefined, names);
        if (action === 'banking') return itemDesk.open(names[0], 'banking', {selection:names});
        if (action === 'compare') return compareSkills(names);
        if (action === 'stock') return itemDesk.open(names[0], 'stock', {selection:names});
        if (action === '2') return itemDesk.open(names[0], 'collect', {selection:names});
        if (Number(action)) return;
        return reviewTeam(names, action);
    });

    function questProgress(){
        const body=dailyPanel('Quest progress');
        const filter=node('input');filter.type='search';filter.placeholder='Search quests';filter.setAttribute('aria-label','Search quests');
        const scope=dailySelect([['','All accounts'],...cards.map(c=>[c.dataset.name,'Incomplete · '+c.dataset.name])]);
        const output=node('div','','compare-scroll');
        function draw(){
            const oldSearch=questSearch.value,oldScope=questScope.value;
            syncQuestScope();
            questSearch.value=filter.value;questScope.value=scope.value;
            try{output.innerHTML=renderQuestGrid(matchingRows(),Math.max(1,Math.min(12,Math.floor((output.clientWidth-140)/24))))}
            finally{questSearch.value=oldSearch;questScope.value=oldScope;}
        }
        output.addEventListener('click',e=>{if(e.target.closest('[data-audit-bot]'))daily.close()});
        filter.oninput=scope.onchange=draw;
        body.append(planField('Search',filter),planField('Account',scope),output);draw();
    }

    async function compareSkills(names) {
        const body = dailyPanel('Compare skills');
        body.textContent = 'Reading skills…';
        await fleetDataReady;
        if (!body.isConnected || !daily.open) return;
        const table = node('table', '', 'skill-comparison');
        const head = table.createTHead().insertRow();
        for (const label of ['Skill', ...names]) head.append(node('th', label));
        const rows = table.createTBody();
        for (const skill of [...skills.map(([skill]) => skill), 'Total']) {
            const row = rows.insertRow();
            const heading = node('th', skill);
            if (skill !== 'Total') heading.insertAdjacentHTML('afterbegin', fleetSkillIcon(skill));
            row.append(heading);
            for (const name of names) {
                const sample = stats.get(name)?.skills;
                const value = sample && (skill === 'Total' ? skillTotal(sample) : sample.levels[skill]);
                row.append(node('td', number(value)));
            }
        }
        const wrap = node('div', '', 'compare-scroll');
        wrap.append(table);
        body.replaceChildren(node('small','Base levels · — unavailable'), wrap);
    }

    async function reviewTeam(names, action, tile) {
        const label = {travel:'Travel to ' + (tile ? describe(tile) : ''), pause:'Pause plans', resume:'Resume plans', bank:'Visit bank'}[action];
        const body = dailyPanel(label);
        body.textContent = 'Checking each account…';
        const command = tile ? {action:'travel',x:tile.x,y:tile.z,level:tile.level} : action === 'bank' ? {action:'visit-bank',items:[]} : null;
        const rows = await Promise.all(names.map(async name => {
            const card = cards.find(c => c.dataset.name === name);
            const row = {name, line:node('div', '', 'daily-line'), detail:node('small')};
            row.line.append(node('b',name), row.detail);
            try {
                if (card?.dataset.controlMode !== 'managed' || commandIsActive(latestCommands.get(name))) throw Error('Busy or outside managed control.');
                if (tile) {
                    const route = await request('/bots/activity?view=travel-route&bot=' + encodeURIComponent(name) + '&' + new URLSearchParams(tile));
                    row.detail.textContent = [route.status, route.message, ...route.needs || []].filter(Boolean).join(' · ');
                    if (!reviewableRoute(route.status)) return row;
                } else if (!command) {
                    const {plan} = await request(planUrl(name));
                    if (action === 'pause' ? plan?.status !== 'running' : !['paused','blocked'].includes(plan?.status))
                        throw Error('No matching plan to ' + action + '.');
                    row.revision = plan.revision;
                    row.detail.textContent = plan.status;
                } else row.detail.textContent = 'Visit the nearest bank and refresh stock.';
                row.ready = true;
            } catch (error) { row.detail.textContent = error.message; }
            return row;
        }));
        if (!body.isConnected || !daily.open) return;
        const ready = rows.filter(r => r.ready);
        const confirm = planButton(label + ' · ' + ready.length + ' of ' + names.length, async () => {
            confirm.disabled = dailyClose.disabled = true;
            for (const {name, detail, revision} of ready) {
                try {
                    if (command) acceptCommand((await submitTemporaryCommand(name, command)).command);
                    else {
                        if ((await request(planUrl(name))).plan?.revision !== revision) throw Error('Plan changed. Review again.');
                        await request(planUrl(name), {action});
                    }
                    detail.textContent = 'Accepted';
                    selectedPlans.delete(name);
                } catch (error) { detail.textContent = error.message; }
            }
            dailyClose.disabled = false;
            syncSelection();
            void refreshFleet(true);
        });
        confirm.disabled = !ready.length;
        body.replaceChildren(...rows.map(r => r.line), confirm);
    }

    function dailySelect(entries) {
        const select = node('select');
        for (const [value, label] of entries) select.add(new Option(label, value));
        if (entries.length) select.value = entries[0][0];
        return select;
    }

    function groupChange(data, mode, step, extra) {
        const p = data.plan;
        if (data.error) return data.error;
        if (data.manualControl || data.controlMode === 'agent') return 'Return to managed control first.';
        if (!p) {
            if (cards.find(c => c.dataset.name === data.name)?.querySelector('.card-task').dataset.managedRunning === 'true')
                return 'Stop the current activity before starting a plan.';
            return {action:'start', steps:[step]};
        }
        if (!p.revision) return 'Reload the plan to check its revision.';
        if (p.routine && (!data.routineLinks || !data.routines?.some(r => r.name === p.routine.name && r.revision === p.routine.revision))) {
            return 'The linked routine changed. Reopen Group plan.';
        }
        if (p.repeat && step?.finish.type === 'forever') return 'Choose an activity with a finish condition for repeating work.';
        if (!['running', 'paused', 'complete'].includes(p.status)) return 'Review the blocked plan first.';
        const steps = [...p.steps.slice(0, mode === 'append' ? p.steps.length : p.index), step];
        if (steps.length > 12) return 'Remove earlier steps to stay within 12 activities.';
        for (let i = 0; i < steps.length - 1; i++) {
            if (steps[i].finish.type !== 'forever') continue;
            const meta = metaFor(steps[i].task);
            if (!meta?.bankStockIds || !finishModes(meta).includes('bank-stock')) return 'Set an end to the indefinite activity first.';
            if (!Number.isSafeInteger(extra) || extra < 1) return 'Enter how many more to bank before the next step.';
            if (!data.bank?.items) return 'Visit a bank for a stock reading first.';
            const start = data.bank.items.reduce((n, item) => n + (meta.bankStockIds.includes(item.id) ? item.count : 0), 0);
            const quantity = extra + start;
            if (quantity > (sharedFinish?.conditions['bank-stock']?.quantity?.max ?? 2147483646)) return 'Bank target exceeds the limit.';
            steps[i] = {...steps[i], finish:{type:'bank-stock', quantity, ...(sharedFinish && {version:sharedFinish.version})}};
        }
        return { action: 'update', expectedRevision: p.revision, steps };
    }

    async function groupPlans() {
        const body = dailyPanel('Group plan');
        body.textContent = 'Reading saved plans…';
        const names = cards.map(card => card.dataset.name);
        if (!names.every(name => planReadings.get(name)?.data)) await planReadings.preload(names);
        else void planReadings.preload(names,true);
        const rows = names.map(name => {
            const reading = planReadings.get(name);
            return reading?.data ? {name,...reading.data,bank:reading.bank} :
                {name,error:reading?.error?.message || 'Plan unavailable.'};
        });
        if (!daily.open || !body.isConnected) return;
        const source = rows.find(row => row.catalog?.length);
        if (!source) { body.textContent = rows[0]?.error || 'No activities available.'; return; }
        planCatalog = source.catalog;
        planSkills = source.skills;
        sharedFinish = source.finishContract;
        const activity = dailySelect([['', 'Choose activity'], ...planCatalog.map(a => [a.id, displayActivityLabel(a)])]);
        const mode = dailySelect([['append', 'Add to end'], ['replace', 'Replace remaining plan']]);
        const controls = node('div', '', 'daily-flex');
        const extra = node('input');
        extra.type = 'number';
        extra.min = '1';
        extra.oninput = drawGroup;
        const additional = planField('Additional units to bank per bot', extra);
        const finish = node('div', '', 'daily-flex');
        let rule;
        function chooseFinish() {
            finish.replaceChildren();
            if (!activity.value) { rule = undefined; return drawGroup(); }
            const meta = metaFor(activity.value);
            const modes = finishModes(meta).filter(type => !(sharedFinish && meta.meleeTraining && type === 'level'));
            const kind = dailySelect(modes.map(type => [type, finishNames[type] || type]));
            const preferred = defaultStep(activity.value).finish.type;
            if (modes.includes(preferred)) kind.value = preferred;
            function fields() {
                rule = defaultFinish(meta, kind.value);
                const spec = sharedFinish?.conditions[kind.value];
                finish.replaceChildren(planField('Finish when',kind));
                function amount(object,key,title,limits,minimum=1,maximum=2147483646) {
                    const input = node('input');
                    input.type = 'number';
                    input.min = String(Math.max(minimum,limits?.min ?? minimum));
                    input.max = String(limits?.max ?? maximum);
                    input.required = true;
                    input.value = String(object[key]);
                    input.oninput = () => { object[key] = input.valueAsNumber; drawGroup(); };
                    finish.append(planField(title,input));
                }
                if ('quantity' in rule) amount(rule,'quantity',bankItem(meta) || 'Quantity',spec?.quantity, rule.type === 'shark-stock-low' ? 0 : 1);
                if ('minutes' in rule) amount(rule,'minutes','Minutes',spec?.minutes);
                if (rule.type === 'level') {
                    const skill = dailySelect(meta.trains.map(name => [name,name]));
                    skill.onchange = () => { rule.skill = skill.value; drawGroup(); };
                    finish.append(planField('Skill',skill));
                    amount(rule,'level','Target level',spec?.level,meta.minimumFinishLevel || 1,99);
                }
                if (rule.levels) for (const name of Object.keys(rule.levels)) amount(rule.levels,name,name,spec?.level,1,99);
                drawGroup();
            }
            kind.onchange = fields;
            fields();
        }
        controls.append(planField('Activity', activity), planField('Order', mode), additional, finish);
        const list = node('div');
        const tools = node('div', '', 'daily-flex');
        function choose(filter) {
            selectedPlans.clear();
            rows.filter(filter).forEach(row => selectedPlans.add(row.name));
            drawGroup();
        }
        tools.append(planButton('All accounts', () => choose(() => true)),
            planButton('Visible accounts', () => {
                const visible = new Set(showRoster() ? modern.visibleNames() :
                    cards.filter(card => !card.hidden).map(card => card.dataset.name));
                choose(row => visible.has(row.name));
            }),
            planButton('Clear', () => choose(() => false)));
        let choosing = !selectedPlans.size;
        const toggle = planButton('', () => { choosing = !choosing; drawGroup(); });
        const summary = node('div', '', 'daily-flex');
        const members = node('b');
        summary.append(members,toggle);
        const save = node('button', '', 'primary');
        const status = node('p');
        status.setAttribute('role', 'status');
        const footer = node('div','','group-save daily-flex');
        footer.append(status,save);
        body.classList.add('group-editor');
        body.replaceChildren(summary, tools, controls, node('small', 'Accounts without a plan start immediately. Completed steps are retained. Paused plans stay paused. Replacing work can interrupt the current activity.'), list, footer);
        function drawGroup() {
            syncSelection();
            modern?.refreshSelection();
            daily.querySelector('h2').textContent = 'Group plan · ' + selectedPlans.size + ' selected';
            members.textContent = [...selectedPlans].join(' · ') || 'Select accounts';
            toggle.textContent = choosing ? 'Done selecting' : 'Change selection';
            tools.hidden = !choosing;
            additional.hidden = mode.value !== 'append' || !rows.some(r => selectedPlans.has(r.name) &&
                r.plan?.steps.some(s => s.finish.type === 'forever' && metaFor(s.task)?.bankStockIds));
            list.replaceChildren();
            const step = activity.value ? defaultStep(activity.value) : null;
            if (step && rule) step.finish = structuredClone(rule);
            if (step && sharedFinish) saveFinishRules(step, editableRules(step));
            const changes = [];
            const copies = new Map();
            let blocked = false;
            for (const row of rows) {
                const { name, plan } = row;
                if (!choosing && !selectedPlans.has(name)) continue;
                const input = node('input');
                input.type = 'checkbox';
                input.checked = selectedPlans.has(name);
                input.onchange = () => {
                    if (input.checked) selectedPlans.add(name);
                    else selectedPlans.delete(name);
                    drawGroup();
                    list.children[rows.indexOf(row)]?.firstChild.focus();
                };
                const line = node(choosing ? 'label' : 'div', '', 'daily-line');
                const detail = node('div');
                detail.append(node('b', name + ' · ' + (plan?.status ?? 'No plan')));
                if (plan?.repeat) detail.append(node('small', repeatLabel(plan.repeat)));
                const queue = plan?.steps.slice(plan.index).map(s => labelFor(s.task)).join(' → ');
                if (queue) detail.append(node(input.checked && step && mode.value === 'replace' ? 'del' : 'small', queue));
                if (input.checked) {
                    const payload = commandIsActive(latestCommands.get(name)) ? 'Finish the temporary command first.' : groupChange(row, mode.value, step, extra.valueAsNumber);
                    if (typeof payload === 'string') {
                        detail.append(node('strong', payload));
                        blocked = true;
                    } else if (step) {
                        payload.steps.slice(0,-1).forEach((s,i) => {
                            if (s !== plan.steps[i]) detail.append(node('small', number(s.finish.quantity - extra.valueAsNumber) +
                                ' → ' + stepFinishLabel(s) + ' · observed ' + labelTime(row.bank.at)));
                        });
                        const result = node('strong', '→ ' + labelFor(step.task) + ' · ' + stepFinishLabel(step));
                        detail.append(result);
                        let copy;
                        if (plan?.routine) {
                            // A shared routine can also belong to accounts outside this selection.
                            const key = JSON.stringify([plan.routine, payload.steps, plan.repeat]);
                            copy = copies.get(key);
                            if (!copy) {
                                const base = plan.routine.name.slice(0, 42) + ' · Group ';
                                let index = 1;
                                const taken = candidate => rows.some(r => r.routines?.some(item =>
                                    item.name.toLowerCase() === candidate.toLowerCase())) ||
                                    [...copies.values()].some(item => item.name.toLowerCase() === candidate.toLowerCase());
                                while (taken(base + index)) index++;
                                copy = { name: base + index, repeat: plan.repeat };
                                copies.set(key, copy);
                            }
                            detail.append(node('small', 'Switch to a new copy · ' + copy.name +
                                (plan.repeat ? ' · Repeat counters restart' : '') + '. The original stays unchanged.'));
                        }
                        changes.push({ name, payload, result, copy });
                    }
                }
                input.hidden = !choosing;
                line.append(input, detail);
                list.append(line);
            }
            const count = selectedPlans.size;
            status.textContent = count + ' selected' + (count && !step ? ' · Choose an activity' : '');
            save.disabled = blocked || !count || changes.length !== count || !!finish.querySelector('input:invalid');
            save.textContent = count ? (mode.value === 'append' ? 'Add to ' : 'Replace work in ') +
                count + (count === 1 ? ' plan' : ' plans') : 'Select accounts';
            save.onclick = async () => {
                dailyClose.disabled = true;
                body.querySelectorAll('button,input,select').forEach(el => el.disabled = true);
                let saved = 0;
                for (const { name, payload, result, copy } of changes) {
                    result.textContent = 'Saving…';
                    try {
                        const reviewed = rows.find(row => row.name === name);
                        if (reviewed?.plan?.steps.some(step => step.finish.type === 'forever')) {
                            const bank = (await request('/bots/activity?view=bank&bot=' + encodeURIComponent(name))).bank;
                            const current = groupChange({...reviewed,bank}, mode.value, step, extra.valueAsNumber);
                            if (JSON.stringify(current) !== JSON.stringify(payload))
                                throw Error('Bank stock changed. Reopen Group plan to review the new target.');
                        }
                        if (copy) {
                            copy.pending ??= request(planUrl(null), { action: 'save-routine', name: copy.name,
                                expectedRoutineRevision: null, steps: payload.steps, repeat: copy.repeat });
                            const { routine } = await copy.pending;
                            await request(planUrl(name), { action: 'update', expectedRevision: payload.expectedRevision,
                                routine: { name: routine.name, revision: routine.revision } });
                        } else {
                            if (payload.action === 'start' && (await request(planUrl(name))).plan)
                                throw Error('A plan appeared. Review it before making changes.');
                            await request(planUrl(name), payload);
                        }
                        selectedPlans.delete(name);
                        result.textContent = 'Saved';
                        saved++;
                    } catch (error) { result.textContent = error.message; }
                }
                syncSelection();
                save.hidden = true;
                status.textContent = saved + ' of ' + changes.length + ' saved.' + (saved < changes.length ? ' Reopen to review unsaved plans.' : '');
                dailyClose.disabled = false;
                void refreshFleet(true);
            };
        }
        mode.onchange = drawGroup;
        activity.onchange = chooseFinish;
        drawGroup();
    }

    function sessionActivity(accountName) {
        const body = dailyPanel('Activity');
        body.classList.add('activity-timeline');
        const query = node('input');
        query.type = 'search';
        query.placeholder = 'Search items, places or actions';
        const type = dailySelect([['','All actions'],['trade','Transfer'],['travel','Travel'],['items','Items'],['bank','Bank'],['gear','Gear'],['plan','Plan'],['other','Control']]);
        const outcome = dailySelect([['','All outcomes'], ...['running','waiting','queued','accepted','succeeded','failed','stopped','uncertain','unknown'].map(s => [s,s])]);
        const logs = new Map();
        const itemIds = new Map();
        body.setAttribute('aria-busy','true');
        const read = new AbortController();
        const metadataRequest = request('/bots/activity?view=command&itemMetadata=1', undefined, read.signal).catch(() => null);
        const requests = new Map();
        async function load() {
            const scope = filter.value;
            body.setAttribute('aria-busy','true');
            drawActivity();
            const metadata = await metadataRequest;
            if (read.signal.aborted) return;
            activityNames = metadata?.catalog?.names ?? activityNames;
            for (const [id, name] of Object.entries(activityNames)) {
                if (name) itemIds.set(name.toLowerCase(), Number(id));
            }
            const names = scope ? [scope] : cards.map(card => card.dataset.name);
            for (const name of names) if (!requests.has(name)) requests.set(name, readAccount(name));
            await Promise.all(names.map(name => requests.get(name)));
            if (!read.signal.aborted && scope === filter.value) {
                body.setAttribute('aria-busy','false');
                drawActivity();
            }
        }
        async function readAccount(name) {
            const data = await request('/bots/activity?view=diagnostics&bot=' + encodeURIComponent(name), undefined, read.signal).catch(() => null);
            if (read.signal.aborted) return;
            const latest = latestCommands.get(name);
            for (const trip of commandAttempts(data?.commandEvents || [], latest, [])) {
                // The runtime copies every step's events to all accounts reserved by a queue.
                // The prepared offer identifies the two participants for this specific step.
                const prepared = trip.entries.find(e => e.actor && /^Prepared trade for .+? · /.test(e.message));
                const recipient = prepared?.message.split(' · ')[0].slice('Prepared trade for '.length);
                const current = trip.id === latest?.id && !latest.sequence ? latest : undefined;
                const command = current?.command;
                const row = logs.get(trip.id);
                if (row?.exact) continue;
                const pair = recipient ? [prepared.actor, recipient] : command?.partner ?
                    (command.transfer?.reserve != null ? [command.partner, current.bot] : [current.bot, command.partner]) : null;
                const participants = pair || [...new Set([...(row?.names || []), name])];
                const label = current ? commandLabel(current.bot, current, true) : trip.title;
                logs.set(trip.id, {id:trip.id, names:participants, exact:!!pair,
                    kind:trip.first.action, status:trip.status, at:Date.parse(trip.first.at),
                    item:command?.items?.[0]?.item ?? command?.item,
                    label:label + ' · ' + trip.message, text:trip.text});
            }
        }
        const filter = dailySelect([['', 'All accounts'], ...cards.map(({ dataset: { name } }) => [name, name])]);
        const list = node('div');
        const log = node('div', '', 'event-log');
        if (accountName) filter.value = accountName;
        const tools = node('div', '', 'daily-flex');
        tools.append(planField('Search', query), planField('Type', type), planField('Outcome', outcome), planField('Account', filter),
            planButton('Clear filters', () => {
                query.value = type.value = outcome.value = filter.value = '';
                void load();
            }), planButton('Supplies', () => { daily.close(); itemDesk.open(deskSelected,'stock'); }),
            planButton('Audit runs', () => { daily.close(); openAudit(new URLSearchParams({ mode: 'runs', bot: filter.value })); }));
        const accounts = node('details');
        accounts.append(node('summary', 'Account controls'), list);
        body.append(tools, node('h3', cards.filter(c => c.dataset.planState === 'running' || c.querySelector('.card-task').dataset.managedRunning === 'true').length +
            ' of ' + cards.length + ' running'), log, accounts);
        function drawActivity() {
            list.replaceChildren();
            log.replaceChildren();
            for (const card of cards) {
                const name = card.dataset.name;
                if (filter.value && name !== filter.value) continue;
                if (query.value || outcome.value || type.value) continue;
                const line = node('div', '', 'daily-line');
                const detail = node('div');
                const record = latestCommands.get(name);
                detail.append(node('b', name + ' · ' + card.querySelector('.bot-status').textContent),
                    node('small', card.querySelector('.task-line, .reason, .last-activity strong')?.textContent));
                if (record) detail.append(node('small', commandLabel(name, record) + ' · ' + record.status));
                line.append(detail, planButton('Plan', () => { daily.close(); openPlan(name); }));
                if (commandIsActive(record)) line.append(planButton('Manage queue', () => { daily.close(); openActionEditor(name); }));
                if (card.querySelector('[data-history-bot]')) line.append(planButton('History', () => { daily.close(); openHistory(name); }));
                list.append(line);
            }
            const receipts = itemDesk.receipts();
            const receiptIds = new Set(receipts.map(r => r.id));
            const seen = new Set([...logs.keys(), ...receiptIds]);
            const rows = [...receipts, ...[...logs.values()].filter(r => !receiptIds.has(r.id)),
                ...sessionEvents.filter(r => !r.id || !seen.has(r.id))];
            for (const [name,record] of latestCommands) {
                if (!record || seen.has(record.id)) continue;
                seen.add(record.id);
                rows.push({names:[record.bot || name,record.command.partner].filter(Boolean), status:record.status,
                    kind:record.command.action, at:record.issuedAt, item:record.command.items?.[0]?.item ?? record.command.item,
                    label:commandLabel(name,record,true)});
            }
            const resolveNames = text => text.replace(/(?:item |× )(\d+)\b/gi, (all, id) => activityNames[id] ? (all.startsWith('×') ? '× ' : '') + activityNames[id] : all);
            for (const event of rows.sort((a,b) => b.at - a.at)) {
                const kind = ['trade','transfer'].includes(event.kind) ? 'trade' : ['travel','plan'].includes(event.kind) ? event.kind :
                    ['deposit','withdraw','visit-bank'].includes(event.kind) ? 'bank' :
                    ['equip','unequip'].includes(event.kind) ? 'gear' : ['eat','drop'].includes(event.kind) ? 'items' : 'other';
                const label = resolveNames(event.label);
                if (filter.value && !event.names.includes(filter.value) || type.value && type.value !== kind && !(type.value === 'items' && ['gear','bank'].includes(kind)) ||
                    outcome.value && outcome.value !== event.status || !resolveNames([label, ...event.names, event.text || ''].join(' '))
                        .toLowerCase().includes(query.value.trim().toLowerCase())) continue;
                const line = node('div', '', 'event-row');
                const participants = node('div', '', 'event-people');
                const name = event.names[0];
                for (const person of new Set(event.names)) {
                    if (participants.childNodes.length) participants.append(event.exact || !logs.has(event.id) ? ' → ' : ', ');
                    if (!cards.some(c => c.dataset.name === person)) { participants.append(person); continue; }
                    participants.append(planButton(person, () => {
                        daily.close();
                        search.value = '';
                        deskStatus = 'all';
                        deskCards = false;
                        detailView = 'plan';
                        selectTab(tabs[0]);
                        updateCards();
                        chooseBot(person);
                    }));
                }
                const category = node('span','','event-kind');
                const icon = {trade:'trade',travel:'travel',gear:'equipment',items:'inventory',bank:'bank',plan:'plan'}[kind] || 'audit';
                category.innerHTML = fleetActionIcon(icon);
                category.append({trade:'Transfer',travel:'Travel',gear:'Gear',items:'Items',bank:'Bank',plan:'Plan'}[kind] || 'Control');
                const details = node('div','','event-label');
                // Keep the complete log searchable, including repeated quantities in confirmations.
                const amounts = [...label.matchAll(/(\d[\d,]*) × (noted )?([^·;]+?)(?= to | from | ·|;|, \d[\d,]* × |[.]?$)/gi)];
                const first = amounts[0];
                const id = event.item ?? itemIds.get(first?.[3].trim().toLowerCase()) ??
                    /(?:item |× )(\d+)\b/i.exec(event.label)?.[1];
                if (id != null && Number.isSafeInteger(Number(id))) details.append(stepIcon({bankStockIds:[Number(id)]},true));
                const sameItem = first && amounts.every(m => m[0].replaceAll(',', '') === first[0].replaceAll(',', ''));
                if (sameItem && amounts.length <= 2 && (amounts.length === 1 || label.includes(' · '))) {
                    const copy = node('div');
                    const summary = label.replaceAll(first[0], '').replace(amounts.at(-1)[0], '')
                        .replace(/^(equip|unequip|trade|deposit|withdraw|eat|drop)\s*·\s*/i, '')
                        .replace(/ +/g, ' ').replace(/ ([.;])/g, '$1').replace(/^\s*· | ·\s*$/g, '').trim()
                        .replace(/^Trade to ([^·]+) · (?=(?:Delivered|Traded) to \1(?:[.;]|$))/i, '');
                    const quantity = Number(first[1].replaceAll(',', ''));
                    copy.append(node('strong', Number.isSafeInteger(quantity)
                        ? quantity.toLocaleString() + first[0].slice(first[1].length) : first[0]));
                    if (summary) copy.append(node('small', summary));
                    details.append(copy);
                } else details.append(label);
                const state = node('span',event.status,'event-outcome');
                state.dataset.result = event.status;
                line.append(node('small', event.at ? labelTime(event.at) : ''),category,participants,details,state);
                if (kind !== 'plan' && kind !== 'other') line.append(planButton('History', () => { daily.close(); openHistory(name); }));
                log.append(line);
            }
            if (log.querySelector('[data-art]')) itemDesk.paintItems(log);
            if (!log.childElementCount) log.textContent = body.getAttribute('aria-busy') === 'true' ? 'Reading recent commands…' : 'No matching activity.';
        }
        void load();
        query.oninput = type.onchange = outcome.onchange = drawActivity;
        let previous;
        refreshActivity = () => {
            const state = JSON.stringify([...latestCommands].map(([bot, record]) =>
                [bot, record?.id, record?.status, record?.message, record?.resuming, record?.stopping, record?.editRevision]));
            if (body.isConnected && daily.open && state !== previous) drawActivity();
            previous = state;
        };
        daily.addEventListener('close', () => { read.abort(); refreshActivity = undefined; }, { once: true });
        filter.onchange = load;
    }

    function keepPlanVisible(bot) {
        if (deskSelected === bot && view === 'fleet-panel' && !deskCards) deskStatus = 'all';
    }

    const resumingPlans = new Set();
    onButtonClick('#group-plan-open, #stock-open, #transfers-open, #session-open, [data-resume-plan]', async button => {
        await sessionReady;
        if (!signedIn) return openSignIn(button);
        if (button === groupOpen) return groupPlans();
        if (button.id === 'transfers-open') return itemDesk.open(deskSelected, 'trade', {fromCard:true});
        if (button.id === 'stock-open') return itemDesk.open(deskSelected, 'stock');
        if (button.id === 'session-open') return sessionActivity();
        const bot = button.dataset.resumePlan;
        if (button.disabled || resumingPlans.has(bot)) return;
        resumingPlans.add(bot);
        const controls = [...document.querySelectorAll('[data-resume-plan]')].filter(el => el.dataset.resumePlan === bot);
        controls.forEach(el => el.disabled = true);
        try {
            await request(planUrl(bot), { action: 'resume' });
            keepPlanVisible(bot);
            await refreshFleet(true);
        } catch (error) {
            refreshStatus.hidden = false;
            refreshStatus.textContent = error.message;
        } finally {
            resumingPlans.delete(bot);
            controls.forEach(el => el.disabled = false);
        }
    });

    installFleet();
})();

function arenaMonitor(dialog) {
    const panel = document.createElement('section');
    panel.className = 'monitor-panel';
    panel.setAttribute('aria-label', 'PvP arena');
    panel.innerHTML = `<div class="monitor-panel-header" style="align-items:center;flex-wrap:wrap;gap:10px">
        <h3>Private PvP arena</h3><strong role="status">Checking…</strong>
        <span style="margin-inline-end:auto">BIS guest · Melee or tribrid · Safety 50</span>
        <button type="button" data-play hidden>Play PvP ↗</button>
        <button type="button" data-stop hidden>Stop private arena</button>
    </div><div class="monitor-panel-header" style="align-items:center;flex-wrap:wrap;gap:10px">
        <h3>Public PvP</h3><strong data-public-status role="status">Checking…</strong>
        <a href="/pvp" target="_blank" rel="noopener" hidden style="margin-inline-end:auto">Open /pvp ↗</a>
        <button type="button" data-public-toggle disabled>Checking…</button>
    </div><div style="padding:0 13px 11px">
        <div class="monitor-panel-header" style="padding:0 0 8px">
            <span data-public-online>Checking online count…</span>
            <a href="/bots/activity?view=pvp&amp;op=history" target="_blank" rel="noopener">Fight history ↗</a>
        </div>
        <div data-public-guests class="monitor-table" style="margin:0" hidden>
            <table style="min-width:720px;table-layout:auto" aria-label="Public PvP guest sessions">
                <thead><tr><th>Guest</th><th>IP address</th><th>Session / last active</th><th>Opponent</th><th>Fight</th><th>Score / recording</th></tr></thead>
                <tbody></tbody>
            </table>
        </div>
    </div>`;
    dialog.querySelector('.monitor-aws').before(panel);
    const status = panel.querySelector('strong');
    const play = panel.querySelector('[data-play]');
    const stop = panel.querySelector('[data-stop]');
    const publicStatus = panel.querySelector('[data-public-status]');
    const publicToggle = panel.querySelector('[data-public-toggle]');
    const publicLink = panel.querySelector('a[href="/pvp"]');
    const publicCount = panel.querySelector('[data-public-online]');
    const guestTable = panel.querySelector('[data-public-guests]');
    const guestBody = guestTable.querySelector('tbody');
    function elapsed(ms) {
        if (!Number.isFinite(ms)) return '—';
        const seconds = Math.max(0, Math.floor(ms / 1000));
        return seconds >= 60 ? Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's' : seconds + 's';
    }
    function renderGuests(data) {
        if (!Number.isSafeInteger(data.online) || !Array.isArray(data.guests)) {
            publicCount.textContent = 'Online count unavailable';
            guestBody.replaceChildren();
            guestTable.hidden = true;
            return;
        }
        publicCount.textContent = data.online.toLocaleString('en-US') + ' online';
        const rows = data.guests.map(guest => {
            const row = document.createElement('tr');
            const fight = guest.fight;
            const score = fight?.score;
            const cell = (primary, secondary) => {
                const td = document.createElement('td');
                td.textContent = primary ?? '—';
                if (secondary) {
                    const small = document.createElement('span');
                    small.className = 'monitor-stat';
                    small.textContent = secondary;
                    td.append(small);
                }
                row.append(td);
            };
            cell('Guest ' + guest.guest);
            cell(guest.ip || 'Unavailable');
            cell(elapsed(guest.ageMs), elapsed(guest.idleMs) + ' ago');
            cell(fight?.model || fight?.opponent || 'Connecting…', fight?.opponent && fight?.opponent !== fight?.model ? fight.opponent : '');
            const state = fight?.phase === 'done' ? fight.outcome || 'Completed' : fight?.phase;
            const settings = fight ? [fight.mode, fight.level !== null ? 'Level ' + fight.level : '', fight.safety !== null ? 'Safety ' + fight.safety : '',
                fight.ticks !== null ? fight.ticks + ' ticks' : ''].filter(Boolean).join(' · ') : '';
            cell(state ? state.charAt(0).toUpperCase() + state.slice(1) : 'Starting', settings);
            cell(score && score.wins !== null ? [score.wins, score.losses, score.escapes, score.draws].map(v => v ?? '—').join(' / ') + ' W/L/E/D' : '—', fight?.recording || '');
            return row;
        });
        guestBody.replaceChildren(...rows);
        guestTable.hidden = rows.length === 0;
    }
    let publicEnabled;
    const endpoint = '/bots/activity?view=pvp';
    let timer, busy = false, publicBusy = false;
    async function refreshPublic(action) {
        if (publicBusy || !dialog.open) return;
        publicBusy = true;
        publicToggle.disabled = true;
        try {
            const response = await fetch(endpoint + '&op=' + (action || 'public-status'), {
                cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(10000),
                ...(action && {method: 'POST', headers: {'X-Fleet-Action': 'pvp'}}),
            });
            const data = await response.json();
            if (!response.ok) throw Error(data.error || 'Public Arena unavailable');
            publicEnabled = data.enabled;
            publicStatus.textContent = publicEnabled ? 'On' : 'Off';
            publicToggle.textContent = publicEnabled ? 'Turn public PvP off' : 'Turn public PvP on';
            publicLink.hidden = !publicEnabled;
            renderGuests(data);
        } catch (error) {
            publicStatus.textContent = error.message;
            publicEnabled = undefined;
            publicToggle.textContent = 'Checking…';
            publicLink.hidden = true;
            renderGuests({});
        } finally {
            publicBusy = false;
            publicToggle.disabled = publicEnabled === undefined;
        }
    }
    publicToggle.onclick = () => refreshPublic(publicEnabled ? 'public-disable' : 'public-enable');
    async function refresh(action) {
        if (busy || !dialog.open) return;
        busy = true;
        void refreshPublic();
        clearTimeout(timer);
        stop.disabled = true;
        let delay = 8000;
        try {
            const response = await fetch(endpoint + (action ? '&op=' + action : ''), {
                cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(10000),
                ...(action && { method: 'POST', headers: { 'X-Fleet-Action': 'pvp' } }),
            });
            const data = await response.json();
            if (!response.ok) throw Error(data.error || 'Arena unavailable');
            status.textContent = data.error || data.state;
            play.hidden = data.state === 'Stopping';
            if (data.state === 'Stopped' || data.state === 'Stopping') tab = null;
            stop.hidden = !['Running', 'Starting'].includes(data.state);
            if (['Starting', 'Stopping'].includes(data.state)) delay = 1000;
        } catch (error) {
            status.textContent = error.message;
        } finally {
            busy = false;
            stop.disabled = false;
            if (dialog.open) timer = setTimeout(() => refresh(), delay);
        }
    }

    stop.onclick = () => refresh('stop');
    let tab;
    play.onclick = async () => {
        if (tab && !tab.closed) return tab.focus();
        const game = window.open('about:blank', '_blank');
        if (!game) {
            status.textContent = 'Allow pop-ups to open PvP.';
            return;
        }
        tab = game;
        game.opener = null;
        game.document.title = 'PvP arena';
        const body = game.document.body;
        body.style.cssText = 'background:#101519;color:#e9b96e;font:22px system-ui;display:grid;place-items:center;height:95vh';
        body.textContent = 'Starting PvP arena…';
        try {
            for (let attempt = 0; attempt < 90 && !game.closed; attempt++) {
                const response = await fetch(endpoint + (attempt ? '&op=status' : '&op=start'), {
                    cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(10000),
                    ...(!attempt && { method: 'POST', headers: { 'X-Fleet-Action': 'pvp' } }),
                });
                const data = await response.json();
                if (!response.ok || data.state === 'Stopped' || data.state === 'Stopping')
                    throw Error(data.error || 'Arena unavailable');
                if (data.state === 'Running') {
                    if (!game.closed) game.location.replace(endpoint + '&op=play');
                    return;
                }
                await new Promise(resolve => setTimeout(resolve, 500));
            }
            if (!game.closed) throw Error('Arena startup timed out. Close this tab and try again.');
        } catch (error) {
            body.textContent = error.message;
            status.textContent = error.message;
            tab = null;
        } finally {
            refresh();
        }
    };
    dialog.addEventListener('close', () => clearTimeout(timer));
    return () => refresh();
}
