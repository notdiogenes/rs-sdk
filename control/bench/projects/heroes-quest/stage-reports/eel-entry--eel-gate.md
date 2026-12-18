# Eel Entry → Eel Gate

## Issue 201 · December 18, 2026

The fresh campaign `20878794949033` verified 12 saves in four local worlds at 400 ms. All 12 include the Entry and Gate handoffs in one controller invocation and reload at (2923,9803,0) with journal stage 1 and 55 quest points. The recovery case was still running at this checkpoint. [Fresh checkpoint](../evidence/eel-entry--eel-gate-201-20878794949033-checkpoint-2.json)

The qualification runner accepted both parent receipts on candidate `bf8a34198dfeca707396c990854bd961883d1204`. The server tree was `4e74c8fd4e16fcf1a749da85fbe4dc23a499d630`, with Bun 1.3.14 and Python 3.12.16. [Entry receipt](../evidence/eel-entry-201-256100032402068.json) · [Gate receipt](../evidence/eel-gate-201-221144321235106.json)

### Partial-loss recovery in progress

| Event | Fresh fixture `264802867260096` | Exact replay `266228859910105` |
| --- | --- | --- |
| Native death tick | 220 | 204 |
| Native respawn tick | 227 | 211 |
| Ice gloves handoff tick on life two | 5855 | 4156 |
| Fire feather handoff tick on life two | 6296 | 4588 |
| Port Sarim handoff tick on life two | 6373 | 4662 |
| Last recorded stage at publication | Blamish oil | Blamish oil |

The replay selected the one unfinished fixture from interrupted campaign `61229274365928`. Both controllers reached the oil stage in their original invocations. The replay cycled through Taverley druids and the Lumbridge source after each unsuccessful guam drop check. The gate crossing and saved reload are pending for both recovery cases. [Interrupted campaign checkpoint](../evidence/eel-entry--eel-gate-201-61229274365928-checkpoint-4.json) · [Oil resolver](../../../../tasks/quests/heroes-quest/eel-oil.ts)
