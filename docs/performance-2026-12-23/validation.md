# 2026-12-23 — controlled Fleet Desk validation

## Agent handoff — start here

Status at 11:22 EST: fix deployed and runtime restarted; baseline passed; three candidate attempts rejected, so sustained after qualification remains blocked. Fleet Desk remains live and its controller has completed and advanced plans. Do not interpret the short qualification or live monitor snapshot as a completed 30-minute comparison.

- Main / deployed web and all 11 resumed activity revisions: `10f0b34be6931811f1419b165a9288439ce5cea4`.
- [Fix and benchmark harness](https://github.com/notdiogenes/rs-sdk/commit/10f0b34be6931811f1419b165a9288439ce5cea4).
- Benchmark before: `bab2d0eaf13d793d11a63c0f860abb5da1c90417`; after: `673762ba6b71ae9dbfc80245d43c427b29077c5a`. The subsequent fix only changes the snapshot archive/planner transport and tests plus the common benchmark harness, which is identical in both checkouts. No shared toolkit planner is started in the benchmark.
- Started 10:20:53 EST. 60 seconds active warmup followed by 1,800 measured seconds per revision, serially to avoid interference. Do not use parallel trials. The 400-ms isolated local game world runs nine accounts using walk, bank, cook, two fish and four Hero-pickpocket profiles. Maxed melee accounts, embedded Rust Lite/gateway and SDK task host, audit on, initial and replenished supplies. The raw sampler reads CPU ticks and RSS for adapter, Rust worker and SDK host, counting distinct PIDs once. CPU is percent of one core. The local engine, harness and production shared route planner are excluded.
- Driver, logs and raw samples live in the task workspace under `controlled-20261223`. Driver is `run-controlled-benchmarks.sh`. Inspect handoff.txt and both final result records, confirm exit status zero / workload sustained / complete sample and patch evidence, compute delta, retain raw samples and record any failure.

## Local regression checks

Bun 1.3.14. 42 goal progression tests, 46 focused performance tests, and 4 targeted storage/planner/audit regression tests passed (0 failures). Root and webclient TypeScript checks exited successfully. The four targeted tests include deterministic cache-shortage retry using actual archive extraction, pinned cache separation and TCP integration coverage of listener restart and planner reload.

The archive stream originally produced unhandled EPIPE on repeated fixture teardown; the fix uses a kernel pipe with pipefail, preserving real tar failures and cleanup. This environment reports EPERM binding Unix sockets, and does not permit the real bounded tmpfs mount fixture. The original Unix and mounted-storage tests remain in the suite (not relabeled passed). A separate [verification workflow](https://github.com/notdiogenes/rs-sdk/commit/f82b311886bc903dc26819ff7499f0ac7cc2db7b) is set up for a compatible GitHub Actions runner; the workflow query returned no runs as of 10:25 EST.

## Fleet Desk live observations (EST)

Source: authenticated [Fleet Desk](https://35-174-14-23.sslip.io/bots).

- 10:23:51 before today's controlled runtime restart: 11 running accounts; 22 patch streams, all zero resyncs; 5 processes, fleet RSS 835 MiB, latest CPU 29.9%; monitor 60-sample mean CPU 22.4%, p95 29.9%, RSS mean 835 MiB, p95 839 MiB; host available memory 422 MiB. These are live snapshots, not matched before/after performance trials.
- 10:24: display revision `10f0b34be6`; A Wayfarer goal expanded correctly and the observed current grove selection linked to [run evidence](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Wayfarer&run=6a0af291-d7d4-4cf4-8ec2-da89c435f4a4&runPhase=&kind=all&before=32610346).
- User explicitly approved a controlled Bot Runtime restart. It was requested at 10:27 EST; the UI reported completion at 10:28. Plan status initially restored before all connections were live (not a completion signal by itself).
- 10:28:37: new route planner PID 343014, five fleet processes, fleet RSS 741 MiB, current CPU 28.0%, host available 582 MiB. 11 Lite → Gateway and 11 Gateway → SDK streams all patch; 22 individual stream rows have nonzero patch counts and zero resyncs.
- 10:29: roster fully populated with 11 running live descriptions and zero paused, attention and offline. Updates reports “All activities are current”, 11 current running entries all pinned to `10f0b34b`, plus the confirmed restart result. This completes deployment and plan-resume verification. No settings or plan definitions were changed.

Live monitor observations and local tests are distinct from the still-running serial controlled trials.

## Baseline result — qualified

Baseline completed at 10:52:06 EST (exit 0). 1,800.100 measured seconds, 1,765 samples, largest gap 1,116 ms. All nine roles had 4,500 measured ticks, 10,343 aggregate action attempts, 18 patch streams and no resyncs. Fleet CPU time-weighted mean 46.78% of one core (p95 81.06%, max 185.55%). Combined RSS mean 3,720.01 MiB (p95 3,787.52 MiB, max 3,872.42 MiB). See [before-result.json](before-result.json) and [before-samples.jsonl.gz](before-samples.jsonl.gz). Uncompressed sample SHA256: `acbc7411c0a094cbc9a6f4a13198398629194360d48c6dea57c2d049f2de088a`.

Candidate started after baseline teardown at 10:52:06 EST. Same harness files (SHA256 verified in handoff), same active fixture, different source-matched native Rust binary. No after comparison until candidate passes its full measurement window.

## First candidate — rejected, retry underway

At 11:11:35 EST the candidate exited with status 1: `Exited benchmark PID 739` in procfs counter sampling. Last complete sample represented 1,090.890 seconds (18.18 minutes), 1,066 samples, maximum gap 1,181 ms. Kernel log access was denied, so the process exit cause is unverified. The harness correctly rejected the measurement instead of recording it as a qualified 30-minute result. [Failure checkpoints](after-attempt1-checkpoints.log) and [raw failed-trial samples](after-attempt1-samples.jsonl.gz), uncompressed SHA256 `332c5885d5c0ba1414fa180c85a842422a69600051bfacbd69590cd440f165b1`.

Exploratory matched-prefix means over 1,090.890 seconds (time-weighted both): CPU 46.29% → 58.87% one core; RSS 3,714.74 → 3,442.19 MiB. This is not the requested 30-minute comparison and the candidate failed the process-continuity gate. The identical candidate was restarted at 11:12:12 with an additional passive process metadata and memory-availability diagnostic snapshot every five seconds, separate from the unchanged resource sampler. The original baseline remains valid.

## Candidate retry results — not qualified

| Candidate attempt | Measured elapsed | Samples | Result |
|---|---:|---:|---|
| 1 | 1,090.890 s | 1,066 | Exited benchmark PID 739, status 1 |
| 2 | 0 sampled seconds | 0 | Child exited during active game measurement, status 1 |
| 3 | 155.360 s | 108 | Child exited during active game measurement, status 1; largest sample gap 44,881 ms (gate 5,000 ms) |

Retries used the same revision, source-matched binary, identical harness SHA256 and same 60s/1800s/400ms configuration. The third attempt started with 7,178,056 KiB host available memory, but availability fell to a minimum of 1,224,224 KiB, and the passive diagnostic shows D-state processes and the 44.9-second sample gap. The second attempt's minimum availability was 1,247,888 KiB. Kernel log access was denied, so cause of child exit is **not established**. All three failed the qualification gate. Do not interpret the candidate prefix as evidence of a passed 30-minute benchmark or attribute process exits to a specific cause without further evidence. See [handoff timestamps and hashes](handoff.txt), [second attempt diagnostics](after-attempt2-diagnostics.log), [third attempt diagnostics](after-attempt3-diagnostics.log), [third attempt raw samples](after-attempt3-samples.jsonl), and the respective checkpoint logs.

### Exploratory comparison — equal 18.18-minute prefix, NOT a qualified 30-minute result

The last complete sample from the first candidate covered 1,090.890 seconds. Compare only this same elapsed duration of the successful baseline. CPU and RSS means/p95 weighted by sample elapsed time; max is actual maximum sample. See [matched-prefix.json](matched-prefix.json).

| Metric | Before | After, rejected | Relative change |
|---|---:|---:|---:|
| CPU mean (% one core) | 46.29 | 58.87 | +27.17% |
| CPU p95 (% one core) | 86.79 | 143.61 | +65.47% |
| CPU max (% one core) | 185.55 | 263.55 | +42.04% |
| RSS mean (MiB) | 3,714.74 | 3,442.19 | -7.34% |
| RSS p95 (MiB) | 3,786.16 | 3,702.36 | -2.21% |
| RSS max (MiB) | 3,872.42 | 3,922.66 | +1.30% |

The failed candidate had a higher measured CPU mean and p95 and lower sampled mean/p95 RSS during its incomplete prefix. It had no completed patch/resync or workload qualification record. These are descriptive results from one matched-duration prefix, not a causal estimate or production resource comparison. A fourth unchanged run in this execution environment was not attempted after the third failure.

## Final production follow-up — 11:20–11:22 EST

- The 11 plans originally resumed on `10f0b34be6` after restart. The last follow-up roster had eight running, one idle, two attention and zero offline. The current web revision was `7510df7b1c` from a separate Bank-selection commit on main; the verified fix `10f0b34be6` is its parent. No additional restart or plan mutations were performed.
- [A Wayfarer completion receipt](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Wayfarer&run=4668dcad-91ae-49e7-b763-0836f4dd1264&runPhase=&kind=key): the plan-step-finished milestone records observed base Fletching level 99 against the configured 99 target at 10:49:42; the worker was stopped and the plan is idle.
- [A Gypsy audit](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Gypsy&run=f5eea42b-3eb3-4088-975d-1f2af33d3bf6&runPhase=&kind=key) and [A Rover audit](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Rover&run=1e210e63-48c8-4431-a787-36641e408f22&runPhase=&kind=key): each cow-training task succeeded and advanced to Hill Giants on the deployed revision; each subsequently exited with “Varrock West Bank has no usable food for Hill Giants.” The controller correctly exposes the blocked combat goal. Supplies were not changed. Restock usable food and resume these plans when desired.
- [Fleet Desk monitor](https://35-174-14-23.sslip.io/bots) 11:22 EST: 11 Lite → Gateway and 8 Gateway → SDK patch, no full/pending, all 19 stream rows nonzero patches and zero resyncs, five fleet processes, one route planner PID 343014, mean CPU 17.9% one core and mean RSS 755 MiB over 60 samples. Host available 538 MiB, zero memory stalls. This differs from the 11-active-task workload before restart and cannot serve as the controlled before/after comparison.

## Remaining work

1. Run the same 30-minute candidate on an isolated, stable Linux runner with sufficient memory and process-exit diagnostics enabled. If changing execution host, reproduce the baseline on that host as well. Keep the original gates and compare only two qualified full windows. Investigate the observed CPU increase and candidate exit cause before claiming a performance win.
2. Execute the original Unix socket fixtures and real bounded-filesystem fixture in a compatible environment. The four TCP/deterministic storage regression counterparts passed, and the production runtime restarted successfully, but the original fixtures have not been executed. The verification branch Actions API returned no runs, including the latest pushed checkpoint.
3. Restock and resume the two blocked Hill Giants plans if the owner wants those activities resumed; the Fletching 99 goal is completed. The deployment itself has been verified with resumed plans, live output and audit receipts.
