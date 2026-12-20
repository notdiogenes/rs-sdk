# Falador steel and cannonballs coverage

The [suite](suite.json) declares 170 planned cases. A case can exercise several scenarios. The totals count it once. See the [test reports](test-reports/README.md) for observed gameplay and the [bench contract](../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios) for the required evidence.

| Cohort | Planned | Clean controls | Applicable scenarios |
| --- | ---: | --- | --- |
| `load` | 43 | `clean`, `transition-fresh` | [H01](#h01), [H02](#h02), [N01](#n01), [N02](#n02), [T01](#t01), [I01](#i01), [I02](#i02), [D01](#d01), [A01](#a01), [R01](#r01), [R02](#r02), [C01](#c01), [S01](#s01), [V01](#v01) |
| `steel` | 11 | `clean` | [I01](#i01), [I02](#i02), [A01](#a01), [R01](#r01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `cast` | 10 | `clean` | [I01](#i01), [I02](#i02), [A01](#a01), [R01](#r01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `deposit` | 9 | `clean` | [N01](#n01), [N02](#n02), [I01](#i01), [A01](#a01), [R01](#r01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `finish` | 11 | `clean` | [A01](#a01), [R01](#r01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `load--steel` | 10 | `clean`, `transition-fresh` | [H01](#h01), [H02](#h02), [N01](#n01), [N02](#n02), [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `load--cast` | 10 | `clean`, `transition-fresh` | [H01](#h01), [H02](#h02), [N01](#n01), [N02](#n02), [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `load--finish` | 10 | `clean`, `transition-fresh` | [H01](#h01), [H02](#h02), [I01](#i01), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `steel--steel` | 6 | `clean` | [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `steel--cast` | 6 | `clean` | [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `steel--deposit` | 7 | `clean` | [N01](#n01), [N02](#n02), [I01](#i01), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `cast--cast` | 6 | `clean` | [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `cast--deposit` | 7 | `clean` | [N01](#n01), [N02](#n02), [I01](#i01), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `deposit--load` | 10 | `clean`, `transition-fresh` | [H01](#h01), [H02](#h02), [N01](#n01), [N02](#n02), [I01](#i01), [I02](#i02), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `deposit--finish` | 12 | `clean` | [N01](#n01), [N02](#n02), [I01](#i01), [A01](#a01), [R02](#r02), [C01](#c01), [S01](#s01) |
| `end-to-end` | 2 | `clean` | [I01](#i01), [S01](#s01) |

## H01

Task switch

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `load--steel`, `load--cast`, `load--finish`, `deposit--load` | Scheduled | `transition-h01` |
| `steel`, `cast`, `deposit`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit` | Inapplicable | Entry is the active furnace cycle or carried output, not a switch from another task. |
| `finish` | Inapplicable | The finish entry already has the bank open. Inherited menus and clutter belong to load. |
| `deposit--finish` | Inapplicable | This edge resumes an existing production cycle, not a task switch at initial load. |
| `end-to-end` | Inapplicable | Release controls start fresh. Real inherited task menus are required in the separate load and load-pair gates. |

## H02

Late prior-task work

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `load--steel`, `load--cast`, `load--finish`, `deposit--load` | Scheduled | `transition-h02` |
| `steel`, `cast`, `deposit`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit` | Inapplicable | Task ownership does not switch here. Test late work where a new bank load begins. |
| `finish` | Inapplicable | No previous task replaces the current one inside finish. Late task work belongs at launch. |
| `deposit--finish` | Inapplicable | The same controller owns the final output and closure. No prior task is replaced here. |
| `end-to-end` | Inapplicable | Both release controls retain one owner until completion. Replaced task dispatch is tested at the load transitions. |

## N01

Wrong side or plane

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `deposit`, `load--steel`, `load--cast`, `deposit--load`, `deposit--finish` | Scheduled | `navigation-upstairs` |
| `steel--deposit`, `cast--deposit` | Scheduled | `navigation-climb-after-conversion` |
| `steel`, `cast`, `steel--steel`, `steel--cast`, `cast--cast` | Inapplicable | Start with the carried recipe at the furnace and stop at the conversion. The normal route has no walking leg here. Travel is tested at the bank transitions. |
| `finish` | Inapplicable | Open Falador East Bank is required on entry. No traversal to the bank inside finish. |
| `load--finish` | Inapplicable | This edge opens a bank from the booth and does not travel from a prior workstation. |
| `end-to-end` | Inapplicable | This full route starts on the normal bank floor. Wrong-plane recovery remains a gate on every traveling transition. |

## N02

Movement with no progress

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `deposit`, `load--steel`, `load--cast`, `steel--deposit`, `cast--deposit`, `deposit--load`, `deposit--finish` | Scheduled | `navigation-blocked-walk` |
| `steel`, `cast`, `steel--steel`, `steel--cast`, `cast--cast` | Inapplicable | Start with the carried recipe at the furnace and stop at the conversion. The normal route has no walking leg here. Travel is tested at the bank transitions. |
| `finish` | Inapplicable | The normal terminal action closes the bank in place. No movement leg is issued. |
| `load--finish` | Inapplicable | Entry is in reach of a Falador East booth. No walking leg to another stage. |
| `end-to-end` | Inapplicable | This release run tests the uninterrupted cycle. Accepted stalled walks are required on every traveling transition. |

## T01

Target contention

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `item-1265-bob`, `item-1265-dwarf-drop` |
| `steel`, `cast`, `deposit`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit` | Inapplicable | The Falador furnace and bank booths are static and not depleted by another player. |
| `finish` | Inapplicable | The bank is already open and stock is personal. No NPC, object or spawn is acquired. |
| `load--steel`, `load--cast`, `deposit--load` | Inapplicable | This transition uses private bank stock and a stationary furnace or booth. Contested supply acquisition is a separate load route. |
| `load--finish`, `deposit--finish` | Inapplicable | No consumable world target. Falador booths are shared and the final stock is personal. |
| `end-to-end` | Inapplicable | Release control has exact bank stock. No shared mining, shop or floor spawn on this route. |

## I01

Backpack boundary

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `full-steel-kit`, `ore-load-0-free`, `ore-load-2-free`, `ore-load-3-free`, `ore-load-4-free` |
| `steel`, `cast`, `steel--steel`, `steel--cast`, `cast--cast` | Scheduled | `repeat-0-free`, `repeat-1-free` |
| `deposit` | Scheduled | `bank-stack-0-free`, `bank-stack-1-free` |
| `load--steel`, `load--cast` | Scheduled | `full-inventory-to-first-conversion` |
| `load--finish` | Scheduled | `clutter-27`, `clutter-28` |
| `steel--deposit`, `cast--deposit`, `deposit--load` | Scheduled | `full-inventory-across-bank` |
| `deposit--finish` | Scheduled | `bars-27`, `bars-28` |
| `end-to-end` | Scheduled | `steel-to-cannonballs` |
| `finish` | Inapplicable | The terminal step has no slot requirement. Bag clearing and output transfers precede finish. |

## I02

Missing or exhausted supplies

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `item-1265-bank`, `item-1265-bob`, `item-1265-carried`, `item-1265-dwarf-drop`, `item-1265-equipped`, `item-1265-pickaxe-spawn`, `item-2353-bank`, `item-2353-carried`, `item-3-bank`, `item-3-carried`, `item-3-replacement`, `item-4-bank`, `item-4-carried`, `item-4-replacement`, `item-4-shop`, `item-440-bank`, `item-440-carried`, `item-440-mine`, `item-453-bank`, `item-453-carried`, `item-453-mine`, `item-995-bank`, `item-995-citizens` |
| `steel` | Scheduled | `death-empty`, `death-full`, `death-partial`, `item-2353-smelt` |
| `cast` | Scheduled | `death-empty`, `death-full`, `death-partial` |
| `load--steel`, `load--cast`, `steel--steel`, `steel--cast`, `cast--cast`, `deposit--load` | Scheduled | `death-between-steps` |
| `deposit` | Inapplicable | Deposit has a carried output entry and no input, tool, or consumable requirement. Recovery deposits retained stock. |
| `finish` | Inapplicable | The banked target is already satisfied. No item or equipment is needed, including after death. |
| `load--finish`, `deposit--finish` | Inapplicable | The terminal target is already in the bank or the bag. This edge must never acquire supplies. |
| `steel--deposit`, `cast--deposit` | Inapplicable | A deposit banks surviving product. There is no required tool or purchase before this handoff. |
| `end-to-end` | Inapplicable | The complete cycle uses stocked supplies. Empty-bank and replacement runs remain independent release requirements at load and loss checkpoints. |

## D01

Dialogue changes

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `item-3-replacement` |
| `steel`, `cast`, `deposit`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit` | Inapplicable | Uses item-on-furnace or bank controls directly. No dialogue choice is required. |
| `finish` | Inapplicable | Closing an open bank has no dialogue choices. |
| `load--steel`, `load--cast`, `deposit--load` | Inapplicable | This transition uses the direct bank UI. Shop or replacement dialogue is tested within acquisition at load. |
| `load--finish`, `deposit--finish` | Inapplicable | Opening a bank booth, banking stock and closing the modal involve no dialogue choice. |
| `end-to-end` | Inapplicable | Stocked production uses a furnace and bank booth, with no conversation choices. |

## A01

Accepted action, zero effect

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `deposit--load` | Scheduled | `action-retry-load` |
| `steel`, `load--steel`, `steel--steel` | Scheduled | `action-retry-steel` |
| `cast`, `load--cast`, `steel--cast`, `cast--cast` | Scheduled | `action-retry-cast` |
| `deposit`, `steel--deposit`, `cast--deposit` | Scheduled | `action-retry-deposit` |
| `finish` | Scheduled | `close-no-effect`, `close-rejected` |
| `load--finish` | Scheduled | `close-accepted`, `close-rejected` |
| `deposit--finish` | Scheduled | `action-retry-deposit`, `close-accepted`, `close-rejected` |
| `end-to-end` | Inapplicable | Each transfer and conversion is observed under normal dispatch. Inject dispatch failures in the corresponding checkpoint and pair gates. |

## R01

Effect happened, receipt delayed

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `action-interrupt-load` |
| `steel` | Scheduled | `action-interrupt-steel` |
| `cast` | Scheduled | `action-interrupt-cast` |
| `deposit` | Scheduled | `action-interrupt-deposit` |
| `finish` | Scheduled | `stop-after-close` |
| `load--steel`, `load--cast`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit`, `deposit--load`, `deposit--finish` | Inapplicable | A stop and second controller would invalidate a single-invocation pair. Use both qualified parent restart cases, and delay observations in flight here. |
| `load--finish` | Inapplicable | A restart is a second invocation. Parent interruption cases verify restarts. These pairs require one uninterrupted controller with an observed transfer and finish. |
| `end-to-end` | Inapplicable | The completion rerun follows a clean exit. Interrupted receipts require isolated restart fixtures at each mutating checkpoint. |

## R02

Stale state or client restart

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `action-interrupt-load`, `action-stale-load` |
| `steel` | Scheduled | `action-interrupt-steel`, `action-stale-steel` |
| `cast` | Scheduled | `action-interrupt-cast`, `action-stale-cast` |
| `deposit` | Scheduled | `action-interrupt-deposit`, `action-stale-deposit` |
| `finish` | Scheduled | `client-restart`, `stale-around-close` |
| `load--steel`, `steel--steel` | Scheduled | `action-stale-steel` |
| `load--cast`, `steel--cast`, `cast--cast` | Scheduled | `action-stale-cast` |
| `load--finish` | Scheduled | `stale-close` |
| `steel--deposit`, `cast--deposit`, `deposit--finish` | Scheduled | `action-stale-deposit` |
| `deposit--load` | Scheduled | `action-stale-load` |
| `end-to-end` | Inapplicable | These are clean completion and reload controls. Stale observations and mid-effect client restarts are separate checkpoint gates. |

## C01

Death, survival or partner disruption

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `deposit` | Scheduled | `death-twice` |
| `steel`, `cast` | Scheduled | `death-empty`, `death-full`, `death-partial`, `death-twice` |
| `finish` | Scheduled | `death-twice-at-close` |
| `load--steel`, `load--cast`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit`, `deposit--load` | Scheduled | `death-between-steps` |
| `load--finish`, `deposit--finish` | Scheduled | `close-death` |
| `end-to-end` | Inapplicable | These controls count exact supply and output conservation with no forced death. Separate native death and loss gates remain required for release. |

## Q01

Quest checkpoints and reward

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load`, `steel`, `cast`, `deposit`, `load--steel`, `load--cast`, `load--finish`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit`, `deposit--load`, `deposit--finish`, `end-to-end` | Inapplicable | This activity has no journal transition or quest reward. |
| `finish` | Inapplicable | Bank-stock confirmation neither advances a journal nor grants a quest reward. |

## S01

Work cycle and finish

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `cannonballs-complete-plus-0`, `cannonballs-complete-plus-1`, `full-steel-kit`, `ore-load-0-free`, `ore-load-2-free`, `ore-load-3-free`, `ore-load-4-free`, `steel-complete-plus-0`, `steel-complete-plus-1` |
| `steel`, `cast`, `steel--steel`, `steel--cast`, `cast--cast` | Scheduled | `repeat-0-free`, `repeat-1-free` |
| `deposit` | Scheduled | `bank-stack-0-free`, `bank-stack-1-free` |
| `finish` | Scheduled | `balls-at-target`, `balls-over-target`, `steel-at-target`, `steel-over-target` |
| `load--steel`, `load--cast` | Scheduled | `full-inventory-to-first-conversion` |
| `load--finish` | Scheduled | `clutter-27`, `clutter-28` |
| `steel--deposit`, `cast--deposit`, `deposit--load` | Scheduled | `full-inventory-across-bank` |
| `deposit--finish` | Scheduled | `bars-27`, `bars-28`, `exhausted-balls`, `exhausted-steel` |
| `end-to-end` | Scheduled | `steel-to-cannonballs` |

## V01

Runtime dependency

| Cohorts | Applicability | Cases or reason |
| --- | --- | --- |
| `load` | Scheduled | `pinned-worker` |
| `steel`, `cast`, `deposit`, `load--steel`, `load--cast`, `steel--steel`, `steel--cast`, `steel--deposit`, `cast--cast`, `cast--deposit`, `deposit--load` | Inapplicable | No worker checkout or data installation occurs at this checkpoint. Validate those at Fleet Desk launch. |
| `finish` | Inapplicable | No runtime asset is loaded specifically for closing an open bank. Test worker assets at launch. |
| `load--finish`, `deposit--finish` | Inapplicable | No pinned asset is loaded at the finish transition. Worker asset coverage belongs at startup. |
| `end-to-end` | Inapplicable | The release controls run an installed candidate. Missing-asset checks belong to Fleet Desk worker startup. |
