"""Import the same way as Bench, without unittest's own project search path."""
from pathlib import Path
import subprocess
import sys
import unittest


class ImportTests(unittest.TestCase):
    def test_adapter_after_loader_cleanup(self):
        project = Path(__file__).resolve().parent
        result = subprocess.run([sys.executable, '-B', '-I', '-c', """
from pathlib import Path
import sys
sys.path.insert(0, str(Path.cwd() / 'control/bench/script-project'))
from main import load_adapter
project = Path(sys.argv[1])
adapter = load_adapter(project / 'adapter.py')
assert str(project) not in sys.path
from coin_proof import return_balance
assert return_balance(11, 20, 150, 11, []) == []
from loose_head import verify
from pickaxe_race import verify_spawn
from meal_direct import verify_direct
from castle_match import exercise, verify_match
assert callable(exercise) and callable(verify_match)
assert all(callable(op) for op in (adapter.exercise, verify, verify_spawn, verify_direct))
""",str(project)],capture_output=True,text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
