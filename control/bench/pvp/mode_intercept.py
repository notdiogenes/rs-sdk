"""Frozen mode-specific counterplay, mid-fight interception and stair reacquisition."""
import reserve_split as prev
from reserve_split import bt, ct, ix, MODES

BASE=prev.BASE.parent/'mode-intercept'
TEST=bt.blocks(2051000000,48)
ARMS=('adaptive','reserveSplit','byMode','intercept','complete')
GROUPS={**prev.GROUPS,'extra22':('stairs16','stairs24'),'extra30':('stairs16','stairs24')}


def models(mode):
    old=prev.models(mode)
    base=old['reserve' if mode=='escape' else 'reserveSplit']
    late=dict(base,pressure=dict(base['pressure'],lateIntercept=True))
    return dict(adaptive=old['adaptive'],reserveSplit=old['reserveSplit'],byMode=base,
                intercept=late,complete=dict(late,reentry=True))


def blocks(group):
    return [spec for spec in TEST if group in ('combat','south') or spec[0].endswith(group[-2:])]


def audit():
    ct.audit((prev.TEST,[('escape22',2050000000,5)],TEST))


def schedule(group,c,s,n):
    return prev.schedule(group,c,s,n,policies=models(c[:-2]),names=GROUPS[group])


def run(folder,jobs):
    audit()
    for group in ('south','combat',*list(GROUPS)[2:]):
        p,g=bt.batch(folder/group,group,blocks(group),lambda *a:schedule(group,*a),jobs)
        print('Finished',group,len(g),p,flush=True)
