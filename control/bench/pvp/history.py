"""Build the issue's training history from archived benchmark counts."""
from collections import Counter, defaultdict
import json
from pathlib import Path

HERE = Path(__file__).parent


def load(name):
    return json.loads((HERE/(name+'.json')).read_text())


def mobile_validation(root):
    from mobile import outcome, utility
    model = load('mobile-model')
    assert model == json.loads((root/'mobile-model.json').read_text())
    scores = defaultdict(Counter)
    seen = set()
    for path in sorted((root/'validation').glob('*/schedule.json')):
        matches = json.loads(path.read_text())
        results = json.loads(path.with_name('result.json').read_text())['results']
        for m, r in zip(matches, results, strict=True):
            k = m['candidate'], m['seed'], m['side'], m['rival']
            assert k not in seen and r['seed'] == m['seed']
            seen.add(k)
            win, survived, _ = outcome(r, m['side'])
            scores[m['candidate']].update(wins=win, survived=survived, fights=1)
    for s, entry in model.items():
        for g, score in entry['validation'].items():
            v = scores[g+s]
            actual = utility((v['wins'], v['survived'], 0), int(s))/v['fights']
            assert abs(actual-score) < 1e-10
    assert len(seen) == 864
    (HERE/'mobile-validation.json').write_text(json.dumps(scores, indent=2, sort_keys=True)+'\n')


def pool(rows):
    rows = list(rows)
    return {k: sum(r[k] for r in rows) for k in ('fights', 'wins', 'survived')}


