"""Compare all policy inputs, primary actions and side packets with Lite."""
import argparse
import json
from pathlib import Path
from arena import fleet_match, round_policy
from run import run
from mobile_compare import compare_arena
from compare import read


def entry(level,dm):
    gear,bot=fleet_match('adaptive',50,True,dm,mid=level==22)
    return [dict(kit,deep=True,deathmatch=dm) for kit in gear],round_policy(bot['policy'],dm)


def replay(root,level,dm,seed,runner=None,*,candidate=None):
    gear,plan=entry(level,dm)
    challenger=dict(plan)
    if candidate is None:
        del challenger['adaptive']
    else:
        plan = dict(plan, adaptive=candidate)
    out=root/str(seed)
    out.mkdir(parents=True,exist_ok=candidate is None)
    for mode in ('direct','arena'):
        if not (out/mode/'result.json').exists():
            run(out/mode,mode,seed,1,2,[50,50],mobile=[challenger,plan],gear=gear,runner=runner)
    result=compare_arena(out/'arena',out/'direct')
    _,frames=read(out/'direct')
    return dict(level=level,mode='deathmatch' if dm else 'escape',runner=runner,
                auxiliary=sum(len(f['extras'][1]) for f in frames),**result)


def suite(root, *, candidate=None, first=1853000000):
    results=[]
    for i,(level,dm,runner) in enumerate([(l,d,None) for l in (30,22) for d in (False,True)]+
                                          [(30,False,'immediate'),(22,False,'short')]):
        r=replay(root,level,dm,first+i,runner,candidate=candidate)
        print(r,flush=True)
        results.append(r)
    (root/'replay.json').write_text(json.dumps(results,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    suite(parser.parse_args().root.resolve())
