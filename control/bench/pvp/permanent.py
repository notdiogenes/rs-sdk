"""Run, resume and verify the local v1 historical arena at safety 50."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import field_rl
import hybrid
import pivot
from permanent_pool import CELLS, FIELD, HERE, roster

VERSION = 1
COUNT = 4
FIRST = 1205000000
BLOCKS = ('reference', 'confirmation')
BASE = HERE / 'benchmark-v1'
MANIFEST_SHA256 = '43c97802619d479add9e94815689e05c188ee76cfe2b48d870628ff65193316d'


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()


def digest(value):
    return hashlib.sha256(encode(value)).hexdigest()


def fixtures(cell):
    pool = roster(cell.endswith('30'), cell.startswith('deathmatch'))
    hashes = {name: digest(actor) for name, actor in pool.items()}
    return {hashes[name]: actor for name, actor in pool.items()}, hashes


def first_seed(cell, block, first=FIRST):
    if first != FIRST and not FIRST+40000 <= first <= 2_147_400_000:
        raise ValueError('Choose a disjoint seed range beyond v1')
    base = FIRST if block == 'reference' else first
    return base + 10000*CELLS.index(cell) + 1000*BLOCKS.index(block)


def schedule(cell, actors, hashes, names, block, first=FIRST):
    start = first_seed(cell, block, first)
    rivals = {name: actors[hashes[name]] for name in FIELD}
    candidates = {n: actors[n] for n in names}
    games, networks = pivot.schedule(start, COUNT, candidates, rivals,
                                     cell.endswith('30'), cell.startswith('deathmatch'))
    for game in games:
        game['recordDamage'] = True
        plan = game['mobile'][game['side']]
        if 'legacyMeal' in plan:
            game['legacyMeal'] = plan['legacyMeal']
    return games, networks


def compact(game, result):
    row = hybrid.record(game, result)
    stats = result.get('stats')
    impact = int(bool(stats and stats[game['side']]['impacts']))
    return [row['seed'], row['rival'], row['side'], row['ticks'], row['result'],
            *row['dead'], *row['direct'], *row['poison'], impact]


def compressed(rows):
    return gzip.compress(b''.join(encode(r) + b'\n' for r in rows), mtime=0)


def play(root, jobs, load=fixtures, first=FIRST):
    """Skip completed files and collapse identical opponents before engine work."""
    if not 1 <= jobs <= 9:
        raise ValueError('Expected 1 to 9 workers')
    root.mkdir(parents=True, exist_ok=True)
    for cell in CELLS:
        actors, hashes = load(cell)
        for block in BLOCKS:
            folder = root / cell / block
            folder.mkdir(parents=True, exist_ok=True)
            marker = folder/'schedule.json'
            frozen_field = {n: hashes[n] for n in FIELD}
            contract = encode([VERSION, COUNT, first_seed(cell, block, first), frozen_field])
            if marker.exists() and marker.read_bytes() != contract:
                raise ValueError('Different schedule in resume directory')
            if not marker.exists():
                marker.write_bytes(contract)
            names = []
            for n in actors:
                if (folder/n).exists():
                    validate(cell, block, read_rows(folder/n), hashes, first)
                else:
                    names.append(n)
            for i in range(0, len(names), 24):
                group = names[i:i+24]
                games, nets = schedule(cell, actors, hashes, group, block, first)
                aliases = {}
                for foe in FIELD:
                    aliases.setdefault(hashes[foe], []).append(foe)
                games = [g for g in games if g['rival'] == aliases[hashes[g['rival']]][0]]
                print(cell, block, len(group), len(games), flush=True)
                rows = {n: [] for n in group}
                for game, result in field_rl.episodes(root, games, jobs, size=4000, networks=nets):
                    row = compact(game, result)
                    for foe in aliases[hashes[game['rival']]]:
                        rows[game['candidate']].append([row[0], foe, *row[2:]])
                for name, data in rows.items():
                    tmp = folder / (name+'.tmp')
                    tmp.write_bytes(compressed(validate(cell, block, data, hashes, first)))
                    tmp.replace(folder / name)


def pack_actors(actors):
    """Intern shared networks without modifying the original policies."""
    weights, players = {}, {}
    for key, (kit, original) in actors.items():
        plan = dict(original)
        if 'network' in plan:
            net = plan.pop('network')
            uid = digest(net)
            weights[uid] = net
            plan['network'] = uid
        players[key] = (kit, plan)
    return encode(dict(players=players, networks=weights))


def unpack_actors(raw):
    obj = json.loads(raw)
    for kit, plan in obj['players'].values():
        if 'network' in plan:
            plan['network'] = obj['networks'][plan['network']]
    return obj['players']


def snapshot(directory, build=fixtures):
    """Pin the actual kit plus decision weights, including per-cell fallbacks."""
    directory.mkdir(exist_ok=False)
    data = {}
    for cell in CELLS:
        actors, hashes = build(cell)
        payload = pack_actors(actors)
        (directory / (cell+'.json.gz')).write_bytes(gzip.compress(payload, mtime=0))
        data[cell] = dict(players=hashes, sha256=hashlib.sha256(payload).hexdigest())
    manifest = dict(version=VERSION, safety=50, first=FIRST, seedsPerCellPerBlock=COUNT,
                    opponents=list(FIELD), cells=data)
    (directory/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')


def frozen(cell, directory=BASE):
    spec = (directory/'manifest.json').read_bytes()
    if directory == BASE and hashlib.sha256(spec).hexdigest() != MANIFEST_SHA256:
        raise ValueError('Historical manifest changed. Create a new version.')
    manifest = json.loads(spec)
    if (manifest['version'], manifest['safety'], manifest['first'], manifest['seedsPerCellPerBlock'],
        manifest['opponents']) != (VERSION, 50, FIRST, COUNT, list(FIELD)):
        raise ValueError('Changed benchmark schedule')
    entry = manifest['cells'][cell]
    raw = gzip.decompress((directory/(cell+'.json.gz')).read_bytes())
    if hashlib.sha256(raw).hexdigest() != entry['sha256']:
        raise ValueError('Changed checkpoint archive')
    actors = unpack_actors(raw)
    hashes = entry['players']
    if set(hashes.values()) != set(actors) or any(digest(v) != k for k, v in actors.items()):
        raise ValueError('Invalid fighter fingerprints')
    return actors, hashes

def validate(cell, block, rows, hashes, start=FIRST, opponents=FIELD, *, explicit_seed=None, allow_timeout=False):
    low = first_seed(cell, block, start) if explicit_seed is None else explicit_seed
    keys = {(seed, rival, seat) for seed in range(low, low+COUNT)
            for rival in opponents for seat in (0, 1)}
    seen = {}
    for row in rows:
        seed, rival, side, ticks, end, dead, other, out, taken, poison, received, impact = row
        timeout = allow_timeout and end == "timeout" and ticks == 3000
        key = seed, rival, side
        if (type(seed) != int or type(side) != int or key not in keys or
                type(ticks) != int or ticks <= 0 or type(dead) != bool or type(other) != bool or
                any(type(n) != int or n < 0 for n in (out, taken, poison, received, impact)) or
                impact > 1 or (not timeout and end not in ('draw', 'exit', 'ko')) or (end == 'ko') != (dead or other) or
                (cell.startswith('deathmatch') and not timeout and end != 'ko') or (cell == 'escape1' and end == 'draw')):
            raise ValueError(f'Invalid or duplicate finish in {cell}/{block}: {key}')
        keys.remove(key)
        if seen.setdefault((seed, hashes[rival], side), row[3:]) != row[3:]:
            raise ValueError('Inconsistent alias result')
    if keys:
        raise ValueError(f'Missing {len(keys)} results')
    return sorted(rows)


def read_rows(path):
    with gzip.open(path) as stream:
        return [json.loads(r) for r in stream]


def archive(root, directory=BASE, build=frozen, start=FIRST):
    """Make one deterministic, anonymous file per cell and block."""
    hashes = {}
    for cell in CELLS:
        _, ids = build(cell)
        for block in BLOCKS:
            data = []
            for key in sorted(set(ids.values())):
                rows = read_rows(root/cell/block/key)
                data.extend([key, *row] for row in validate(cell, block, rows, ids, start))
            name = f'{cell}-{block}.jsonl.gz'
            payload = compressed(data)
            (directory/name).write_bytes(payload)
            hashes[name] = hashlib.sha256(gzip.decompress(payload)).hexdigest()
    (directory/'checksums.json').write_text(json.dumps(hashes, indent=2)+'\n')
