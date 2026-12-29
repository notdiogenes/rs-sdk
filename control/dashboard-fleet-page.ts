import { magicTrainingRules } from '../sdk/magic-training';
import { fleetSkills } from './dashboard-fleet-stats';
import { fleetActionIcon, fleetSkillIcon, type FleetActionIcon } from './dashboard-fleet-icons';
import { pickpocketActiveLabels, pickpocketResting } from './dashboard-pickpocket-activity';
import { questHiscore, type QuestColumn } from './dashboard-quests';
import { activity, activityIds } from './dashboard-task-catalog';
import { miningLocations } from './mining-routes';
import { maxTileCoordinate, travelBankPresets } from './bank-locations';
import type { Bot, ControlActivity, Snapshot } from './public-status';
import type { LastActivity } from './dashboard-last-activity';

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const groups = { attention: 'Needs attention', active: 'Running', idle: 'Idle', offline: 'Offline' } as const;
const recentActivityMs = 2 * 60_000;
const activePickpocketActivity = new Set<string>(Object.values(pickpocketActiveLabels));
const bankTravelLabels = new Set<string>([
    pickpocketActiveLabels.bank, pickpocketActiveLabels.deposit, pickpocketActiveLabels.walkToDraynor, pickpocketActiveLabels.walkToArdougne,
]);
const legacyRecoveryLabel = /^(?:Recovering HP · resumes at |Recovering to |Waiting to recover to )\d+ HP$/;
const passivePickpocketActivity = (label: string) =>
    label === pickpocketResting || label === 'Waiting to retry banking' || legacyRecoveryLabel.test(label);
