"""Check how much distinct behavior the historical opponent names represent."""
from itertools import combinations

from fixed_pursuit import BASE, MODES
from mode_intercept_referee import common


def compare(rows,panel="gate-field"):
    # Keep all measured fields except the opponent label. Compare both sides
    # of the v9 vs candidate benchmark before marking a pair equivalent.
    keys=[k for k in rows[0] if k!='rival']
    for m in MODES:
        field=[r for r in rows if r['panel']==panel and r['cell'].startswith(m)]
        rivals=sorted({r['rival'] for r in field})
        traces={a:{(r['seed'],r['side'],r['arm']):tuple(r[k] for k in keys)
                   for r in field if r['rival']==a} for a in rivals}
        for a,b in combinations(rivals,2):
            if traces[a].keys()!=traces[b].keys():
                raise ValueError('Unmatched opponents')
            yield dict(mode=m,first=a,second=b,starts=len(traces[a]),
                       identical=sum(v==traces[b][k] for k,v in traces[a].items()))


if __name__=='__main__':
    rows=common.read(BASE/'gate')
    print(common.csv_bytes(list(compare(rows))).decode(),end='')
