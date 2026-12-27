"""Preserve public campaign evidence with exact inputs and no local account/log identifiers."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


def load(path):
    return json.loads(path.read_text())


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def state(snapshot):
    return dict(tick=snapshot['tick'], player={k:snapshot['player'][k] for k in
                ('worldX','worldZ','level','hp','isDead','lifeId')},
                journal=snapshot['questJournal'], points=snapshot['questPoints'],
                inventory=snapshot['inventory'], equipment=snapshot['equipment'],
                skills={s['name']:dict(base=s['baseLevel'],xp=s['experience']) for s in snapshot['skills']},
                dialog=snapshot['dialog']['isOpen'], modal=snapshot.get('modalInterface'))


def export(source, dest, pin):
    summary = load(source/'summary.json')
    tree = subprocess.check_output(['git','-C',pin,'rev-parse','HEAD^{tree}'],text=True).strip()
    revision = subprocess.check_output(['git','-C',pin,'rev-parse','HEAD'],text=True).strip()
    server_tree = subprocess.check_output(['git','-C',pin,'rev-parse','HEAD:server'],text=True).strip()
    if summary['candidate'] != revision or summary['engine'] != revision:
        raise ValueError('Pin does not match the recorded candidate and engine')
    dest.mkdir(parents=True,exist_ok=False)
    summary.pop('accountTag',None)
    write(dest/'summary.json',summary)
    write(dest/'coverage.json',load(source/'coverage.json'))
    if (source/'dependencies.json').exists():
        write(dest/'dependencies.json',load(source/'dependencies.json'))
    plan = load(source/'plan.json')
    plan.pop('accountTag',None)
    write(dest/'plan.json',plan)
    for path in sorted(source.glob('*/receipt.json')):
        raw=load(path)
        report={key:raw[key] for key in ('case','outcome','observation','reloadChecks',
                'error','elapsedMs','exerciseMs','gameVersion','saveSha256','checkpointSaveSha256','sdkCalls','caseDigest','simulation')
                if key in raw}
        for key in ('initial','final','reloaded'):
            if key in raw:
                report[key]=state(raw[key])
        report['originalReceiptSha256']=hashlib.sha256(path.read_bytes()).hexdigest()
        audit=path.parent/'task.log'
        if audit.exists(): report['auditLogSha256']=hashlib.sha256(audit.read_bytes()).hexdigest()
        report['scriptExits']=[dict(exit=s['exit']) for s in raw['scriptExits']]
        write(dest/(path.parent.name+'.json'),report)
    write(dest/'revision.json',dict(candidate=revision,gitTree=tree,engine=revision,serverTree=server_tree,
                note='Detached local candidate, recorded tree and input hashes identify the exact checkout.'))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('source','dest','pin'):
        parser.add_argument(name,type=Path)
    args=parser.parse_args()
    export(args.source,args.dest,args.pin)
