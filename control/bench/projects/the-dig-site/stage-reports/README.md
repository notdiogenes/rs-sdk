# The Dig Site stage and pair status

The [manifest](../suite.json) records the required effects, allowed successors and resume checks. Rows with unresolved scenarios have no final case total. “Wired” means the adapter accepts a fixture. See [test reports](../test-reports/README.md) for observed results.

| Checkpoint or pair | Fresh verification | Next effect or check |
| --- | --- | --- |
| dig-site-supplies | 🟡 Pending | Prepare tea, ropes, vial, pestle and mortar, tinderbox and any needed gear. |
| dig-site-letter | 🟡 Pending | Take letter 682 to the curator, return 683 and leave the initial exam. |
| dig-site-samples | 🟡 Pending | Recover the students’ finds, panning sample and specimen brush. |
| dig-site-exams | 🟡 Pending | Pass the first examination and obtain trowel 676. |
| dig-site-charcoal | 🟡 Pending | Dig training soil for charcoal 973. |
| dig-site-opal | 🟡 Pending | Use boots, gloves and trowel to find cut opal 1609. |
| dig-site-final-exams | 🟡 Pending | Pass the second exam, give the cut opal once and pass the final exam. |
| dig-site-permit | 🟡 Pending | Identify the talisman and deliver the permit to the workman. |
| dig-site-key | 🟡 Pending | Recover missing ingredients, use the private worker if needed and mix the compound. |
| blockage | 🟡 Pending | Pour once, ignite the rocks and land inside the secret chamber. |
| dig-site-tablet | 🟡 Pending · 3 wired | Return stone tablet 699 once and retain two bars, two points and journal 7354. |
| dig-site-supplies → dig-site-letter | 🟡 Pending | Prepare tea, ropes, vial, pestle and mortar, tinderbox and any needed gear. Take letter 682 to the curator, return 683 and leave the initial exam. |
| dig-site-letter → dig-site-samples | 🟡 Pending | Take letter 682 to the curator, return 683 and leave the initial exam. Recover the students’ finds, panning sample and specimen brush. |
| dig-site-samples → dig-site-exams | 🟡 Pending | Recover the students’ finds, panning sample and specimen brush. Pass the first examination and obtain trowel 676. |
| dig-site-exams → dig-site-charcoal | 🟡 Pending | Pass the first examination and obtain trowel 676. Dig training soil for charcoal 973. |
| dig-site-exams → dig-site-opal | 🟡 Pending | Pass the first examination and obtain trowel 676. Use boots, gloves and trowel to find cut opal 1609. |
| dig-site-exams → dig-site-final-exams | 🟡 Pending | Pass the first examination and obtain trowel 676. Pass the second exam, give the cut opal once and pass the final exam. |
| dig-site-charcoal → dig-site-opal | 🟡 Pending | Dig training soil for charcoal 973. Use boots, gloves and trowel to find cut opal 1609. |
| dig-site-charcoal → dig-site-final-exams | 🟡 Pending | Dig training soil for charcoal 973. Pass the second exam, give the cut opal once and pass the final exam. |
| dig-site-opal → dig-site-final-exams | 🟡 Pending | Use boots, gloves and trowel to find cut opal 1609. Pass the second exam, give the cut opal once and pass the final exam. |
| dig-site-final-exams → dig-site-permit | 🟡 Pending | Pass the second exam, give the cut opal once and pass the final exam. Identify the talisman and deliver the permit to the workman. |
| dig-site-permit → dig-site-key | 🟡 Pending | Identify the talisman and deliver the permit to the workman. Recover missing ingredients, use the private worker if needed and mix the compound. |
| dig-site-key → blockage | 🟡 Pending | Recover missing ingredients, use the private worker if needed and mix the compound. Pour once, ignite the rocks and land inside the secret chamber. |
| blockage → dig-site-tablet | 🟡 [Lockstep only](../test-reports/Q01.md#ignition-to-expert-in-one-invocation) | Pour once, ignite the rocks and land inside the secret chamber. Return stone tablet 699 once and retain two bars, two points and journal 7354. |
| end-to-end | 🟡 Pending | Verify fresh entry through saved reward, including task replacement and interruption variants. |
| completed | 🟡 [2 / 2 on the earlier pin](../test-reports/evidence/a32f4c43-completed/summary.json). Recheck after C01 registration. | Exit through the completed-journal guard without gameplay or further rewards. |
