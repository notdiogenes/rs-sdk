"""Bounded research only. Each controller has one private four-seed replica."""
from collections import Counter
from itertools import product
from math import dist, fsum
from pathlib import Path
from unittest.mock import patch

import numpy as np
import explore as x

a, m, w = x.a, x.m, x.w
ARMS = {"protection": ["current", "immediate", "protected"],
        "diversity": ["current", "independent", "diverse"]}
POP = ("independent", "diverse")


def pick(report, number, preset, parent):
    """Rank experimental methods, never individual checkpoints or weights."""
    arms = ARMS[preset]
    plan = report["plan"]
    panels = [c for c in report["checkpoints"] if c["design"]["generation"] == 32]
    if (report["phase"] != "review" or plan["number"] != number or plan["preset"] != preset
            or report["manifest"]["parent"] != parent or report["arms"] != arms
            or sorted(c["label"] for c in panels) != [f"{i}-32" for i in range(1,5)]):
        raise ValueError("Missing or incompatible discovery results")
    scores = {}
    for i, arm in enumerate(arms):
        if any(c["scores"][i]["games"] != 768 or (i and c["direct"][arm]["games"] != 256)
               for c in panels):
            raise ValueError("Short final panel")
        if i:
            scores[arm] = [sum(c["scores"][i]["outcomes"].get("win",0) for c in panels),
                           sum(c["direct"][arm]["kills"] for c in panels),
                           sum(c["scores"][i]["points"] for c in panels)]
    return max(scores, key=scores.get), scores


def prepare(root, source, plan):
    key = plan["preset"]
    number = plan["number"]
    base, origin, starts, archive, manifest = x.prepare(root, source, plan)
    results = {}
    if key == "confirmation":
        arms = ["current"]
        for offset, study in enumerate(ARMS, -2):
            previous = a.read(root.parent/f"study-{number+offset:03d}"/"review.json")
            method, results[study] = pick(previous,number+offset,study,manifest["parent"])
            arms.append(method)
    else:
        arms = ARMS[key]
    protocol = dict(methods=arms, rankings=results, implementation=w.sim.P.sha(Path(__file__)))
    w.frozen(root/"methods.json", protocol)
    return base, origin, starts, archive, dict(manifest, evolution=protocol)


def run(root, source, plan, workers, size, stop, replica, prepared):
    # Bind only in this replica process. Keep the archived Study 029 driver
    # byte-for-byte stable so its frozen file digests remain resumable.
    arms = prepared[-1]["evolution"]["methods"]
    with patch.dict(x.ARMS, {plan["preset"]: arms}), patch.object(x,"training",Search().train):
        x.run(root,source,plan,workers,size,stop,replica,prepared)


def resets(parent, seed):
    rng = np.random.default_rng(seed)
    family = [parent]
    for row in rng.choice(14,2,replace=False):
        noise = rng.normal(0,.45,33)
        for sign in (1,-1):
            weights = parent["arch"]["weights"].copy()
            weights[33*row:33*(row+1)] = (sign*noise).round(8).tolist()
            family.append(dict(parent,arch=dict(parent["arch"],weights=weights)))
    return family


def features(games):
    starts = [g for g in games if "scene" in g]
    flee = [g for g in starts if g["scene"]["kind"] in ("ambush","surprise","logout")]
    return [sum(g["first"] in x.en.HOLDS for g in starts)/len(starts),
            sum(g["first"] == "attack" for g in starts)/len(starts),
            sum(g["first"] == "walk" for g in starts)/len(starts),
            sum(g["end"] == "win" for g in flee)/len(flee),
            sum(g["end"] in ("escape","mutual") for g in games)/len(games),
            sum(g["dealt"] for g in games)/max(1,sum(g["ticks"] for g in games))]


def select_population(totals, vectors, diverse):
    # Each family keeps one descendant. Preserve the highest practice scorer.
    best = totals.index(max(totals))
    groups = [range(i,i+5) for i in (0,5,10)]
    if not diverse:
        return [max(g,key=totals.__getitem__) for g in groups]
    # Only trade up to two reward points per 40 bouts within a family.
    viable = [[i for i in g if totals[i] >= max(totals[j] for j in g)-2] for g in groups]
    def quality(slots):
        spread = sum(dist(vectors[i],vectors[j]) for i,j in
                     ((slots[0],slots[1]),(slots[1],slots[2]),(slots[0],slots[2])))
        return spread, sum(totals[i] for i in slots)
    return list(max((s for s in product(*viable) if best in s),key=quality))


