"""Fresh local qualification of Reserve + Split with both pursuit changes fixed."""
import json

import mode_intercept as study
import rapid_stairs as rapid
from mode_intercept import prev, MODES, bt, ct, ix

BASE=study.BASE.parent/'fixed-pursuit'
SOURCE=json.loads((study.BASE/'policies.json').read_text())
ARMS=('adaptive','reserveSplit','previous','fixed')
GATE=('v9','fixed')
TEST=bt.blocks(2060000000,48)
LEGACY={'field':bt.blocks(2060100000,32),
        'direct':bt.blocks(2060200000,128),
        'south':bt.blocks(2060300000,16,ix.CELLS[::2])}


def models(mode):
    p=SOURCE[mode]
    base=p['reserveSplit']
    fixed=dict(base,pressure=dict(base['pressure'],lateIntercept=True),reentry=True)
    return dict(adaptive=p['adaptive'],reserveSplit=base,previous=p['complete'],fixed=fixed)


def audit():
    ct.audit((prev.TEST,[('escape22',2050000000,5)],study.TEST,rapid.TEST_STAIRS,
              TEST,*LEGACY.values()))


def legacy(panel,c,s,n):
    policies=dict(v9=ix.V9,fixed=models(c[:-2])['fixed'])
    games,nets=ix.schedule(panel,c,s,n,policies)
    for g in games:
        g['encounter']['recordResources']=True
    return games,nets


def blocks(group):
    return [spec for spec in TEST if group in ('combat','south') or spec[0].endswith(group[-2:])]


def schedule(group,c,s,n):
    return prev.schedule(group,c,s,n,policies=models(c[:-2]),names=study.GROUPS[group])


def run(folder,jobs):
    audit()
    for panel,spec in LEGACY.items():
        path,games=bt.batch(folder/'gate'/panel,panel,spec,lambda *a:legacy(panel,*a),jobs)
        print('Completed',panel,len(games),path,flush=True)
    bt.batch(folder/'controls','controls',LEGACY['field'],field_controls,jobs)
    for group in study.GROUPS:
        path,games=bt.batch(folder/group,group,blocks(group),lambda *a:schedule(group,*a),jobs)
        print('Completed',group,len(games),path,flush=True)


def field_controls(c,s,n):
    # Diagnostic only. Same nine opponents and exact qualification openings.
    p=models(c[:-2])
    games,nets=ix.schedule('field',c,s,n,{k:p[k] for k in ('reserveSplit','previous')})
    for g in games:
        g['encounter']['recordResources']=True
    return games,nets
