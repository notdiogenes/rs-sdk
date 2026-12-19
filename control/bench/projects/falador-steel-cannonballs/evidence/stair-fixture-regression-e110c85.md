# Stair fixture correction regression checks

Candidate `e110c85bf00c90b373a1ec2483c08896044a2500`; Python 3.12.16; Bun 1.3.14. Executed in the isolated candidate checkout. These are regression tests, not gameplay qualification.

```
python3 -m unittest discover -s control/bench/script-project -p 'test_*.py'
```

```
....ss..................................
----------------------------------------------------------------------
Ran 40 tests in 12.193s

OK (skipped=2)
```

```
bun test control/tasks/falador-steel-plan.test.ts control/tasks/falador-steel-cannonballs.test.ts
```

```
 24 pass
 0 fail
Ran 24 tests across 2 files. [1220.00ms]
```

Current scoped verification accepted archived steel, cast, finish, steel--steel, steel--cast, and cast--cast. Deposit and deposit--finish scope digests changed. Load requires a fresh full campaign.
