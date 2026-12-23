import { activity, activityIds, planCatalog } from './dashboard-task-catalog';
import { dependencies, measures, identity, routeTasks } from './progression-spec';
import { journals, questStages } from './quest-progress';

export const journalPath = (source:string) =>
    'server/content/scripts/quests/quest_' + source + '/scripts/' + source + '_journal.rs2';

export async function coverage() {
    const rows:string[] = [], routes:string[] = [], modes = planCatalog.flatMap(meta => meta.finishModes);
    let quests = 0, readers = 0, markers = 0;
    for (const id of activityIds) {
        const meta = activity(id), plan = planCatalog.find(m => m.id === id);
        const details:string[] = [];
        const source = 'control/tasks/' + meta.script;
        if (!await Bun.file(import.meta.dir + '/tasks/' + meta.script).exists())
            throw Error('Missing activity script for ' + id + ' in ' + source);
        if (meta.category === 'Quests') {
            const journal = meta.journal && journals[meta.journal];
            if (!meta.journal || !journal) throw Error('Missing journal for ' + id);
            const script = await Bun.file(import.meta.dir + '/tasks/' + meta.script).text();
            const reader = /\b(?:journalText|toolkitJournal)\(/.test(script);
            const delegate = script.match(/import\s*\{([^{}]*\bphase\b[^{}]*)\}\s*from\s*'(.+?)'/);
            if (!script.includes('questPhase(') && !(delegate && script.includes('phase(') &&
                (await Bun.file(import.meta.dir + '/tasks/quests/' + delegate[2] + '.ts').text()).includes('questPhase(')))
                throw Error('Missing phase reporter for ' + id);
            const route = questStages(meta.journal, 'not-started');
            if (!route.total) throw Error('Missing quest route for ' + id);
            routes.push('| ' + meta.label + ' | ' + route.total + ' | ' +
                route.rows.map(r => r.title).join(' → ') + ' |');
            quests++;
            markers += journal.markers.length;
            if (reader) readers++;
            details.push('[Journal](../' + journalPath(journal.source) + ') · ' + journal.markers.length +
                ' markers · [phase and ' + (reader ? 'page' : 'status only') + '](../control/tasks/' + meta.script + ')');
        }
        if (routeTasks.includes(id)) details.push('Conditional objectives');
        const requires = dependencies(meta.requirements ?? [],planCatalog).map(identity).join(', ');
        rows.push('| [' + id + '](../' + source + ') | ' + meta.category + ' | ' + (plan?.finishModes.join(', ') ?? 'Outside plan catalog') +
            ' | ' + (requires || '—') + ' | ' + (details.join(', ') || '—') + ' |');
    }
    return [
        '# Fleet Desk progression coverage','',
        'Generated with `bun control/dashboard-progression-coverage.ts > docs/fleet-progression-coverage.md`.','',
        activityIds.length + ' registered activities, ' + planCatalog.length + ' selectable and ' +
            (activityIds.length-planCatalog.length) + ' outside the plan catalog. ' + modes.length + ' selectable activity and finish combinations.','',
        'Every selectable activity uses the same [objectives](../control/progression-spec.ts), [readings](../control/dashboard-progress.js) and [history](../control/dashboard-milestones.ts). ' +
        'The dependency column includes transitive catalog requirements. Saved user requirements and conditional routes are resolved per plan. ' +
        'Current work can change without changing the objective. Confirmed finishes stay at 100% across cycles. Supplies count as goals only for explicit targets.','',
        quests + ' quests report phases. ' + readers + ' scripts call a detail reader directly. The other ' + (quests-readers) +
        ' use status and phase reporting. ' + markers + ' [journal markers](../control/quest-progress.ts) are checked against the server sources. ' +
        'Marker counts describe supported evidence, not a stage total. A script can skip a page, follow a different branch, or finish before the next read. ' +
        'Only observed markers are credited. Start and completion use quest status. Older retained reads can recover only the text in their recorded tail. ' +
        'The [coverage test](../control/dashboard-progression.test.ts) checks the catalog and source mappings, not a live playthrough of every route.','',
        '| Finish | Measurement | Activities |','| --- | --- | ---: |',
        ...Object.entries(measures).map(([mode,kind]) => '| ' + mode + ' | ' + kind + ' | ' + modes.filter(m => m === mode).length + ' |'),'',
        '## Quest routes','',
        'Stage numbers refer to the planned objectives below. The highlighted stage is the next objective after the latest confirmed progress. ' +
        'A gap in the journal stays unconfirmed. The active script action can change while that objective stays the same. ' +
        'Independent parts share one stage. Branches and optional discoveries only receive credit when observed.','',
        '| Quest | Stages | Planned objectives |','| --- | ---: | --- |',...routes,'',
        '## Activity catalog','',
        'Each activity links to its registered script. [Controller projections](../control/controller-progression.ts) use plan requirements, observed skills and recorded bank stock. ' +
        '[Script receipts](../control/activity-explanation-contract.ts) carry their own details. The browser leaves missing explanations empty. ' +
        '[Source checks](../control/progression-sources.test.ts) cover the browser bundle and the plan API.','',
        '| Activity | Category | Finish modes | Dependencies | Additional evidence |','| --- | --- | --- | --- | --- |',...rows,'',
    ].join('\n');
}
if (import.meta.main) process.stdout.write(await coverage());
