# Death Plateau supply boundary probes

[Main issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) · [main stage matrix](../stage-reports/README.md) · [isolation manifest](suite.json)

Each fixture starts the normal quest controller with exactly one representative acquisition deficit, at the legal supply stage with the rest of Tenzing's kit. The audited boundary precedes the first secret-way action. It is a planned test exit, not quest completion. Reload must preserve all verified kit and the in-progress journal. These probes cover supply behaviors; they do not automatically qualify the main stage or adjacent pairs.

| Case | Result / proof | Contract |
| --- | --- | --- |
| raw-cook | [Lockstep pass](evidence/raw-cook/228/summary.json) | One raw trout from bank, observed before cooking; ten cooked at the boundary |
| smelt | [Lockstep pass](evidence/smelt/228/summary.json) | No banked iron bar, banked ore, observed successful smelt and exact bar |
| bread-shop | [Lockstep pass](evidence/bread-shop/228/summary.json) | Nine carried, no banked bread, one Baker acquisition, ten at handoff |
| catch | [Lockstep pass](evidence/catch/228/summary.json) | Nine cooked, no raw fish, carried rod and feathers; observe a fresh catch and cook |
| rod-shop | [Lockstep pass](evidence/rod-shop/228/summary.json) | No carried or banked fly rod; exactly one purchase before the catch |
| feathers | [Pinned lockstep pass](evidence/feathers/228/summary.json) | No carried or banked feathers; acquire sufficient tackle, observe catch and cook |
| clean | Main suite clean and stocked boundary checks separate | Full stock, no acquisition deficit |

Each source retains a concrete reason for the clock: item source, quantity and journal logic is exercised in lockstep. Actual shop stock outages, asynchronous dialogue/transaction races, contention and disconnect cases require separate timing review where applicable.

The initial feather run [failed the audit assertion](evidence/feathers/228-before/summary.json) because no independent feather-requirement milestone is emitted. The corrected assertion observes the chicken defeat, pickup, carried quantity before Lure and consumption. A [mutable-checkout replay](evidence/feathers/228-drift/summary.json) passed the case but failed the unchanged-revision check. The [detached replay](evidence/feathers/228/summary.json) passed both the case and input verification. No targeted result earns fresh cohort credit.
