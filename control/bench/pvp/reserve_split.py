"""Frozen Reserve + Split comparison in two seats, including real retreat attempts."""
import json

import counter_trials as ct
from counter_trials import bt, ix, MODES

BASE = ct.BASE.parent/'reserve-split'
ARMS = ('adaptive','reserve','split','reserveSplit')
OLD = json.loads((ct.BASE/'policies.json').read_text())
TEST = bt.blocks(2040000000,48)
# Same core seeds across rivals. Stairs require a dedicated worker at each depth.
GROUPS = {'combat': ('adaptive','double','turn'), 'south': ('immediate','late'),
          'stairs22': ('stairs',), 'stairs30': ('stairs',),
          'delayed22': ('stairsLate',), 'delayed30': ('stairsLate',)}


def models(mode):
    policies={a:OLD[mode][a] for a in ARMS[:-1]}
    split=policies['split']['pressure']['ice']['counter']
    policies['reserveSplit']=ct.variant(mode,'reserveSplit',guard=split['guard'],bait=split['bait'])
    return policies


def audit():
    ct.audit((TEST,))


def blocks(group):
    return [(c,s,n) for c,s,n in TEST if group=='combat' or
            (group=='south' or c.endswith(group[-2:]))]


def schedule(group,cell,seed,n,*,policies=None,names=None):
    m = cell[:-2]
    parent = OLD[m]['adaptive']
    rivals = dict(adaptive=dict(rivalPolicy=parent),
                  double=dict(rivalPolicy=parent,feint=dict(start=10,tiles=6,repeat=24,inward=True)),
                  turn=dict(panel='south',turnAt=15),
                  immediate=dict(panel='south'),
                  late=dict(panel='retreat',departure=48,rivalPolicy=parent),
                  stairs=dict(panel='stairs',departure=12),
                  stairsLate=dict(panel='stairs',departure=56),
                  stairs16=dict(panel='stairs',departure=16),stairs24=dict(panel='stairs',departure=24))
    games,nets=bt.games_for(cell,seed,n,policies or models(m),{k:rivals[k] for k in (names or GROUPS[group])})
    for g in games:
        if g['rival']=='immediate':
            g['breakaway']=dict(strategy='frontier',runner='immediate',prayer='reactive')
        kit=dict(ix.GOONDELF,deep=True,deathmatch=m=='deathmatch',studyLevel=int(cell[-2:]))
        if (g['safety']!=50 or g['gear']!=[kit,kit] or g['mobile'][0]!=g['mobile'][1]
                or nets[g['candidate']]!=nets['released']):
            raise ValueError('Unequal starts')
    return games,nets


def run(folder,jobs):
    audit()
    for group in GROUPS:
        path,games=bt.batch(folder/group,group,blocks(group),lambda *a:schedule(group,*a),jobs)
        print('Finished',group,len(games),path,flush=True)
