"""Development order and explicit parent for each leaderboard row."""


def lineage(names):
    rows = {}

    def add(name, parent, family):
        if name in names:
            if name in rows or parent not in names:
                raise ValueError((name, parent))
            rows[name] = dict(parent=parent, family=family, order=len(rows)+1)

    def series(parent, family, *items):
        for item in items:
            add(item, parent, family)
            if item in names:
                parent = item

    series('script', 'Early melee', 'script', 'meal', 'mobileScript', 'mobile-g1', 'mobile-g2', 'mobile')
    for kit in ['low', 'random', 'bis']:
        series('mobile', 'Loadouts', *(f'{s}-{kit}' for s in
                                     ('league-g1', 'league-g2', 'league', 'guard', 'cover', 'tempo', 'balance')))
    add('bis', 'tempo-bis', 'Arena')
    for kit in ('monk', 'hide', 'mixed'):
        series('balance-random', 'Melee ticks', *(f'tick{i}-{kit}' for i in range(5)))
    add('mixed', 'tick4-mixed', 'Arena')
    series('mixed', 'Tribrid', 'triStart', 'tri-g1', 'tri-g2', 'tri', 'q-g1', 'q-g2', 'q-g3', 'q-g4', 'triQ')
    series('triQ', 'Field', 'field1', 'field2', 'field')
    series('triQ', 'Freeze', 'pressure', 'freeze', 'selective', 'pursuit', 'runner')
    series('runner', 'Walk', 'walk', 'fixed', 'adaptive')
    for name in names:
        if name.startswith('forecast-'):
            add(name, 'adaptive', 'Forecast')
    series('adaptive', 'Interception', 'early', 'signal', 'delay')
    series('signal', 'Cover', 'retry', 'postfreeze', 'release', 'strike', 'style', 'feint')
    series('feint', 'Hybrid', 'hybrid-hybrid', 'hybrid-probe', 'hybrid-advance', 'hybrid-guarded', 'frontier')
    add('hybrid-rush', 'hybrid-probe', 'Hybrid')
    for color in ('red', 'blue'):
        series('frontier', 'Co-op', color+'1', color+'2')
    series('red2', 'Red replies', 'redOpen', 'pivotRed', 'shortRed', 'tickRed',
           'distinctRed', 'holdRed', 'interveneRed')
    series('blue2', 'Blue replies', 'responseTrial', 'response', 'rush', 'pivot', 'short')
    add('darts', 'rush', 'Blue replies')
    series('rush', 'Blue replies', 'dynamic-gen0', 'dynamic-gen1', 'dynamic-gen2', 'dynamic',
           'held', 'explicit', 'once', 'intervene')
    for role, old, release in [('red', 'redOpen', 'popRed'), ('blue', 'intervene', 'popBlue')]:
        series(old, 'Self-play', *(f'population-{role}-g{i}' for i in range(4)), release)
    for role, old, release in [('redDM', 'popRed', 'redDM'), ('redEscape', 'popRed', 'redEscape'),
                               ('blue', 'popBlue', 'split')]:
        series(old, 'Split', *(f'split-{role}-g{i}' for i in range(3)), release)
    for family, old in [('wide', 'split'), ('depth', 'wide')]:
        series(old, family.title(), *(f'{family}-blue-g{i}' for i in range(3)), family)
    # The selected model's predecessor is the previous release, even if the
    # champion was an earlier generation. Alternatives compare to their leader.
    for name, old in dict(popRed='redOpen', popBlue='intervene', redDM='popRed',
                          redEscape='popRed', split='popBlue', wide='split', depth='wide').items():
        if name in rows:
            rows[name]['parent'] = old
    for name in names:
        if '-alt' in name:
            add(name, name.split('-alt')[0], 'Alternates')
    if rows.keys() != set(names):
        raise ValueError(set(names) ^ rows.keys())
    return rows
