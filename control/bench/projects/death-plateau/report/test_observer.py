"""Feed synthetic SDK frames to the private observer without starting a world."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest

HERE = Path(__file__).resolve().parent
SDK = """
export class BotSDK {
    getState() { return this.state; }
    handleMessage(frame) {
        const data = typeof frame === 'string' ? JSON.parse(frame) : frame;
        this.state = data.state ?? { ...this.state, ...data.changes };
        console.log('published', this.state.tick);
    }
    sendBankWithdraw(slot, amount) { return slot + ':' + amount; }
}
"""
FRAMES = """
import { BotSDK } from './sdk/index.ts';
const sdk = new BotSDK();
const initial = {
    tick: 10, inGame: true, skills: [{name:'Attack',experience:1}], inventory: [{id:3104,count:1},{id:3102,count:1}],
    questPoints: 0, questJournal: {8438:'in-progress'}, modalInterface: -1,
    bank: {isOpen:true,noteMode:false,items:[{slot:2,id:3102,count:1}]},
};
sdk.handleMessage(JSON.stringify({type:'sdk_state',sequence:1,state:initial}));
if (sdk.sendBankWithdraw(2,1) !== '2:1') throw Error('Changed bank action');
sdk.handleMessage({type:'sdk_state_patch',base:1,changes:{tick:11,inventory:[{id:3102,count:1}]},removed:[]});
sdk.handleMessage(JSON.stringify({type:'sdk_state_patch',base:2,changes:{tick:12,inventory:[]},removed:[]}));
sdk.handleMessage({type:'sdk_state',state:{...initial,tick:13,inventory:[],skills:[{name:'Attack',experience:75001}]}});
sdk.handleMessage({type:'sdk_state',state:{...initial,tick:14,questPoints:1,questJournal:{8438:'complete'},
    modalInterface:297,inventory:[{id:3097,count:1}],skills:[{name:'Attack',experience:75001}]}});
"""


class ObserverTest(unittest.TestCase):
    def test_hold_before_publish(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            (root / 'sdk').mkdir()
            (root / 'sdk/index.ts').write_text(SDK)
            shutil.copyfile(HERE.parents[4] / 'sdk/state-stream.ts', root / 'sdk/state-stream.ts')
            (root / 'frames.ts').write_text(FRAMES)
            for cut, last in [('none', 14), ('map', 10), ('combination', 11), ('award', 12)]:
                env = dict(os.environ, BOT_USERNAME='sp000000000', GATEWAY_URL='ws://127.0.0.1:10001',
                           RS_ACTIVITY_AUDIT='1', RS_DT_STOP='report', RS_REPORT_CUT=cut)
                proc = subprocess.run(['bun', '--preload', HERE / 'observe.mjs', 'frames.ts'],
                                      cwd=root, env=env, text=True, capture_output=True)
                self.assertEqual(proc.returncode, 0 if cut == 'none' else 86, proc.stderr)
                lines = proc.stdout.splitlines()
                self.assertEqual([int(l.split()[1]) for l in lines if l.startswith('published ')],
                                 list(range(10, last + 1)))
                events = [json.loads(l.split('] ', 1)[1]) for l in lines if l.startswith('[rs-activity-audit] ')]
                self.assertEqual(events[0]['id'], 3102)
                self.assertEqual([e['id'] for e in events if e['name'] == 'report-debit'],
                                 [3104] if cut == 'map' else [3104, 3102])
                if cut != 'none':
                    self.assertTrue(events[-1]['withheld'])
                    self.assertEqual(events[-1]['tick'], last + 1)


if __name__ == '__main__':
    unittest.main()
