# Eel Oil

The checkpoint requires one blamish oil (1582), the `eel-rod` handoff, and the verified saved state after reload. [Source selection and earlier diagnostics](201-eel-oil-source-review.md)

## Campaign 239622659381195 progress

The 37-case run at 400 ms started on [`2d7d4ac`](https://github.com/notdiogenes/rs-sdk/commit/2d7d4acc87e6ff9231744af584403407fad41aed). The last confirmed checkpoint has **12 passes and one failure**. Qualification is pending the full result.

| Observation | Result |
| --- | --- |
| Clean control, held supplies, bank withdrawals, ingredient conversion and the Canifis oil drop | Verified live effects and saved reloads. |
| First Entrana pile, fixture `78473575683653` | The arrival at `(2808,3344,0)` was followed by a suppressed cast at tick 238 and one vial acquired from the exact pile at tick 244. The subsequent generic route from Entrana to the fountain exhausted the fixed-transition search at tick 287 near `(2878,3332,0)`. |
| Ferry follow-up | [`eb83fd5`](https://github.com/notdiogenes/rs-sdk/commit/eb83fd561a4462b983e7fe9c36b8e87cbacd2ba4) routes through the existing Port Sarim ferry before mainland water and shop travel. The first-pile diagnostic was started on the follow-up candidate. The first switch diagnostic stopped while attaching its local client. |
| Glider recovery | The SDK regression verifies walking after an unconfirmed glider departure from the unchanged approach. A separate targeted world was started for the local gameplay check. |

The original campaign is pinned to its original inputs. Keep the follow-up receipts separate.