def history():
    data = []

    def add(group, label, source, scores, ref=None, baseline=None):
        item = pool(scores)
        if baseline:
            item.update(baseline=baseline)
        if ref is not None:
            prior = pool(ref)
            assert prior['fights'] == item['fights']
            item.update(prior=prior)
        data.append(dict(group=group, label=label, source=source, **item))

    def paired(group, label, source, rows, new, old, baseline):
        rows = list(rows)
        add(group, label, source, [r[new] for r in rows], [r[old] for r in rows], baseline)

    a = 'Melee'
    paired(a, 'Eating', 'report', load('report').values(), 'learned', 'script', 'Script')
    mobile = load('mobile-validation')
    league = load('league-model')
    for i, name in enumerate(('varied', 'self'), 1):
        add(a, f'Mobile G{i}', 'mobile-validation',
            [mobile[name+s] for s in ('0','50','100')], baseline='Validation')
    paired(a, 'Mobile test', 'mobile-report', load('mobile-report').values(), 'learned', 'script', 'Script')
    for i, name in enumerate(('varied', 'self'), 1):
        add(a, f'Loadouts G{i}', 'league-model',
            [v['validation'][name] for kit in league.values() for v in kit.values()], baseline='Validation')
    paired(a, 'Loadouts test', 'league-report', [s['all'] for s in load('league-report')['heldout'].values()],
           'learned', 'script', 'Script')
    for source, name, section in [('guard-report','Guard · 100','heldout'), ('cover-report','Cover · 100','final')]:
        paired(a, name, source, [load(source)[section]['all']], 'challenger', 'incumbent', 'Incumbent')
    paired(a, 'Tempo · 0 / 50', 'tempo-report', [s['all'] for s in load('tempo-report').values()],
           'new', 'current', 'Incumbent')
    paired(a, 'Balance · 50', 'balance-report', load('balance-report').values(), 'new', 'current', 'Incumbent')
    b = 'Tick league  /  fixed replay panel'
    tick = load('tick-history')['generations']
    for i, scores in tick.items():
        add(b, 'Start' if i == '0' else f'Generation {i}', 'tick-history', scores.values(),
            None if i == '0' else tick['0'].values(), 'Start')
    paired('Melee release', 'Tick G4 test', 'tick-report', load('tick-report')['results'].values(), 'tick', 'arena', 'Melee arena')
    c = 'Tribrid'
    paired(c, 'Style search', 'tri-validation', load('tri-validation').values(), 'candidate', 'initial', 'Initial rules')
    paired(c, 'Style retest', 'tri-gate', load('tri-gate').values(), 'candidate', 'initial', 'Initial rules')
    paired(c, 'Style release', 'tri-report', load('tri-report').values(), 'released', 'melee', 'Melee')
    tri = load('tri-rl-model')
    for i in range(1, 5):
        add(c, f'Q model G{i}', 'tri-rl-model', [s['validation'][str(i)] for s in tri.values()],
            [s['validation']['1'] for s in tri.values()] if i > 1 else None, 'Q G1 validation')
    for name, source in [('Prayer forecast', 'tri-rl-first'), ('Sequence forecast', 'tri-rl-report')]:
        paired(c, name, source, load(source).values(), 'rl', 'live', 'Tribrid arena')
    d = 'Freeze timing and pursuit'
    for i, stage in enumerate(load('field-training'), 1):
        add(d, f'Field G{i}', 'field-training',
            [scores[stage['choices'][k]] for k, scores in stage['scores'].items()], baseline='In training')
    paired(d, 'Field test', 'field-evaluation', load('field-evaluation')['scores'].values(),
           'field', 'base', 'Q policy')
    for label, source in [('Entangle', 'freeze-test'), ('Selective cast', 'freeze-final')]:
        paired(d, label, source, load(source)['scores'].values(), 'adaptive', 'pressure', 'Pressure')
    paired(d, 'Repeat · 50', 'safety50-results',
           [mode['both']['scores'] for mode in load('safety50-results')['panels'].values()],
           'adaptive', 'pressure', 'Pressure')
    for i, stage in enumerate(load('pursuit-training')['stages'].values(), 1):
        n = stage['actionable']
        outcomes = stage['results']
        for tactic in ('dagger', 'darts', 'flames'):
            add('Pursuit training  /  actionable impacts only', f'G{i} · {tactic}', 'pursuit-training',
                [dict(outcomes[tactic], fights=n)], [dict(outcomes['base'], fights=n)], 'Original')
    d = 'Pursuit tests  /  all fights'
    paired(d, 'General pursuit', 'pursuit-results',
           [p['scores'] for p in load('pursuit-results')['panels'].values()], 'pursuit', 'selective', 'Selective')
    paired(d, 'Early retreat', 'runner-results', load('runner-results')['scores']['bySafety'].values(),
           'all_specialist', 'all_base', 'Same cast')
    paired(d, 'Normal retreat', 'runner-normal', [load('runner-normal')['pooled']['scores']],
               'specialist', 'original', 'Selective')
    for i, stage in enumerate(load('walk-training')['stages'].values(), 1):
        paired('Walk under  /  training at adjacent impacts', f'Walk G{i}', 'walk-training',
               [stage['scores']], 'learned', 'original', 'Selective')
    walk = load('walk-results')['pooled']
    group = 'Walk under  /  held-out fights by reaction delay'
    for delay, scores in walk['byDelay'].items():
        paired(group, f"Delay {delay} tick{'s' if delay != '1' else ''}", 'walk-results', [scores], 'learned', 'original', 'Selective')
    paired('Adaptive walking  /  training decisions', 'Break off or hold', 'adaptive-training',
           [load('adaptive-training')['scores']], 'adaptive', 'fixed', 'Fixed late')
    group = 'Fresh level 30 fights  /  all four reaction delays'
    scores = load('adaptive-results')['pooled']['scores']
    for actor, label in [('previous', 'Prior walk'), ('fixed', 'Fixed late'), ('adaptive', 'Adaptive')]:
        paired(group, label, 'adaptive-results', [scores], actor, 'pressure', 'Pressure')
    paired('Opponent forecasts  /  new level 30 seeds', 'Five forecasts', 'opponent-results',
           [load('opponent-results')['combat']['pooled']['scores']], 'forecast', 'adaptive', 'Adaptive')
    isolated = load('isolation')
    names = [('style', 'Style selection'), ('eat', 'Earlier meals'), ('protect', 'Protect melee'),
             ('freeze', 'Early Entangle'), ('dagger', 'Dagger timing'), ('full', 'All five')]
    for title, cell in [('Balanced  /  120 seeds across all six settings', isolated['balanced']),
                        ('Safety 50 escape  /  384 fresh seeds', isolated['panels']['50/1/0'])]:
        for arm, label in names:
            paired(title, label, 'isolation', [cell['scores']], arm, 'adaptive', 'Adaptive')
    paired('Safety 50 escape  /  exploratory follow-up', 'Style + protect off', 'isolation',
           [isolated['panels']['50/1/0']['scores']], 'neither', 'full', 'All five')
    confirm = load('escape-confirmation')['scores']
    title = 'Safety 50 escape  /  independent confirmation on 1,536 new seeds'
    for arm, label in [('adaptive', 'Adaptive walking'), ('neither', 'Style + protect off')]:
        paired(title, label, 'escape-confirmation', [confirm], arm, 'full', 'All five')
    def models(source, stage):
        study = load(source)
        seeds = study['seeds'] if source == 'style-results' else 1536
        title = f'Safety 50 escape  /  {stage} vs adaptive walking on {seeds:,} new seeds'
        labels = {'adaptive': 'Adaptive walking', 'full': 'All five', 'neither': 'Reduced', 'early': 'Early pursuit',
                  'latest': 'Retreat signals' if 'early' in study['scores'] else 'Early pursuit'}
        if source == 'postfreeze-results':
            labels.update(signal='Retreat signals', previous='Recovery', latest='Post-freeze RL')
        if source == 'release-results':
            labels.update(signal='Retreat signals', recovery='Recovery', previous='Post-freeze', latest='Press or return')
        if source == 'strike-results':
            labels.update(signal='Retreat signals', recovery='Recovery', postfreeze='Post-freeze',
                          previous='Press or return', latest='One attack')
        if source == 'style-results':
            labels.update(signal='Retreat signals', recovery='Recovery', postfreeze='Post-freeze',
                          release='Press or return', previous='One attack', latest='Whip feint')
        for arm in study['scores']:
            label = labels[arm]
            if arm == study['previous']:
                label += ' · prev'
            if arm == study['best']:
                label += ' · best'
            if arm == 'adaptive':
                add(title, label, source, [study['scores'][arm]], baseline='Reference')
            else:
                paired(title, label, source, [study['scores']], arm, 'adaptive', 'Adaptive')
    models('intercept-results', 'early pursuit')
    models('intercept-signal-results', 'retreat signals')
    models('matched-results', 'matched retest')
    matched = load('matched-results')['matched']
    title = 'Safety 50 escape  /  same first signal only, against adaptive continuation'
    add(title, 'Continue', 'matched-results', [matched['base']], baseline='Reference')
    for arm, label in [('latest', 'Retreat signals'), ('bind', 'Immediate bind'), ('chase', 'Chase'),
                       ('pure', 'Pure chase'), ('wait1', 'Retry after 1 tick'), ('wait2', 'Retry after 2 ticks')]:
        paired(title, label, 'matched-results', [matched], arm, 'base', 'Continue')
    models('queue-results', 'queue study')
    queue = load('queue-results')
    for key, name in [('panel', 'Retreat signals across all starts'), ('forced', 'Forced bind at first signal only')]:
        title = 'Safety 50 escape  /  '+name
        counts = queue[key]['counts']
        add(title, 'Current queue', 'queue-results', [counts['latest']], baseline='Reference')
        for arm, label in [('retry', 'Retry after prayer'), ('delay', 'Delay first cast')]:
            paired(title, label, 'queue-results', [counts], arm, 'latest', 'Current')
    models('postfreeze-results', 'post-freeze RL')
    models('release-results', 'press or return')
    choices = load('release-results')['panel']['strata']['all']
    title = 'Safety 50 escape  /  eligible first returns only'
    add(title, 'Return as before', 'release-results', [choices['previous']], baseline='Reference')
    for arm, name in [('press', 'Always press'), ('latest', 'Learned choice')]:
        paired(title, name, 'release-results', [choices], arm, 'previous', 'Return')
    models('strike-results', 'one attack')
    for source, title in [('strike-results', 'first cover in ordinary fights'),
                          ('strike-retreat', 'confirmed orders in the retreat test')]:
        rows = load(source)
        g = rows['panel']['strata']['all'] if source == 'strike-results' else rows['strata']['ordered']
        title = 'Safety 50 escape  /  '+title
        add(title, 'Press or return', source, [g['previous']], baseline='Reference')
        for arm, name in [('press', 'Always press'), ('lead2', 'Two ticks early'), ('lead1', 'One tick early'),
                          ('lead0', 'At readiness'), ('latest', 'One attack')]:
            paired(title, name, source, [g], arm, 'previous', 'Previous')
    models('style-results', 'combat style')
    for source, title in [('style-confirm', 'independent repeat'), ('style-patient', 'slower prayer switches'),
                          ('style-retreat', 'retreat on bind')]:
        scores = load(source)['scores']
        group = 'Safety 50 escape  /  whip feint, '+title
        add(group, 'One attack', source, [scores['previous']], baseline='Reference')
        paired(group, 'Whip feint', source, [scores], 'latest', 'previous', 'Previous')
    for source, key, title in [('style-results', 'all', 'same first cover'),
                               ('style-retreat', 'ordered', 'confirmed retreats at first cover')]:
        rows = load(source)['strata'][key]
        group = 'Safety 50 escape  /  return vs staying out, '+title
        for arm, name in [('flames', 'Flames'), ('whip', 'Whip'), ('darts', 'Darts'), ('foil', 'Whip feint')]:
            paired(group, name+' + return', source, [rows], arm, arm+'Open', 'Stay out')
    return data


