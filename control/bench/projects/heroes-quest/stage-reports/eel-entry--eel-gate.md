# Eel Entry → Eel Gate

## Issue 201 · December 18, 2026

The fresh campaign `20878794949033` verified 12 saves in four local worlds at 400 ms. All 12 include the Entry and Gate handoffs in one controller invocation and reload at (2923,9803,0) with journal stage 1 and 55 quest points. The recovery case was still running at this checkpoint. [Fresh checkpoint](../evidence/eel-entry--eel-gate-201-20878794949033-checkpoint-2.json)

The qualification runner accepted both parent receipts on candidate `bf8a34198dfeca707396c990854bd961883d1204`. The server tree was `4e74c8fd4e16fcf1a749da85fbe4dc23a499d630`, with Bun 1.3.14 and Python 3.12.16. [Entry receipt](../evidence/eel-entry-201-256100032402068.json) · [Gate receipt](../evidence/eel-gate-201-221144321235106.json)

### Verified partial-loss recovery through Port Sarim

| Event | Fresh fixture `264802867260096` | Exact replay `266228859910105` |
| --- | --- | --- |
| Native death tick | 220 | 204 |
| Native respawn tick | 227 | 211 |
| Eel Entry handoff tick on life one | 62 | 64 |
| Suppressed gate action tick on life one | 187 | 187 |
| Lobsters retained at respawn | 3 | 3 |
| Ice gloves handoff tick on life two | 5855 | 4156 |
| Entrana arrival tick on life two | 6237 | 4538 |
| Fire feather handoff tick on life two | 6296 | 4588 |
| Port Sarim handoff tick on life two | 6373 | 4662 |
| Last recorded stage at publication | Blamish oil | Blamish oil |

The replay selected the one unfinished fixture from interrupted campaign `61229274365928`. The native death and respawn logs matched the suppressed gate action and three retained lobsters. The bench verification functions confirmed the Queen drop and glove pickup, the Entrana voyage, the fire-bird defeat and feather pickup, and the Port Sarim arrival at (3048,3234,0). Both arrivals held the feather with journal stage 1 and 55 quest points on life two in the original invocation. The pair scope was `742eadf22c94da24ee90b2de493511abb3e5c0682ea7fb0885b82ff5719d63a4`. [Glove and voyage verifier](../heroes_entrana.py#L78-L108) · [Feather and return verifier](../heroes_feather.py#L91-L163)

Both controllers reached the oil stage after the verified landing. The replay cycled through Taverley druids and the Lumbridge source after each unsuccessful guam drop check. At that checkpoint, the gate crossing and saved reload were pending for both recovery cases. [Interrupted campaign checkpoint](../evidence/eel-entry--eel-gate-201-61229274365928-checkpoint-4.json) · [Oil resolver](../../../../tasks/quests/heroes-quest/eel-oil.ts)

### Exact replay passed the saved gate handoff

Fixture `266228859910105` verified both handoffs in the original controller invocation. It reached Entry at tick 64, died at engine tick 204 and respawned at tick 211 with three lobsters. It recovered the kit and the dusty key from Velrak on life two. The gate handoff occurred at tick 17569. The checkpoint reloaded at (2923,9803,0) with 55 quest points and journal stage 1. [Replay receipt](../evidence/eel-entry--eel-gate-201-266228859910105-replay.json)

The matching archived campaign and this replay cover all 13 planned cases. The runner classified the exact seed result as a replay with zero fresh credit. At the time of the replay publication, the new campaign still needed its own partial-loss reload. [Historical coverage](../case-coverage.md) · [Fresh checkpoint](../evidence/eel-entry--eel-gate-201-20878794949033-checkpoint-2.json)

### Fresh pair qualification

Campaign `20878794949033` passed all 13 cases. Every case verified both handoffs in one invocation and reloaded at (2923,9803,0) with journal stage 1 and 55 quest points. The campaign ran at 400 ms in four isolated worlds on `bf8a34198dfeca707396c990854bd961883d1204`. [Verified campaign receipt](../evidence/eel-entry--eel-gate-201-20878794949033.json)

The empty-bank partial-loss case `264802867260096` died at engine tick 220 and respawned at tick 227 with three lobsters. The original invocation rebuilt the kit, reacquired the dusty key from Velrak, crossed gate 2623 at the handoff on tick 18683, and reloaded west of the gate on life two. The exact replay also saved at that tile on life two. [Fresh receipt](../evidence/eel-entry--eel-gate-201-20878794949033.json) · [Exact replay](../evidence/eel-entry--eel-gate-201-266228859910105-replay.json)

| Case | Fixture seed | Entry handoff tick | Gate handoff tick |
| --- | --- | --- | --- |
| `room-0` | `281012016365619` | 350 | 481 |
| `gate-side` | `239312060252416` | 59 | 183 |
| `room-1` | `33847103868689` | 59 | 195 |
| `eel-1590-bank` | `38683567304664` | 349 | 484 |
| `gate-walk` | `70009923131731` | 62 | 189 |
| `gate-zero` | `129464015670862` | 63 | 194 |
| `eel-1590-held` | `90549140309766` | 65 | 181 |
| `gate-death-partial-empty` | `264802867260096` | 62 | 18683 |
| `room-2` | `274109378691032` | 57 | 182 |
| `gate-rejected` | `117228122262009` | 63 | 204 |
| `clean` | `206622848524564` | 66 | 182 |
| `gate-target` | `209323607711070` | 61 | 204 |
| `gate-stale` | `112462533665618` | 63 | 196 |

Scoped verification accepted pair digest `742eadf22c94da24ee90b2de493511abb3e5c0682ea7fb0885b82ff5719d63a4` with the two current parent receipts. [Entry parent](../evidence/eel-entry-201-256100032402068.json) · [Gate parent](../evidence/eel-gate-201-221144321235106.json)
