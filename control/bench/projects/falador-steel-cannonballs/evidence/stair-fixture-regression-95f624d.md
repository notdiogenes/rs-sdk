# Second stair fixture correction: regression checks

Candidate `95f624d21fe8eda0d1c6154b5972ddbed0a0e29c`; Python 3.12.16; Bun 1.3.14. Run in the isolated candidate checkout; no gameplay credit.

```
python3 -m unittest discover -s control/bench/script-project -p 'test_*.py'
Ran 40 tests in 13.872s
OK (skipped=2)
```

```
bun test control/tasks/falador-steel-plan.test.ts control/tasks/falador-steel-cannonballs.test.ts
24 pass
0 fail
Ran 24 tests across 2 files. [1.72s]
```

Current scoped verification accepted steel, cast, finish, steel--steel, steel--cast and cast--cast from prior qualified campaigns.