def plot(data):
    import matplotlib as mpl
    mpl.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    from itertools import groupby

    groups = [(g, list(rows)) for g, rows in groupby(data, lambda r: r['group'])]
    height = 165 + 292 + len(data)*34 + len(groups)*44 + 151
    fig = plt.figure(figsize=(13.2, height/100), dpi=140, facecolor='#ffffff')
    ax = fig.add_axes([0, 0, 1, 1], xlim=(0,1320), ylim=(height,0))
    ax.set_axis_off()
    ink, muted, win, live = '#112e43', '#456177', '#1761bd', '#00766c'

    def box(x, y, w, h, color):
        ax.add_patch(Rectangle((x, y), w, h, color=color, lw=0))

    def text(x, y, value, size=11, color=ink, weight='normal', align='left'):
        ax.text(x, y, value, va='center', ha=align, color=color, weight=weight, fontsize=size)

    box(0, 0, 1320, 104, ink)
    text(30, 34, 'PvP training history', 21, 'white', 'bold')
    text(1290, 34, 'RS SDK     /     #235', 12, '#a9dacf', 'bold', 'right')
    text(30, 75, 'Each row pools fights in its own test. Compare within a panel or against the reference shown.', 13, '#d4e3ee')
    events = load('milestones')
    timeline = [(0, 'Lockstep arena'), (2, 'Eating RL'), (4, 'Loadouts'),
                (5, 'Playable duels'), (10, 'Tick league'), (11, 'Fleet arena'),
                (13, 'Tribrid'), (14, 'Prayer forecast'), (16, 'Entangle'), (18, 'Pursuit'),
                (20, 'Walk under'), (21, 'Adaptive steps'), (22, 'Five forecasts'), (27, 'Queue retry'), (28, 'Post-freeze RL'), (29, 'Press or return'), (30, 'One attack'), (None, 'Whip feint')]
    box(0,104,1320,279,'#eef5f8')
    text(30,133,'DEVELOPMENT TIMELINE    /    27–28 DEC 2026    /    NEW YORK',11,ink,'bold')
    text(1290,133,'Selected milestones in commit order',11,muted,align='right')
    for j, (idx, label) in enumerate(timeline):
        row, col = divmod(j,9)
        x, y = 88 + col*143, 196 + row*106
        if col < 8:
            box(x, y-1, 143, 2, '#96b7c6')
        color = live if row else win
        ax.scatter([x],[y],s=81,color=color,zorder=4)
        text(x,y-21,events[idx]['when'][11:16] if idx is not None else '28 Dec',11,color,'bold','center')
        text(x,y+25,label,10.8,ink,'bold','center')
    for x, title, color in [(30,'CHECKPOINT',muted), (306,'FIGHTS',muted), (335,'WIN RATE',win),
                             (673,'SURVIVAL',live), (1010,'REFERENCE',muted)]:
        text(x, 425, title, 11, color, 'bold', 'right' if x == 306 else 'left')
    text(1290, 425, 'Δ W / S   (pp)', 11, muted, 'bold', 'right')
    y = 449
    for group, entries in groups:
        box(0, y+3, 1320, 36, '#e1edf3')
        text(30, y+21, group.upper(), 11, ink, 'bold')
        y += 44
        for i, r in enumerate(entries):
            if i % 2:
                box(0, y, 1320, 34, '#f5f8fa')
            text(30, y+17, r['label'], 11.5)
            text(306, y+17, f"{r['fights']:,}", 11, muted, align='right')
            diff = []
            for label, x, color in [('wins',335,win), ('survived',673,live)]:
                v = r[label]/r['fights']
                box(x, y+11, 231, 12, '#e4eaf0')
                box(x, y+11, v*231, 12, color)
                text(x+306, y+17, f'{v:.1%}', 11.5, color, 'bold', 'right')
                if 'prior' in r:
                    old = r['prior'][label]/r['fights']
                    box(x+231*old-1.4, y+6, 2.8, 22, '#102939')
                    diff.append(f'{(v-old)*100:+.2f}')
            text(1010, y+17, r.get('baseline', '—'), 10.5, muted)
            text(1290, y+17, ' / '.join(diff) or '—', 10.5, ink, align='right')
            y += 34
    box(0, y+6, 1320, 68, '#e1edf3')
    text(30, y+29, 'ENTANGLE TRAINING', 11, ink, 'bold')
    text(30, y+53, 'Change vs pressure', 11, muted)
    for i, r in enumerate(load('freeze-training')):
        x = 320 + i * 490
        text(x, y+29, f"G{i+1}   {r['pairs']} pairs    ·    {r['impacts']} impacts", 11.5, ink, 'bold')
        text(x, y+53, f"{100*r['wins']/r['pairs']:+.2f} pp wins     {100*r['survival']/r['pairs']:+.2f} pp survival", 11, muted)
    y += 79
    text(30, y+24, 'Bars run from 0 to 100%. Black markers show reference rates. Changes use unrounded counts.', 11.5, muted)
    text(30, y+48, 'G = generation. Training and validation rows are separate from held-out results. Rates include both seats where available.', 10.5, muted)
    fig.savefig(HERE/'training-history.png')
    plt.close(fig)


