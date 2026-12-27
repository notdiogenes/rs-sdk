# Waterfall Quest — #232

[Child handoff](https://github.com/notdiogenes/rs-sdk/issues/232) · [Parent #227](https://github.com/notdiogenes/rs-sdk/issues/227) · [Shared resolver #216](https://github.com/notdiogenes/rs-sdk/issues/216)

The [manifest](suite.json) records the seven active checkpoints, a separate settled-completed guard, six adjacent pairs and the end-to-end contract. Refer to the [stage matrix](stage-reports/README.md) and [item source matrix](items.md). Fresh means the runner produced a complete, unfiltered 400 ms campaign for that cohort. The seeded and lockstep evidence below earns no gate credit.

```sh
# From repository root, with pinned dependencies installed and the local pack
# built. Use a distinct private output directory for each attempt.
python3 control/bench/script-project/main.py run \
  control/bench/projects/waterfall-quest/suite.json completed /tmp/waterfall-completed-fresh \
  --candidate "$PWD" --engine "$PWD" --realtime
```

For a targeted replay, use `pillars --lockstep --seed 232 --case shortage` in place of `completed` and `--realtime`, or select `--realtime --seed 232 --case shortage` for a native-clock diagnostic. The manifest keeps unresolved scenarios null, not inapplicable. Qualification of the full route requires the remaining individual and pair contracts.