const describeActivity = (label: string) => legacyRecoveryLabel.test(label) ? pickpocketResting : label;
const waitingForDetails = 'Waiting for activity details';
const taskActivityFallbacks = new Map<string, string>();
for (const id of activityIds) {
    const { category, label } = activity(id);
    taskActivityFallbacks.set(label, category === 'Fishing' ? 'Waiting for fishing activity details'
        : category === 'Runecraft' ? 'Waiting for runecrafting activity details' : waitingForDetails);
}
// Row order from the game's stats tab. Runecraft and Slayer share the last row with the total.
const skillTabOrder = [
    'Attack', 'Hitpoints', 'Mining',
    'Strength', 'Agility', 'Smithing',
    'Defence', 'Herblore', 'Fishing',
    'Ranged', 'Thieving', 'Cooking',
    'Prayer', 'Crafting', 'Firemaking',
    'Magic', 'Fletching', 'Woodcutting',
    'Runecraft', 'Slayer',
] satisfies (typeof fleetSkills[number][0])[];
type Group = keyof typeof groups;
const displayTimeZone = 'America/New_York';
const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: displayTimeZone, hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
});
const activityClock = new Intl.DateTimeFormat('en-US', {
    timeZone: displayTimeZone, month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

function classify(bot: Bot, managed: ControlActivity | undefined, now: number,
    reportedActivity?: LastActivity): { category: Group; reason: string } {
    if (bot.controlMode === 'agent') return { category: 'offline', reason: 'Agent control' };
    if (bot.manualControl) return { category: 'offline', reason: 'Manual control' };
    if (managed?.failed) return { category: 'attention', reason: bot.activity };
    if (bot.status === 'Unknown') return { category: 'attention', reason: 'Game state is unavailable' };
    if (managed?.transitioning) return { category: 'idle', reason: bot.activity };
    if (bot.status === 'Offline') return managed?.running
        ? { category: 'attention', reason: 'Activity running while the bot is offline' }
        : { category: 'offline', reason: 'Logged out' };
    const lastEffect = bot.lastActivity ? Date.parse(bot.lastActivity.at) : 0;
    const recentEffect = now - lastEffect < recentActivityMs;
    if (managed?.running && reportedActivity) {
        const { at, reason } = reportedActivity;
        const reportedAt = Date.parse(at);
        const recentReport = now - reportedAt < recentActivityMs;
        const stillWalkingToBank = bankTravelLabels.has(reason) &&
            recentEffect && lastEffect >= reportedAt && bot.lastActivity?.reason.split(' · ').includes('Moved');
        if ((recentReport || stillWalkingToBank) && activePickpocketActivity.has(reason)) return { category: 'active', reason };
        if (recentReport && passivePickpocketActivity(reason)) return { category: 'idle', reason };
    }
    if (managed?.waiting) return { category: 'idle', reason: managed.waiting };
    if (bot.inCombat || recentEffect) {
        return { category: 'active', reason: bot.inCombat ? 'In combat' : 'Recent game activity' };
    }
    if (!managed?.running) return { category: 'idle', reason: 'No recent activity' };
    const startedAt = managed.startedAt ? Date.parse(managed.startedAt) : now;
    if (now - Math.max(startedAt, lastEffect) > 5 * 60_000) {
        return { category: 'attention', reason: 'No game activity observed in 5 minutes' };
    }
    return { category: 'idle', reason: 'Waiting for game activity' };
}

function timeAgo(now: number, value?: number) {
    if (value === undefined || !Number.isFinite(value)) return '—';
    const seconds = Math.max(0, Math.floor((now - value) / 1000));
    if (seconds < 5) return 'Now';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

function elapsedTime(now: number, startedAt?: string) {
    const seconds = Math.max(0, Math.floor((now - Date.parse(startedAt ?? '')) / 1000));
    if (!Number.isFinite(seconds)) return '—';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        const remaining = minutes % 60;
        return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
    }
    const days = Math.floor(hours / 24);
    const remaining = hours % 24;
    return remaining ? `${days}d ${remaining}h` : `${days}d`;
}

function fact(label: string, value: string, className = '') {
    return `<div><dt>${label}</dt><dd class="${className}">${escape(value)}</dd></div>`;
}

function cardAction(label: string, icon: FleetActionIcon, attributes: string) {
    const short = { 'View skill stats': 'Skills',
        'Diagnostics and audit history': 'Diagnostics', 'Runtime group': 'Runtime', 'Command history': 'Command history',
        'View plan': 'Plan', 'Plan activities': 'Plan', 'Manual control': 'Manual', 'Agent control': 'Agent' } as Record<string, string>;
    return `<button type="button" class="card-action" ${attributes} aria-label="${escape(label)}" title="${escape(label)}">${fleetActionIcon(icon)}<span>${escape(short[label] ?? label)}</span></button>`;
}

function positionFor(bot: Bot) {
    const raw = bot.location ?? bot.worldLocation ?? '';
    const match = /^X\s*(\d+),\s*Z\s*(\d+).*?(?:Plane|Floor)\s*([0-3])\b/i.exec(raw);
    return match ? { x: Number(match[1]), z: Number(match[2]), level: Number(match[3]) } : null;
}

function card(bot: Bot, category: Group, reason: string, managed: ControlActivity | undefined, now: number,
    reportedActivity: LastActivity | undefined, supportsManualControl: boolean, supportsAgentControl: boolean, supportsTemporaryCommands: boolean) {
    const name = escape(bot.name);
    const mode = bot.controlMode ?? (bot.manualControl ? 'manual' : 'managed');
    const returnToVps = bot.clientLocation !== 'VPS';
    const handoff = bot.browserProblem ?? (bot.clientLocation === 'Browser' ? undefined : bot.clientLocation);
    const clientAction = returnToVps ? (handoff ? handoff + ' · ' : '') + 'Return to VPS' : 'Browser';
    const waiting = category === 'idle' && (managed?.waiting === reason || passivePickpocketActivity(reason));
    let currentActivity: string | undefined;
    if (waiting) {
        currentActivity = reportedActivity && !activePickpocketActivity.has(reportedActivity.reason) ? reportedActivity.reason : reason;
        currentActivity = describeActivity(currentActivity);
    } else if (mode === 'managed' && bot.status === 'Online' && managed?.running) {
        if (managed.transitioning) {
            const label = managed.label ?? bot.activity;
            currentActivity = /^(Starting|Stopping) /.test(label) ? label : `Starting activity - ${label}`;
        } else if (category === 'active' && reportedActivity?.reason === reason && activePickpocketActivity.has(reason)) {
            currentActivity = reason;
        } else if (!reportedActivity) {
            currentActivity = taskActivityFallbacks.get(bot.activity)
                ?? (/^Training Hitpoints(?: to \d+)?$/.test(bot.activity) ? waitingForDetails : undefined);
        }
    }
    // Preserve the timestamp in diagnostics. Only a fresh report from the
    // active run may override the inspector's generic provider label.
    const livePhase = managed?.running && mode === 'managed' && bot.status === 'Online' &&
        reportedActivity && now - Date.parse(reportedActivity.at) < recentActivityMs;
    const last = currentActivity ? undefined : reportedActivity ?? bot.lastActivity;
    const timestamp = last ? `<time datetime="${escape(last.at)}">${activityClock.format(new Date(last.at))}</time>` : '';
    const activityDetail = currentActivity ?? (last && describeActivity(last.reason).split(' · ').map(signal => {
        if (signal !== 'Moved') return signal;
        return bot.location ? `Moved to ${bot.location}` : 'Position changed';
    }).join(' · ')) ?? 'No activity observed';
    const watch = bot.worldPresence === 'Online' || mode === 'managed' && bot.status === 'Online'
        ? `<a class="card-action" href="https://maxbittker.github.io/rs-world/?follow=${encodeURIComponent(bot.name)}" target="_blank" rel="noopener"
            aria-label="Watch live" title="Watch live in a new tab">${fleetActionIcon('watch')}<span>Watch live</span></a>` : '';
    const pausePlan = bot.plan?.status === 'running';
    const canResume = mode === 'managed' && !managed?.running && (bot.plan?.status === 'paused' || bot.plan?.status === 'blocked');
    const routineName = mode === 'managed' && pausePlan ? bot.plan?.routineName : undefined;
    const taskTitle = canResume && bot.plan?.status === 'paused' ? 'Paused · ' + (bot.plan.label ?? 'Saved plan') : routineName ?? (bot.activity === '—' ? '' : bot.activity);
    const activityButton = mode === 'managed' && managed?.running
        ? cardAction(pausePlan ? 'Pause plan' : 'Stop activity', pausePlan ? 'pause' : 'stop', `data-bot="${name}" data-action="${pausePlan ? 'pause' : 'stop'}"`)
        : canResume ? cardAction('Resume plan', 'resume', `data-resume-plan="${name}"`) : '';
    const planButton = cardAction(bot.plan ? 'View plan' : 'Plan activities', 'plan', `data-plan-bot="${name}"`);
    const manualButton = supportsManualControl ? cardAction(mode === 'manual' ? 'Return control' : 'Take over', 'manual',
        `data-manual-bot="${name}" aria-pressed="${mode === 'manual'}"`) : '';
    const agentButton = supportsAgentControl ? cardAction('Agent control', 'agent',
        `data-agent-bot="${name}" aria-pressed="${mode === 'agent'}"`) : '';
    const agentActivity = mode === 'agent' ? cardAction('Agent activity', 'plan',
        `data-agent-activity="${name}" aria-haspopup="dialog" aria-controls="agent-activity-dialog"`) : '';
    const showReason = category === 'attention' && reason !== (routineName ?? bot.activity);
    return `<article class="bot" data-bot-row data-name="${name}" data-status="${category}" data-control-mode="${mode}" data-plan-state="${bot.plan?.status ?? ''}" data-client="${escape(bot.clientLocation || bot.status)}" data-connection="${escape(bot.status)}">
    <div class="bot-header">
      <div class="bot-identity"><h3>${name}</h3><span class="badge bot-status ${category}" title="${escape(describeActivity(reason))}">${mode === 'agent' ? 'Agent control' : mode === 'manual' ? 'Manual control' : groups[category]}</span></div>
      <span class="desk-connection"></span><span class="quest-count" data-card-levels hidden></span></div>
    <div class="card-links" role="group" aria-label="Account views">
        ${planButton}
        ${cardAction('Backpack', 'inventory', `data-inventory="${name}" aria-haspopup="dialog" aria-controls="item-desk"`)}
        ${cardAction('Bank', 'bank', `data-bank="${name}" aria-haspopup="dialog" aria-controls="item-desk"`)}
        ${cardAction('Equipment', 'equipment', `data-equipment="${name}" aria-haspopup="dialog" aria-controls="item-desk"`)}
        ${cardAction('View skill stats', 'skills', `data-skill-stats="${name}" aria-haspopup="dialog"`)}
    </div>
    <div class="card-task" data-managed-running="${!!managed?.running}">
      ${taskTitle ? `<p class="task-line" data-activity>${escape(taskTitle)}</p>` : ''}
      ${showReason ? `<p class="reason">${escape(reason)}</p>` : ''}
    </div>
    <div class="card-goals"></div>
    <div class="last-activity"${livePhase ? ' data-live-phase' : ''}>
      <span>${currentActivity ? 'Current activity' : 'Last activity'}</span>${timestamp}<strong>${escape(activityDetail)}</strong>
    </div>
    ${supportsTemporaryCommands ? `<button type="button" class="command-card-status" data-command-monitor="${name}" aria-haspopup="dialog" aria-controls="action-editor" hidden>
      <span data-command-label></span><strong data-command-state></strong><span data-command-detail></span>
    </button>` : ''}
    <button type="button" class="desk-map" data-locate="${name}" aria-label="Locate ${name} on fleet map" hidden><canvas width="720" height="228" aria-hidden="true"></canvas>
        <span class="mini-place"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 18S4 11 4 7a6 6 0 1 1 12 0c0 4-6 11-6 11Z"/><circle cx="10" cy="7" r="2"/></svg><span></span></span><span class="mini-open" aria-hidden="true">↗</span></button>
    <section class="desk-inspector" hidden></section>
    <dl class="facts">
      ${fact('Heartbeat', timeAgo(now, bot.heartbeat))}
      ${fact('Elapsed', elapsedTime(now, managed?.startedAt), 'elapsed-value')}
      ${fact('Last Action', timeAgo(now, bot.lastActivity ? Date.parse(bot.lastActivity.at) : undefined))}
      ${fact('Client', bot.clientLocation && bot.status === 'Online' ? bot.clientLocation : bot.status, 'status-' + bot.status.toLowerCase())}
      ${bot.worldPresence ? fact('In game', bot.worldPresence, 'status-' + bot.worldPresence.toLowerCase()) : ''}
    </dl>
    <div class="location-line"><button type="button" data-show-position="${name}" disabled>
        <strong>${escape(bot.location ?? bot.worldLocation ?? 'Location unavailable')}</strong><span></span></button>
        <small data-card-xp hidden></small></div>
    <div class="desk-journey" hidden></div>
    <div class="skills" data-card-skills role="group" aria-label="Combat skills" hidden>
      ${fleetSkills.slice(0, 7).map(([skill]) => `<span class="skill-badge" data-card-skill="${escape(skill)}" hidden>
        ${fleetSkillIcon(skill)}<span class="visually-hidden">${escape(skill)} </span><span data-skill-level></span>
      </span>`).join('')}
    </div>
    <div class="card-footer">
      ${activityButton ? `<div class="card-actions card-primary-actions">${activityButton}</div>` : ''}
      <div class="card-actions">
        ${supportsTemporaryCommands && mode === 'managed' ? cardAction('Travel', 'travel', `data-travel-bot="${name}" aria-haspopup="dialog"`) : ''}
        ${supportsTemporaryCommands && mode === 'managed' ? cardAction('Trade', 'trade',
            `data-command-bot="${name}" aria-haspopup="dialog" aria-controls="item-desk"`) : ''}
      </div>
    </div>
    <div class="card-tools">
      <details class="card-controls">
        <summary>Client &amp; diagnostics <span>${mode}</span><small class="client-caption"></small></summary>
        <div class="mode-actions">
          <button type="button" data-view-events>Fleet activity</button>
          ${supportsTemporaryCommands ? cardAction('Command history', 'audit', `data-history-bot="${name}" aria-haspopup="dialog"`) : ''}
          ${cardAction('Diagnostics and audit history', 'audit', `data-audit-bot="${name}" aria-haspopup="dialog" aria-controls="audit-dialog"`)}
          <div data-client-switch>${mode === 'managed' && bot.clientLocation ? `<button type="button" data-open-game="${name}" data-return="${returnToVps}">${escape(clientAction)}</button>` : ''}</div>
          ${cardAction('Runtime group', 'runtime', `data-runtime-bot="${name}" aria-haspopup="dialog" aria-controls="runtime-dialog"`)}
          ${manualButton}
          ${agentButton}
          ${agentActivity}
        </div>
        <div class="health-readings"></div>
      </details>
      <div class="card-shortcuts">
          ${supportsTemporaryCommands && mode !== 'agent' ? cardAction('Deliver to', 'inventory', `data-deliver="${name}" aria-haspopup="dialog"`) : ''}
          ${watch}
      </div>
    </div>
    </article>`;
}

type Page = { nonce: string; revision?: string; data?: Snapshot; taskActivity?: ReadonlyMap<string, LastActivity>;
    questCatalog: QuestColumn[]; fleetStyle: string; controls: string; refreshSeconds: number; displayTimeZone: string };

export function fleetPage({ nonce, revision = '', data, taskActivity, questCatalog, fleetStyle, controls, refreshSeconds, displayTimeZone }: Page) {
    const now = data ? Date.parse(data.checkedAt) : Date.now();
    const roster = (data?.bots ?? []).map(bot => {
        const managed = bot.control;
        const reportedActivity = taskActivity?.get(bot.name);
        return { bot, managed, reportedActivity, ...classify(bot, managed, now, reportedActivity) };
    });
    const counts = { attention: 0, active: 0, idle: 0, offline: 0 };
    for (const { category } of roster) counts[category]++;
    const online = roster.filter(({ bot }) => bot.status === 'Online' && !bot.manualControl && bot.controlMode !== 'agent').length;
    const metric = (label: string, value: number | string, detail: string, className = '', attributes = '') =>
        `<div class="metric"><span>${label}</span><strong class="${className}" ${attributes}>${value}</strong><small>${detail}</small></div>`;
    const tab = (id: string, label: string) => `<button type="button" id="${id}-tab" role="tab"
        aria-controls="${id}-panel" aria-selected="${id === 'fleet'}"${id === 'fleet' ? '' : ' tabindex="-1"'}>${label}</button>`;
    const sections = Object.entries(groups).map(([id, label]) => {
        const members = roster.filter(({ category }) => category === id);
        if (!members.length) return '';
        return `<section class="group" data-group="${id}"><div class="group-title">
          <h2 class="${id}">${label}</h2><span class="count">${members.length}</span>
          ${id === 'attention' ? '<small>Review activity and connection status</small>' : ''}
          </div><div class="grid">${members.map(({ bot, category, reason, managed, reportedActivity }) =>
            card(bot, category, reason, managed, now, reportedActivity, data?.supportsManualControl === true,
                data?.supportsAgentControl === true, data?.supportsTemporaryCommands === true)).join('')}</div></section>`;
    }).join('');
    const rowList = roster.map(({ bot, category, managed, reportedActivity, reason }) => ({
        name: bot.name, category, position: positionFor(bot), rawLocation: bot.location ?? bot.worldLocation,
        walkingTo: managed?.running && reportedActivity && (category === 'active' || category === 'idle') &&
            (now - Date.parse(reportedActivity.at) < recentActivityMs || reason === reportedActivity.reason)
            ? /^(?:Walking|Travelling|Traveling) to (.+?)(?: to bank loot)?$/.exec(reportedActivity.reason)?.[1] : undefined,
        hiscore: questHiscore(bot.name), hasPlan: !!bot.plan?.length,
    }));
    // Bot names and skill names are allowlisted without markup characters.
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fleet desk</title>
<style>${fleetStyle}</style>
</head>
<body>
<header>
  <div class="brand"><svg width="31" height="33" viewBox="0 0 32 34" aria-hidden="true"><path fill="#edc485" d="M2 2h28v22L16 33 2 24z"/><path fill="#152220" d="m16 5 4 9 7 3-7 2-4 9-4-9-7-2 7-3z"/><path fill="#f7deae" d="m16 12 3 5-3 4-3-4z"/></svg><strong>Fleet Desk</strong><div class="snapshot">
    <output id="planner-status" role="status"${data?.plannerStatus ? '' : ' hidden'}>${escape(data?.plannerStatus ?? '')}</output>
    <p>${counts.active} running, ${counts.attention} need attention, ${counts.offline} offline</p>
    ${data ? `<small title="Latest fleet snapshot">${online} of ${roster.length} online · <time datetime="${data.checkedAt}">${clock.format(new Date(now))}</time></small>` : ''}
  </div></div>
  <div class="toolbar">
    <nav role="tablist" aria-label="Dashboard views">${tab('fleet', 'Fleet')}${tab('stats', 'Stats')}${tab('quests', 'Quests')}</nav>
    <button type="button" id="stock-open" aria-haspopup="dialog" aria-controls="item-desk">${fleetActionIcon('inventory')}Fleet stock</button>
    <button type="button" id="transfers-open" aria-haspopup="dialog" aria-controls="item-desk">${fleetActionIcon('trade')}Transfers<span id="draft-count" hidden></span></button>
    <button type="button" id="fleet-map-open" aria-haspopup="dialog" aria-controls="travel-map"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/></svg>Fleet map</button>
    <button type="button" id="commands-open" aria-haspopup="dialog" aria-controls="item-desk">Command tray</button>
    <button type="button" id="new-bot">New bot</button>
    <button type="button" id="updates-open" aria-haspopup="dialog" aria-controls="updates-dialog">Updates <span id="updates-count" hidden></span></button>
    <details id="desk-tools"><summary>Tools</summary><div>
    <button type="button" id="monitor-open" aria-haspopup="dialog">Monitor</button>
    <button type="button" id="banks">Check banks</button>
    <button type="button" id="audit-open" aria-haspopup="dialog" aria-controls="audit-dialog">Audit history</button>
    <button type="button" id="dashboard-account">Sign in</button>
    </div></details>
    <button type="button" id="refresh" aria-keyshortcuts="Control+R">Refresh</button>
    <button type="button" id="auto" aria-pressed="true">Auto</button>
    <small id="fleet-refresh-status" role="status" hidden></small>
  </div>
</header>
<main>
  <div class="desk-heading">
    <h1 id="desk-title">Fleet</h1><span id="desk-totals"></span>
    <input id="search" type="search" aria-label="Search accounts" placeholder="Find a bot, task or place" autocomplete="off" aria-keyshortcuts="/">
    <button type="button" id="group-plan-open" aria-haspopup="dialog">Group plan</button>
    <button type="button" id="session-open" aria-haspopup="dialog" title="Activity" aria-label="Activity"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="8"/><path d="M10 5v5l4 2"/></svg></button>
    <button type="button" id="desk-layout" aria-pressed="false">Cards</button>
    <select id="skill-preset" aria-label="Skills to compare" hidden><option value="all">All skills</option>
      <option value="combat">Combat</option><option value="gathering">Gathering</option><option value="artisan">Production</option><option value="other">Other skills</option></select>
    <input id="quest-search" type="search" aria-label="Search quests" placeholder="Find a quest" hidden>
    <select id="quest-scope" aria-label="Quest progress view" hidden><option value="">All accounts</option></select>
  </div>
  <div class="summary" aria-label="Fleet summary">
    <div id="card-search" hidden></div>
    ${metric(groups.active, counts.active, 'Recent game activity', 'active')}
    ${metric('Online', online, `of ${roster.length} accounts`, 'swarm')}
    ${metric('Needs attention', counts.attention, 'Check game state or activity', 'attention')}
    ${metric('Idle', counts.idle, 'Waiting or no recent activity', 'paused')}
    ${metric('Quest points', '—', 'Game snapshots or hiscores', 'points', 'id="quest-total"')}
  </div>
  <div id="desk-fleet">
    <div id="desk-list" hidden>
      <div class="desk-filters" role="group" aria-label="Filter fleet">
        <button type="button" data-status-filter="all" aria-pressed="true">All <b></b></button>
        ${Object.entries({active:'Running', paused:'Paused', idle:'Available', busy:'Busy', attention:'Attention', offline:'Offline', control:'Controlled'}).map(([id, label]) => `<button type="button" data-status-filter="${id}" aria-pressed="false">${label} <b></b></button>`).join('')}
        <select id="desk-order" aria-label="Order roster"><option value="status">By status</option><option value="name">By name</option><option value="location">Group by location</option></select>
      </div>
      <div class="desk-columns"><input id="select-visible" type="checkbox" aria-label="Select visible bots"><span>Account</span><span>Activity</span><span>Progress</span><span>Location</span></div>
      <div id="desk-rows" aria-label="Select a bot" role="group"></div>
      <div class="desk-presets"><span id="visible-count"></span>
        <button type="button" data-team="miners">Select miners</button>
        <button type="button" data-team="fishers">Select fishers</button>
        <button type="button" data-team="all">Select visible</button>
      </div>
      <div id="selection-tools" class="daily-flex" hidden>
        <span id="selection-count" aria-live="polite"></span>
        <span id="selected-names"></span><button type="button" data-team="clear">Clear</button>
        <button type="button" data-team="plan">Plan</button>
        <button type="button" data-team="pause">Pause</button>
        <button type="button" data-team="resume">Resume</button>
        <button type="button" data-team="travel">Travel</button>
        <button type="button" data-team="banking">Bank</button>
        <button type="button" data-team="bank">Visit bank</button>
        <button type="button" data-team="stock">Compare stock</button>
        <button type="button" data-team="compare">Compare skills</button>
        <button type="button" data-team="2">Collect</button>
      </div>
      <p class="empty" id="desk-empty" hidden></p>
      <button type="button" id="reset-filters" hidden>Clear filters</button>
    </div>
    <div id="desk-detail">
    <button type="button" id="desk-back" hidden>← All bots</button>
    <div id="fleet-panel" role="tabpanel" aria-labelledby="fleet-tab">
    ${sections}<p class="empty" id="fleet-empty"${sections ? ' hidden' : ''}>${!data
        ? 'Bot status is temporarily unavailable.' : roster.length ? 'No bots match your filters.' : 'No bots configured.'}</p>
  </div>
    </div>
  </div>
  <div id="stats-panel" role="tabpanel" aria-labelledby="stats-tab" hidden></div>
  <div id="quests-panel" role="tabpanel" aria-labelledby="quests-tab" hidden></div>
</main>
<dialog id="runtime-dialog" aria-labelledby="runtime-title"><div class="dialog-body">
  <div class="dialog-header"><h2 id="runtime-title">Runtime group</h2><button type="button" id="runtime-close" autofocus>Close</button></div>
  <form id="runtime-assignment">
    <label for="runtime-group">Group</label>
    <select id="runtime-group" aria-describedby="runtime-sharing" disabled><option value="">Dedicated</option></select>
    <p id="runtime-sharing" class="muted"></p>
    <p id="runtime-pending" hidden></p>
    <div id="runtime-assignment-timing" hidden>
      <label class="runtime-check"><input type="checkbox" id="runtime-assignment-safe" checked aria-describedby="runtime-assignment-help">Wait for a safe checkpoint</label>
      <p id="runtime-assignment-help" class="muted"></p>
    </div>
    <p id="runtime-assignment-compatibility" class="muted" hidden>Assignments apply on the next activity launch. Restart the Fleet Desk worker from Updates to apply an assignment to a running task.</p>
    <div class="runtime-actions">
      <div class="runtime-group-actions">
        <button type="button" id="runtime-new" aria-controls="runtime-creation" aria-expanded="false" disabled>New group</button>
        <button type="button" id="runtime-edit" aria-controls="runtime-creation" aria-expanded="false" hidden>Edit group</button>
      </div>
      <button type="submit" id="runtime-save" disabled>Save assignment</button>
    </div>
  </form>
  <form id="runtime-creation" hidden>
    <label>Group name<input id="runtime-name" required maxlength="40" autocomplete="off"></label>
    <label hidden>Lite client<select id="runtime-backend"><option value="bun">Bun</option><option value="rust">Rust (experimental)</option></select></label>
    <label>Sharing mode<select id="runtime-mode">
      <option value="client">Share Lite clients</option>
      <option value="client-and-task">Share Lite clients and SDK tasks</option>
    </select></label>
    <div id="runtime-membership" hidden>
      <fieldset><legend>Group members</legend><div id="runtime-members"></div></fieldset>
      <p id="runtime-removal" class="muted" hidden>Uncheck a member to move it to Dedicated.</p>
      <label class="runtime-check" for="runtime-safe">
        <input type="checkbox" id="runtime-safe" checked aria-describedby="runtime-timing">Wait for a safe checkpoint
      </label>
      <p id="runtime-timing" class="muted"></p>
    </div>
    <p id="runtime-compatibility" class="muted" hidden>Restart the Fleet Desk worker from Updates to select bots and relaunch them when creating a group.</p>
    <div class="runtime-actions"><button type="button" id="runtime-cancel">Cancel</button><button type="submit" id="runtime-create">Create group</button></div>
  </form>
  <p id="runtime-status" role="status" aria-atomic="true"></p>
  <ul id="runtime-results" aria-label="Group assignments" hidden></ul>
  <div id="runtime-handoff" hidden><button type="button" id="runtime-offline">Take offline</button></div>
</div></dialog>
<dialog id="updates-dialog" aria-labelledby="updates-title"><div class="dialog-body">
  <div class="dialog-header">
    <h2 id="updates-title">Activity updates</h2>
    <button type="button" id="updates-close" autofocus>Close</button>
  </div>
  <div class="updates-toolbar">
    <p id="updates-summary"></p>
    <button type="button" id="updates-all" disabled>Update all compatible runs</button>
  </div>
  <p id="updates-status" role="status" aria-atomic="true"></p>
  <ul id="updates-list" aria-label="Running and queued activities"></ul>
  <div id="worker-restart" class="worker-restart" hidden>
    <button type="button" id="worker-restart-button" data-restart-target="legacy" hidden>Restart Fleet Desk worker</button>
    <button type="button" data-restart-target="supervisor" hidden>Restart supervisor</button>
    <button type="button" data-restart-target="runtime" hidden>Restart bot runtime</button>
    <p id="worker-restart-status" role="status" aria-atomic="true"></p>
  </div>
</div></dialog>
<dialog id="monitor-dialog" aria-labelledby="monitor-title"><div class="dialog-body">
  <div class="dialog-header monitor-header">
    <div class="monitor-heading"><h2 id="monitor-title">Resource monitor</h2>
      <p id="monitor-status" role="status">VPS process usage by bot and PID</p>
    </div>
    <dl class="monitor-meta">
      <div><dt>Sample interval</dt><dd id="monitor-interval">—</dd></div>
      <div><dt>Latest sample</dt><dd><time id="monitor-latest">—</time></dd></div>
    </dl>
    <button type="button" id="monitor-close" autofocus>Close</button>
  </div>
  <details id="monitor-terminal" class="monitor-panel monitor-tool">
    <summary>Terminal <small>Interactive VPS shell</small></summary>
    <div class="monitor-tools">
      <button type="button" id="terminal-connect">Connect</button>
      <button type="button" id="terminal-expand" aria-pressed="false" hidden>Expand</button>
      <span id="terminal-status" role="status">Confirm your Fleet Desk password, then sign in with your VPS administrator account.</span>
      <a id="terminal-setup" href="https://github.com/notdiogenes/rs-sdk/blob/main/control/README.md#one-time-host-setup" target="_blank" rel="noopener noreferrer" hidden>Setup guide ↗</a>
    </div>
    <form id="terminal-confirm" class="monitor-tools" method="post" hidden>
      <label for="terminal-password">Fleet Desk password</label>
      <input id="terminal-password" type="password" autocomplete="current-password" maxlength="128" required>
      <button type="submit">Unlock terminal</button>
    </form>
    <div id="terminal-view"></div>
  </details>
  <details id="monitor-reports" class="monitor-panel monitor-tool">
    <summary>Host reports <small>Memory, storage and snapshots</small></summary>
    <div class="monitor-tools">
      <button type="button" id="report-memory">Memory</button>
      <button type="button" id="report-supervisor">Supervisor</button>
      <button type="button" id="report-storage">Scan storage</button>
      <button type="button" id="report-cancel" hidden>Cancel</button>
      <input type="search" id="report-filter" aria-label="Filter report lines" placeholder="Filter report lines" autocomplete="off" hidden>
      <span role="status" id="report-status"></span>
    </div>
    <pre id="report-output" aria-label="Host report" tabindex="0" hidden></pre>
  </details>
  <section class="monitor-panel monitor-aws" aria-labelledby="monitor-aws-title">
    <div class="monitor-panel-header"><h3 id="monitor-aws-title">AWS Lightsail</h3><span id="monitor-aws-status" role="status">Waiting for AWS metrics</span>
      <select id="monitor-aws-window" aria-label="AWS history range"><option value="1">1h</option><option value="6" selected>6h</option><option value="24">24h</option><option value="168">7d</option></select></div>
    <div class="monitor-summary">
      <article class="metric"><span>AWS CPU · 5m average</span><strong id="monitor-aws-cpu">—</strong><small id="monitor-aws-at">—</small></article>
      <article class="metric"><span>Selected range CPU</span><strong id="monitor-aws-mean">—</strong><small id="monitor-aws-coverage">—</small></article>
      <article class="metric"><span>CPU burst capacity</span><strong id="monitor-aws-burst">—</strong></article>
      <article class="metric"><span>Linux host CPU · aligned</span><strong id="monitor-aws-local">—</strong><small id="monitor-aws-difference">—</small></article>
    </div>
    <p id="monitor-aws-guardrail" class="monitor-rollup" role="status" hidden></p>
    <div class="monitor-aws-frame"><canvas id="monitor-aws-chart" role="img" aria-label="AWS and Linux five-minute CPU usage"></canvas></div>
    <div class="monitor-chart-footer"><span class="monitor-aws-key"><i></i>AWS CPU</span><span class="monitor-aws-key local"><i></i>Linux host CPU</span></div>
    <details><summary>Recent readings</summary><div class="monitor-table"><table aria-label="Five-minute AWS and local resource history">
      <thead><tr><th>Period start</th><th>AWS CPU</th><th>Linux CPU</th><th>Fleet CPU</th><th>Burst</th><th>Fleet RSS mean</th><th>Available MEM</th></tr></thead>
      <tbody id="monitor-aws-readings"></tbody></table></div></details>
  </section>
  <section class="monitor-summary monitor-resources" aria-label="Resource totals">
    <article class="metric monitor-bots"><span>Bot processes</span><strong id="monitor-bot-rss">—</strong><small id="monitor-bot-detail">Lite clients and SDK tasks</small></article>
    <article class="metric monitor-shared"><span>Shared pathfinder</span><strong id="monitor-shared-rss">—</strong><small id="monitor-shared-detail">—</small></article>
    <article class="metric"><span>Fleet process MEM</span><strong id="monitor-fleet-rss">—</strong><small id="monitor-fleet-detail">—</small></article>
    <article class="metric"><span>Supervisor memory</span><strong id="monitor-supervisor-rss">—</strong><small id="monitor-supervisor-detail">—</small></article>
    <article class="metric"><span>Host available memory</span><strong id="monitor-host-memory">—</strong><small id="monitor-host-pressure">—</small><small id="monitor-planner-workers">—</small></article>
  </section>
  <section class="monitor-summary monitor-storage" aria-label="Filesystem space">
    <article class="metric"><span>Runtime sockets · /run</span><strong id="monitor-runtime-space">—</strong><small id="monitor-runtime-space-detail">—</small></article>
    <article class="metric"><span>Task snapshot cache</span><strong id="monitor-cache-space">—</strong><small id="monitor-cache-space-detail">—</small></article>
    <article class="metric"><span>Persistent Fleet Desk data</span><strong id="monitor-state-space">—</strong><small id="monitor-state-space-detail">—</small></article>
  </section>
  <p id="monitor-rollup" class="monitor-rollup"></p>
  <p id="monitor-accounting" class="monitor-rollup"></p>
  <div class="monitor-workspace">
    <section class="monitor-panel" aria-labelledby="monitor-history-title">
      <div class="monitor-panel-header"><div><h3 id="monitor-history-title">Resource history</h3><p id="monitor-chart-info">CPU as a percentage of one core</p></div><span id="monitor-peak"></span></div>
      <div class="monitor-chart-controls">
        <select id="monitor-subject" aria-label="Select processes for resource history" disabled>
          <option value="all" aria-label="All bots">▦ All bots</option>
          <option value="shared" aria-label="Pathfinder" disabled>◇ Pathfinder</option>
        </select>
        <div class="monitor-segment" role="group" aria-label="Metric">
          <button type="button" data-monitor-metric="cpu" aria-pressed="true">CPU</button><button type="button" data-monitor-metric="rss" aria-pressed="false">MEM</button>
        </div>
        <div class="monitor-segment" role="group" aria-label="Time range">
          <button type="button" data-monitor-window="30" aria-pressed="true">30s</button><button type="button" data-monitor-window="300" aria-pressed="false">5m</button><button type="button" data-monitor-window="3600" aria-pressed="false">1h</button>
        </div>
        <label class="monitor-overlay"><input id="monitor-overlay-pathfinder" type="checkbox" disabled>Overlay pathfinder</label>
      </div>
      <div class="monitor-chart-frame">
        <canvas id="monitor-chart" role="img" aria-label="Process resource history" tabindex="0"></canvas>
        <p id="monitor-chart-empty">Waiting for samples…</p>
        <output id="monitor-chart-hover" aria-live="off" hidden></output>
      </div>
      <div class="monitor-chart-footer"><div id="monitor-legend" aria-label="Chart legend"></div><span id="monitor-resolution"></span></div>
    </section>
    <section class="monitor-panel" aria-labelledby="monitor-process-title">
      <div class="monitor-panel-header"><h3 id="monitor-process-title">Process breakdown</h3><span id="monitor-copy-status" role="status"></span></div>
      <div id="monitor-process-table" class="monitor-table" tabindex="0" aria-labelledby="monitor-process-title">
        <table aria-label="Process PID, resident memory, CPU, and start time">
          <thead><tr><th scope="col">Process</th><th scope="col">PID</th><th scope="col">MEM</th><th scope="col">CPU</th><th scope="col">Started</th></tr></thead>
          <tbody><tr><td colspan="5">Waiting for samples…</td></tr></tbody>
        </table>
      </div>
    </section>
  </div>
  <details id="monitor-peaks">
    <summary>CPU and memory peaks</summary>
    <p>Highest readings over the last hour, grouped in 10-second intervals. Worker timings span the reporting interval around each peak. Excluded CPU readings are shown only for diagnosis. Heap changes compare nearby reports.</p>
    <button type="button" id="monitor-peaks-load">Refresh peaks</button>
    <select id="monitor-peak-select" aria-label="Recorded peak" hidden></select>
    <p id="monitor-peak-status" role="status"></p>
    <div id="monitor-peak-detail"></div>
  </details>
  <details id="monitor-workers" hidden>
    <summary id="monitor-streams">Worker details</summary>
    <p>JavaScript heap is included in process memory. A dash means no reading is available.</p>
    <div class="monitor-table"><table aria-label="Worker state delivery and memory">
      <thead><tr><th scope="col">Bot</th><th scope="col">Task host</th><th scope="col">Lite → Gateway</th><th scope="col">Gateway → SDK</th><th scope="col">SDK heap</th></tr></thead>
      <tbody id="monitor-worker-rows"></tbody>
    </table></div>
  </details>
</div></dialog>
<dialog id="skill-stats-dialog" aria-labelledby="skill-stats-title" aria-describedby="skill-stats-status"><div class="dialog-body">
  <div class="dialog-header"><h2 id="skill-stats-title">Skills</h2><button type="button" data-close autofocus>Close</button></div>
  <p id="skill-stats-status" role="status"></p>
  <dl class="skill-stats-grid" id="skill-stats-grid" hidden>
    ${skillTabOrder.map(skill => `<div class="skill-stat" data-skill-stat="${skill}">
      <dt>${fleetSkillIcon(skill)}<span>${skill}</span></dt><dd>—</dd>
    </div>`).join('')}
    <div class="skill-stat skill-stat-total"><dt>Total level</dt><dd id="skill-stats-total">—</dd></div>
  </dl>
</div></dialog>
<dialog id="daily-dialog" aria-labelledby="daily-title"><div class="dialog-body">
  <div class="dialog-header"><h2 id="daily-title"></h2><button type="button" data-daily-close>Close</button></div>
  <div id="daily-body"></div>
</div></dialog>
<dialog id="item-desk" aria-label="Fleet items"><div></div></dialog>
<dialog id="banks-dialog" aria-labelledby="bank-title"><div class="dialog-body">
  <div class="dialog-header"><h2 id="bank-title" tabindex="-1">Bank snapshots</h2><button type="button" data-close>Close</button></div>
  <div id="stock-search"></div>
  <p id="banks-status" role="status"></p>
  <div id="banks-panel"></div>
</div></dialog>
<dialog id="action-editor" aria-labelledby="command-title">
  <div class="workspace-header">
    <div><p id="workspace-account"></p><h2 id="command-title">Activity</h2></div>
    <button type="button" data-close>Close</button>
  </div>
    <form id="command-form" class="workspace-builder" novalidate>
      <div class="workspace-builder-header" id="activity-tools">
        <button type="button" id="command-history-open" aria-haspopup="dialog" aria-controls="command-history">Command history</button>
        <button type="button" id="activity-items">Command tray</button>
      </div>
      <section id="command-issued" aria-labelledby="command-issued-title" hidden>
        <h4 id="command-issued-title">Issued actions</h4>
        <ol id="command-issued-actions" class="command-action-list"></ol>
      </section>
      <div class="workspace-composer" id="command-composer">
        <h4 id="command-edit-title" tabindex="-1" hidden></h4>
        <label>Action <select id="command-action"><option value="deposit">Deposit at bank</option><option value="withdraw">Withdraw from bank</option><option value="trade">Trade</option><option value="travel" id="command-travel-option" hidden disabled>Travel to</option></select></label>
        <div id="command-travel-fields" hidden>
          <label>Destination
            <button type="button" class="destination-trigger" id="command-place" aria-haspopup="dialog" aria-controls="destination-picker">Search destinations…</button>
          </label>
          <select id="command-travel-bank" hidden disabled><option value="">Custom coordinates</option>${[...travelBankPresets]
              .sort((a, b) => a.name.localeCompare(b.name)).map(({ name, x, z }) => `<option value="${x},${z}">${escape(name)}</option>`).join('')}</select>
          <button type="button" id="command-open-map" aria-haspopup="dialog" aria-controls="travel-map">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/></svg>
            Choose on map
          </button>
          <div class="command-coordinates">
            <label>X <input id="command-travel-x" type="number" min="0" max="${maxTileCoordinate}" step="1" required disabled></label>
            <label>Y (world Z) <input id="command-travel-y" type="number" min="0" max="${maxTileCoordinate}" step="1" required disabled></label>
          </div>
          <label id="command-travel-floor-field">Floor <select id="command-travel-floor" disabled><option value="">Current floor</option><option value="0">0 (ground)</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
        </div>
        <label id="command-partner-field" hidden>Recipient <input id="command-partner" list="command-bots" maxlength="12" autocomplete="off" disabled></label>
        <label class="command-wait" id="command-manual-recipient-field" hidden><input type="checkbox" id="command-manual-recipient" disabled> Recipient plays manually (only control the delivering bot)</label>
        <label class="command-wait" hidden><input type="checkbox" id="bank-transfer" disabled> Bank to bank · Withdraw the full quantity, trade, then deposit it on receipt (unnoted only)</label>
        <label class="command-wait" id="command-bank-recipient-field" hidden><input type="checkbox" id="command-bank-recipient" disabled> Bank recipient items if needed</label>
        <datalist id="command-bots"></datalist>
        <datalist id="command-stock"></datalist>
        <div id="command-items"></div>
        <template id="command-item-template"><div class="command-item">
          <label>Item name or ID <input data-command-item list="command-stock" maxlength="100" required></label>
          <label>Quantity <input type="number" data-command-quantity min="1" max="2147483646" step="1" required></label>
          <label class="command-note"><input type="checkbox" data-command-noted> Noted</label>
          <button type="button" data-remove-command-item>Remove</button>
        </div></template>
        <label class="command-wait" id="command-wait-field" hidden><input type="checkbox" id="command-wait-bank"> Wait for bank</label>
        <div class="workspace-composer-actions"><button type="button" id="command-add-item">Add item</button></div>
      </div>
      <p id="command-status" role="status" aria-live="polite"></p>
      <div class="workspace-footer">
        <p>Bots pause at safe checkpoints. Transfer-only partners resume after their last handoff; other participants resume when the queue ends. Eligible collection deliveries prepare in parallel.</p>
        <div class="workspace-submit-actions">
          <button type="button" id="command-stop" hidden>Stop</button>
          <button type="button" id="command-edit-back" hidden>Back to actions</button>
          <button type="button" id="command-cancel-queued" hidden>Cancel queued deposit</button>
          <button type="button" id="command-run-now" hidden>Run now</button>
          <button type="submit" id="command-submit" class="workspace-primary">Add to tray</button>
        </div>
      </div>
    </form>
</dialog>
<dialog id="travel-map" aria-labelledby="travel-map-title">
  <div class="map-toolbar">
    <h2 id="travel-map-title">Choose destination</h2>
    <button type="button" id="map-bookmarks" aria-haspopup="dialog" aria-controls="map-library">★ Bookmarks</button>
    <label class="map-names"><input type="checkbox" id="map-names"> Place names</label>
    <button type="button" id="map-place" class="destination-trigger" aria-haspopup="dialog" aria-controls="destination-picker" disabled>Jump to…</button>
    <select id="map-region" aria-label="Map region"><option value="surface">Surface</option><option value="underground">Underground</option><option value="other">Other areas</option></select>
    <select id="map-floor" aria-label="Map floor"><option value="0">Floor 0</option><option value="1">Floor 1</option><option value="2">Floor 2</option><option value="3">Floor 3</option></select>
    <button type="button" id="map-close" autofocus>Close</button>
  </div>
  <div class="map-layout">
    <div class="map-view">
      <canvas id="map-canvas" tabindex="0" aria-label="World map. Drag to pan, scroll to zoom, click to select. Use arrow keys to move and Enter to select."></canvas>
      <div id="map-pins" hidden></div>
      <div class="map-zoom"><button type="button" id="map-plus" aria-label="Zoom in">+</button><button type="button" id="map-minus" aria-label="Zoom out">−</button></div>
      <button type="button" id="map-image-state" hidden>Loading map…</button>
      <output id="map-pointer" aria-live="off"></output>
    </div>
    <div class="map-info">
      <div id="map-feed" hidden></div>
      <div id="map-browse" hidden>
        <div class="map-roster-title"><strong id="map-count">Locating bots…</strong><button type="button" id="map-show-all" hidden>Show all</button></div>
        <p id="map-instructions" hidden></p>
        <div class="party-tools"><strong id="map-party">Travel party</strong>
          <button type="button" id="map-party-all">Select all available</button>
          <button type="button" id="map-party-clear">Clear</button>
          <button type="button" id="map-jump" hidden>Destination ↓</button>
        </div>
        <div id="map-roster" role="group" aria-label="Fleet positions"></div>
      </div>
      <div id="map-selection">
      <div class="map-positions">
        <button type="button" id="map-origin" disabled title="Centre on bot"></button>
        <button type="button" id="map-destination" disabled title="Centre on destination">Select a tile</button>
      </div>
      <div id="map-quick" hidden></div>
      <div role="status" aria-live="polite">
        <strong id="map-status">Loading map…</strong>
        <p id="map-message"></p>
        <div id="map-checks" hidden></div>
        <ul id="map-needs" hidden></ul>
      </div>
      <div id="map-route" hidden><div class="map-route-heading"><strong id="map-route-count">Route</strong><button type="button" id="map-fit">Fit route</button></div>
        <ol id="map-legs"></ol>
      </div>
      </div>
      <p id="map-live-note" hidden></p>
    </div>
  </div>
  <div class="map-footer">
    <button type="button" id="map-all" hidden>All bots</button>
    <button type="button" id="map-fit-fleet" hidden>Fit fleet</button>
    <span id="map-tile-info" role="status" hidden></span>
    <button type="button" id="map-clear-tile" hidden>Clear</button>
    <button type="button" id="map-save" disabled aria-haspopup="dialog" aria-controls="map-library">☆ Bookmark tile</button>
    <button type="button" id="map-refresh" disabled>Recheck route</button>
    <button type="button" id="map-apply" class="workspace-primary" disabled>Use coordinates</button>
  </div>
</dialog>
<dialog id="destination-picker" aria-label="Find a destination">
  <div class="destination-search">
    <input id="destination-query" type="search" role="combobox" aria-label="Search destinations" aria-autocomplete="list"
      aria-expanded="true" aria-controls="destination-results" placeholder="Search by name or coordinates" autocomplete="off" autofocus>
    <button type="button" id="destination-close" aria-label="Close destinations">×</button>
  </div>
  <div id="destination-groups" role="group" aria-label="Destination categories"></div>
  <p id="destination-feedback" role="status" hidden></p>
  <div id="destination-results" role="listbox" aria-label="Destinations"></div>
  <button type="button" id="destination-custom">Enter custom coordinates</button>
</dialog>
<dialog id="map-library" aria-labelledby="map-library-title">
  <div class="dialog-body">
    <div class="dialog-header"><h2 id="map-library-title">Bookmarks</h2>
      <button id="map-library-close" type="button" autofocus>Close</button></div>
    <div id="map-library-list"></div>
    <form id="map-bookmark-form" hidden>
      <p id="map-bookmark-tile"></p>
      <label id="map-bookmark-label">Bookmark name<input id="map-bookmark-name" required maxlength="64" autocomplete="off"></label>
      <div class="dialog-actions">
        <button type="button" id="map-bookmark-cancel">Cancel</button>
        <button type="submit" class="workspace-primary" id="map-bookmark-submit">Save bookmark</button>
      </div>
    </form>
    <p id="map-bookmark-error" role="alert" hidden></p>
  </div>
</dialog>
<dialog id="command-history" aria-labelledby="command-history-title"><div class="dialog-body">
  <div class="dialog-header"><div><h2 id="command-history-title">Command history</h2><p id="command-history-bot"></p></div>
    <button type="button" id="command-history-close" autofocus>Close</button></div>
  <div class="history-filters">
    <select id="history-account" aria-label="Command account"></select>
    <input id="history-search" aria-label="Search commands" type="search" placeholder="Search commands">
    <select id="history-outcome" aria-label="Command outcome"><option value="">All outcomes</option><option value="failed">Failed</option><option value="succeeded">Succeeded</option><option value="stopped">Stopped</option><option value="uncertain">Uncertain</option></select>
    <button type="button" id="history-command">Manage activity</button>
  </div>
  <details id="command-history-issued" hidden>
    <summary>Issued actions</summary>
    <p id="command-history-result"></p>
    <ol id="command-history-steps" class="command-action-list"></ol>
  </details>
  <section aria-labelledby="command-history-logs-title">
    <h3 id="command-history-logs-title">Recent command logs</h3>
    <p id="command-history-status" role="status"></p>
    <div id="history-trips"></div>
    <details id="history-raw"><summary>All technical logs</summary><div id="command-history-logs"></div></details>
  </section>
</div></dialog>
<dialog id="command-review" aria-labelledby="command-review-title"><div class="dialog-body">
  <div class="dialog-header"><h2 id="command-review-title">Review actions</h2></div>
  <p id="command-review-bot"></p>
  <p id="desk-review-route" hidden></p>
  <ol id="command-review-actions" aria-label="Actions in order"></ol>
  <div id="arrival-plan" hidden></div>
  <p id="command-review-travel" hidden>Travel checks the bank for missing runes, fares and route items. It may equip required gear. It never uses teleport jewellery.</p>
  <div class="dialog-actions"><button type="button" id="command-review-back" autofocus>Back</button>
    <button type="button" id="review-stage">Add to tray</button>
    <button type="button" id="command-review-send" class="workspace-primary">Send</button></div>
</div></dialog>
<dialog aria-labelledby="activity-title"><form class="dialog-body">
  <h2 id="activity-title"></h2>
  <p role="status" aria-live="polite"></p>
  <div><button type="submit"></button> <button type="button" id="activity-close">Close</button></div>
</form></dialog>
<dialog id="agent-activity-dialog" aria-labelledby="agent-activity-title"><form class="dialog-body" id="agent-activity-form">
  <div class="dialog-header"><h2 id="agent-activity-title">Agent activity</h2><button type="button" id="agent-activity-close">Close</button></div>
  <label>Activity <select id="agent-activity-task">${activityIds
      .map(id => `<option value="${id}">${escape(activity(id).label)}</option>`).join('')}</select></label>
  <p id="agent-activity-status" role="status"></p>
  <div class="dialog-actions"><button type="submit" id="agent-activity-submit">Start activity</button>
    <button type="button" id="agent-activity-audit">Audit history</button></div>
</form></dialog>
<dialog id="plan-dialog" aria-labelledby="plan-title"><form class="dialog-body" id="plan-form">
  <div class="dialog-header plan-header"><div><h2 id="plan-title">Activity plan</h2><p id="plan-routine-link" hidden></p><p id="plan-live" hidden></p></div>
    <button type="button" id="plan-close" autofocus>Close</button></div>
  <div class="plan-content">
    <div id="plan-new-bot-fields" hidden>
      <label>Bot name <input id="plan-bot-name" maxlength="12" pattern="[A-Za-z0-9 ]{1,12}" placeholder="Random name" autocomplete="off"></label>
      <label>Runtime group <select id="plan-bot-group"><option value="">Dedicated</option></select>
        <small class="muted" data-group-unavailable hidden>Restart the Fleet Desk worker from Updates to select a runtime group.</small></label>
    </div>
    <button type="button" id="register-bot-open" aria-haspopup="dialog" aria-controls="register-bot-dialog" hidden>Register existing bot</button>
    <p id="plan-error" role="status" aria-live="polite"></p>
    <p id="plan-evidence" class="plan-step-summary" hidden></p>
    <div id="plan-review-settings" hidden></div>
    <div id="plan-repeat" hidden></div>
    <div class="plan-editor"><div id="plan-step-details"></div><ol id="plan-steps" aria-label="Activity steps"></ol></div>
  </div>
  <div class="plan-toolbar">
    <p id="plan-edit-status" role="status" aria-live="polite" aria-atomic="true"></p>
    <button type="button" id="plan-add">Add activity</button>
    <button type="button" id="plan-copy" aria-haspopup="dialog" aria-controls="plan-copy-dialog" hidden>Copy from bot</button>
    <button type="button" id="plan-load-routine" aria-haspopup="dialog" aria-controls="plan-copy-dialog" hidden>Load routine</button>
    <button type="button" id="plan-save-routine" aria-haspopup="dialog" aria-controls="plan-routine-dialog" hidden>Save as routine</button>
    <div class="plan-toolbar-actions">
      <button type="button" id="plan-full" hidden>Full plan</button>
      <button type="button" id="plan-cancel-edit" hidden>Cancel edits</button>
      <button type="button" id="plan-clear" hidden>Clear plan</button>
      <button type="button" id="plan-edit" hidden>Edit plan</button>
      <button type="button" id="plan-new" hidden>New plan</button>
      <button type="submit" id="plan-save">Start plan</button>
    </div>
  </div>
</form></dialog>
<dialog id="plan-copy-dialog" aria-labelledby="plan-copy-title"><form class="dialog-body">
  <div class="dialog-header"><h2 id="plan-copy-title">Copy activity plan</h2></div>
  <label><span id="plan-copy-label">Source bot</span> <select id="plan-copy-source" required autofocus></select></label>
  <p id="plan-copy-detail"></p>
  <div id="plan-copy-preview" hidden></div>
  <p id="plan-copy-status" role="status"></p>
  <div class="dialog-actions">
    <button type="button" id="plan-copy-cancel">Cancel</button>
    <button type="submit" id="plan-copy-submit" disabled>Copy to draft</button>
  </div>
</form></dialog>
<dialog id="plan-routine-dialog" aria-labelledby="plan-routine-title"><form class="dialog-body">
  <div class="dialog-header"><h2 id="plan-routine-title">Save as routine</h2></div>
  <label>Routine name <input id="plan-routine-name" maxlength="64" required autofocus></label>
  <p id="plan-routine-status" role="status"></p>
  <div class="dialog-actions"><button type="button" id="plan-routine-cancel">Cancel</button>
    <button type="submit" id="plan-routine-submit">Save routine</button></div>
</form></dialog>
<dialog id="register-bot-dialog" aria-labelledby="register-bot-title"><form class="dialog-body" autocomplete="off">
  <div class="dialog-header"><h2 id="register-bot-title">Register existing bot</h2><button type="button" id="register-bot-close">Close</button></div>
  <div class="register-bot-fields" id="register-bot-fields" hidden>
    <label>Bot name <input id="register-bot-name" maxlength="12" pattern="[A-Za-z0-9_ ]{1,12}" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
    <label>Game password <input id="register-bot-password" type="password" maxlength="20" autocomplete="off" required></label>
    <label>Runtime group <select id="register-bot-group"><option value="">Dedicated</option></select>
      <small class="muted" data-group-unavailable hidden>Restart the Fleet Desk worker from Updates to select a runtime group.</small></label>
  </div>
  <p id="register-bot-status" role="status" aria-atomic="true"></p>
  <button type="submit" id="register-bot-submit" hidden>Register bot</button>
</form></dialog>
<dialog id="dashboard-sign-in" aria-labelledby="sign-in-title"><form class="dialog-body">
  <h2 id="sign-in-title">Dashboard sign-in</h2>
  <label>Dashboard password <input id="dashboard-password" type="password" autocomplete="current-password" required autofocus></label>
  <p role="status" aria-live="polite"></p>
  <div><button type="submit">Sign in</button> <button type="button">Close</button></div>
</form></dialog>
<dialog id="audit-dialog" aria-labelledby="audit-title"><div class="dialog-body">
  <div class="audit-chrome">
  <div class="dialog-header"><h2 id="audit-title">Activity audit</h2>
    <div class="audit-actions"><button type="button" id="audit-copy" disabled>Copy link</button><button type="button" data-close>Close</button></div>
  </div>
  <form id="audit-filters" class="audit-toolbar">
    <nav id="audit-views" aria-label="Activity views">
      <button type="button" data-audit-mode="insights" aria-pressed="true">Insights</button>
      <button type="button" data-audit-mode="runs" aria-pressed="false">Runs</button>
      <button type="button" data-audit-mode="summary" aria-pressed="false">Summary</button>
      <button type="button" data-audit-mode="diagnostics" aria-pressed="false">Diagnostics</button>
    </nav>
    <label>Bot <input id="audit-bot" list="audit-bots" maxlength="12" placeholder="All bots" autocomplete="off"></label>
    <datalist id="audit-bots">${roster.map(({ bot }) => `<option value="${escape(bot.name)}"></option>`).join('')}</datalist>
    <label data-audit-history>Task <input id="audit-task" list="audit-tasks" maxlength="64" placeholder="All tasks" autocomplete="off"></label>
    <datalist id="audit-tasks">${activityIds.map(id => `<option value="${escape(id)}">${escape(activity(id).label)}</option>`).join('')}</datalist>
    <label data-audit-history>Days <input id="audit-days" type="number" min="1" max="35" value="35" required></label>
    <label id="audit-summary-phase-field" hidden>Phase <input id="audit-summary-phase" maxlength="64" placeholder="All phases"></label>
    <label data-audit-history>Revision <input id="audit-revision" list="audit-revisions" maxlength="40" pattern="[0-9a-fA-F]{7,40}" placeholder="Any revision" autocomplete="off"></label>
    <label id="audit-baseline-field">Baseline revision <input id="audit-baseline" list="audit-revisions" maxlength="40" pattern="[0-9a-fA-F]{7,40}" placeholder="Optional" autocomplete="off"></label>
    <datalist id="audit-revisions"></datalist>
    <button id="audit-apply" type="submit">Apply</button>
  </form>
  <div id="audit-run-tools" class="audit-toolbar" hidden>
    <button type="button" id="audit-back">Back to runs</button>
    <button type="button" id="audit-operation-back" hidden>Back to events</button>
    <label>Phase <select id="audit-phase"><option value="">All phases</option></select></label>
    <label>Event type <select id="audit-kind">
      <option value="key">Key events</option><option value="">All events</option><option value="setback">Setbacks</option>
      <option value="failure">Failures</option><option value="milestone">Milestones</option><option value="result">Results</option>
      <option value="action">Dispatches</option><option value="intent">Intents</option><option value="check">Checks</option>
      <option value="decision">Decisions</option><option value="phase">Phase changes</option><option value="state">State</option>
      <option value="worker">Worker</option><option value="task-event">Task events</option>
    </select></label>
    <button type="button" id="audit-clear-event" hidden>Clear outcome</button>
    <button type="button" id="audit-refresh">Refresh</button>
  </div>
  <p id="audit-status" role="status" aria-live="polite"></p>
  </div>
  <div id="audit-scroll">
    <div id="audit-diagnostics" hidden></div>
    <div id="audit-content"></div>
    <button type="button" id="audit-older" hidden>Load older</button>
  </div>
</div></dialog>
<script nonce="${nonce}" type="application/json" id="fleet-roster">${JSON.stringify({ rows: rowList, skills: fleetSkills, questCatalog, miningLocations }).replaceAll('<', '\\u003c')}</script>
<script nonce="${nonce}" data-revision="${revision}" data-refresh="${refreshSeconds}" data-time-zone="${displayTimeZone}"
    data-magic-rules="${escape(JSON.stringify(magicTrainingRules()))}">${controls}</script>
</body></html>`;
}