def identity(p):
    return a.checkpoint_id(p["arch"])


class Search:
    def __init__(self):
        self.populations = {}
        self.ancestors = {}
        self.trials = {}

    def family(self, arm, parent, seed, g):
        if arm in POP:
            parents = self.populations.get(arm,[parent]*3)
            return [p for i,old in enumerate(parents) for p in m.proposals(old,seed+i)]
        if arm == "current":
            return m.proposals(parent,seed)
        if g%8 == 1:
            self.ancestors[arm] = parent
            return resets(parent,seed)
        family = m.proposals(parent,seed)
        if g%8 == 0:
            family = [self.ancestors[arm], *family[:4]]
        return family

    def select(self, arm, family, rows, g):
        n = 40 if arm in POP else 120
        if len(rows)*n != 600 or any(
                len(group)!=n or Counter(r["scene"]["kind"] for r in group if "scene" in r)
                != {s:n//10 for s in x.en.SCENES} for group in rows):
            raise ValueError("Unbalanced practice")
        totals = [round(fsum(x.rw.reward(r,"supplies") for r in group),12) for group in rows]
        slot = totals.index(max(totals))
        result = dict(totals=totals, ids=[identity(p) for p in family])
        if arm in POP:
            vectors = [features(group) for group in rows]
            kept = select_population(totals,vectors,arm=="diverse")
            self.populations[arm] = [family[i] for i in kept]
            result.update(kept=kept, behaviors=vectors)
        elif arm in ("protected","immediate"):
            if g%8 == 1:
                child = max(range(1,5),key=totals.__getitem__)
                trial = dict(ancestor=identity(family[0]), reset=identity(family[child]),
                             initialDelta=round(totals[child]-totals[0],12), rejected=slot==0)
                self.trials[arm] = trial
                result["start"] = trial
                if arm=="protected":
                    slot = child
            if g%8 == 0:
                child = max(range(1,5),key=totals.__getitem__)
                result["comparison"] = dict(self.trials[arm], descendant=identity(family[child]),
                                            finalDelta=round(totals[child]-totals[0],12),
                                            surpassed=slot!=0)
        winner = family[slot]
        result.update(slot=slot,policy=identity(winner),observed=x.metrics(rows[slot]))
        return winner, result

    def train(self, panel, root, label, seed, current, origin, base, rep, arms, stale, archive):
        g = int(label.split("-")[1])
        families = [self.family(arm,p,seed,g) for arm,p in zip(arms,current,strict=True)]
        pool = sum(families,[])
        w.frozen(root/f"proposals-{label}.json",[p["arch"] for p in pool])
        rows = [[] for p in pool]
        # Every policy sees the same first 40 fights. Single lineages get
        # another 80 per proposal. Population lineages each see 5 x 40.
        solo = [j for j in range(len(pool)) if j < 5*sum(arm not in POP for arm in arms)]
        if any(arm not in POP for arm in arms[len(solo)//5:]):
            raise ValueError("Population arms must follow single arms")
        panels = [(list(range(len(pool))),10),(solo,20)] if len(pool)>15 else [(solo,30)]
        for step,(indices,count) in enumerate(panels):
            actors = [pool[i] for i in indices]
            for opening in ([True,False] if rep%2 else [False,True]):
                prefix = "round-mono-pre" if opening else "round-night-combat"
                name = f"{prefix}-{label}-{step}"
                start = seed+step*80+(0 if opening else 40)
                size = len(actors)
                pairs = [(0,j+1) if opening else (j,size) for j in range(size)]
                games = panel("practice",name,start,count,count//10,
                              [origin]+actors if opening else actors+[base],pairs,opening=opening)
                for row in games:
                    rows[indices[row["actor"] if opening else row["trial"]]].append(row)
                w.finish(root/name,dict(games=len(games)))
        selected, winners = {}, []
        offset = 0
        for arm,family in zip(arms,families,strict=True):
            parent,record = self.select(arm,family,rows[offset:offset+len(family)],g)
            winners.append(parent)
            selected[arm] = record
            offset += len(family)
        w.frozen(root/f"selected-{label}.json",winners)
        return winners,dict(label=label,games=sum(map(len,rows)),selection=selected)
