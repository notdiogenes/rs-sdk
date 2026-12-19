from pathlib import Path
import os,sys
root=Path(__file__).resolve().parents[4]
sys.path.insert(0,str(root/'control/bench/script-project'))
from local_game import LocalGame
out=Path(sys.argv[1]).resolve()
out.mkdir(exist_ok=False)
game=LocalGame(root,root,os.environ.get('BUN', 'bun'),out,None,'chaeldartest')
seed={'position':{'x':3153,'z':9578,'level':0},'inventory':[{'id':4155,'count':1}], 'skills':{'Attack':99,'Strength':99,'Defence':99,'Hitpoints':99,'Prayer':99,'Slayer':71},'varps':{'394':0,'395':55,'147':6,'176':10}}
with game.started(seed):
 task=game.start_script('control/tasks/chaeldar-assignment.ts')
 status=task.wait()
 print('status',status)
 print((out/'task.log').read_text()[-12000:])