def notes(data):
    lines = ['# PvP training history', '',
             '![Win and survival by checkpoint](training-history.png)', '',
             'Compare rates within each shared panel. Enemy mix, gear, retreat rules, starting depth and safety coverage changed between studies. The bars pool the counts reported for each benchmark. The black marks show its own comparison policy. Click a row for its original data.', '',
             '## Source counts', '',
             '| Checkpoint | Fights | Wins | Survived | Reference | Wins | Survived |',
             '| --- | ---: | ---: | ---: | --- | ---: | ---: |']
    timeline = ['## Development timeline', '',
                'Commit times on 27 December 2026 in New York. The graph highlights selected milestones. The table includes all 31 earlier commits tagged with the issue.', '',
                '| Time | Milestone |', '| --- | --- |']
    for event in load('milestones'):
        url = 'https://github.com/notdiogenes/rs-sdk/commit/'+event['sha']
        timeline.append(f"| {event['when'][11:16]} | [{event['title']}]({url}) |")
    timeline += ['| 28 Dec | [Combat style and walk-under](STYLE.md) |', '']
    lines[lines.index('## Source counts'):lines.index('## Source counts')] = timeline
    for r in data:
        old = r.get('prior', {})
        lines.append(f"| [{r['label']}]({r['source']}.json) | {r['fights']:,} | {r['wins']:,} | "
                     f"{r['survived']:,} | {r.get('baseline','—')} | {old.get('wins','—')} | {old.get('survived','—')} |")
    lines += ['', '## Reading the comparisons', '',
              '- Mobile and loadout G1 and G2 are validation results for varied opponents and self-play. The mobile counts come from 864 archived validation fights and reproduce all six [saved utility scores](mobile-model.json). [Mobile](MOBILE.md) · [Loadouts](LOADOUTS.md)',
              '- The [tick retrospective](tick_history.py) tests the starting table and four [saved generations](tick-model.json) against seven fixed opponents, three kits, three safeties and two seats on seeds 2352001–2352016. Every version sees identical assignments. The original [G4 release test](TICK.md) used 64 other seeds.',
              '- The two [style searches](TRIBRID.md) compare candidates with the initial rules. The four [Q generations](TRI-RL.md) share one validation set. Forecast tests use their own arena comparisons.',
              '- [Field G1 and G2](FIELD.md) show the tactics selected on training fights. The independent field test follows them. The [two Entangle training generations](freeze-training.json) recorded changes in win and survival counts against pressure, so the chart footer reports those differences. [Freeze study](FREEZE.md) · [Safety 50 replication](SAFETY50.md)',
              '- The [pursuit training rows](pursuit-training.json) cover paired post-impact choices. The [standard and early-retreat panels](PURSUIT.md) and [normal specialist study](RUNNER-NORMAL.md) cover whole fights. Only the early-retreat panel advances the retreat threshold and changes the cast rule.',
              '- [Walking under](WALK.md) shows in-sample choices over four delays per adjacent impact for each generation. Each held-out delay uses the same 384 seeds and both seats. The reference keeps ordinary pressure after Entangle.',
              '- [Adaptive walking](ADAPTIVE.md) compares in-sample follow-up decisions with fixed late timing. The last three rows share 4,608 fresh starts repeated at four delays. The paired estimates resample the 384 seeds.',
              '- [Five forecasts](OPPONENT.md) measures the combined challenger against adaptive walking on the same 2,304 starts. The predictor scores use a separate scale from fight outcomes.',
              '- [Isolated interventions](ISOLATION.md) use a common 120-seed panel plus expanded safety 50 escape coverage. The final follow-up uses the combined policy as its reference and was chosen after inspecting individual results.',
              '- [Safety 50 escape confirmation](CONFIRMATION.md) uses fresh starts with both seats. The two bars compare frozen policies against all five interventions on the same starts.',
              '- [Early pursuit and interception](INTERCEPT.md) compares [early pursuit](intercept-results.json) and [retreat signals](intercept-signal-results.json) with adaptive walking. The last row in each panel is the latest model. Prev marks its predecessor. Best uses wins plus 0.8 times survivals within each panel.',
              '- [Matched interception](MATCHED.md) repeats the frozen models on fresh seeds. The final group includes only first offers under retreat signals. The actions are experimental controls.',
              '- [Queued Entangle](QUEUE.md) compares five unchanged models, then two casting variants of retreat signals. The last group forces the same initial bind intent at each first signal. Only the frozen models enter the model ranking.',
              '- [Post-freeze damage](POSTFREEZE.md) keeps the original retreat-signals policy as a control. The previous and latest rows both retry Entangle after prayer. Best uses the full-panel safety score. The learner trains on 24-tick damage differential.',
              '- [Press or return](RELEASE.md) retains recovery and the previous impact choice. The last three rows are restricted to actual opportunities to return underneath. Always press is a paired control. The early-retreat diagnostic is separate.',
              '- [One attack](STRIKE.md) compares nine models on the ordinary panel. Its two timing comparisons show eligible first covers and confirmed retreat orders separately.',
              '- [Combat style](STYLE.md) ranks ten models on 768 seeds. A separate repeat compares two models on another 768 seeds. Both stress panels stand alone. Within each weapon pair the black markers show staying out from the same first cover.',
              '', '## Reproduce', '',
              'With the [benchmark setup](README.md), run the following commands from the repository root. Rendering needs Matplotlib. The tick replay uses a fresh output directory.', '',
              '```sh', 'python3 control/bench/pvp/tick_history.py /tmp/rs-tick-history',
              'cmp /tmp/rs-tick-history/tick-history.json control/bench/pvp/tick-history.json',
              'python3 control/bench/pvp/history.py', '```', '']
    (HERE/'HISTORY.md').write_text('\n'.join(lines))


if __name__ == '__main__':
    rows = history()
    notes(rows)
    plot(rows)
