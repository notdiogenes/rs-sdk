# The Dig Site supply checks

The [controller](../../../tasks/quests/the-dig-site.ts) defines the required sequence. See the [manifest](suite.json) for source IDs, named probes and pending fixtures. The [object pack](../../../../server/content/pack/obj.pack) identifies each item. Unless stated otherwise, one of each item is required.

| Step | Item IDs and minimum | Source and decision |
| --- | --- | --- |
| Exam supplies | Tea 1978, vial 229, pestle and mortar 233 | Check carried and banked stock, then the [tea seller and Jatix](../../../tasks/ordinary-supply.ts). Reserve coins 995 against the actual price. Reuse a credited tea handoff. |
| Exam supplies | Two ropes 954, tinderbox 590 | [Rope purchases](../../../tasks/rope-supply.ts) recalculate the shortfall. The [tool routes](../../../tasks/merlin-tools.ts) include stores and a ground tinderbox. When resuming, check the private and public winches independently. |
| Student supplies | Leather gloves 1059 and boots 1061, cut opal 1609 | Check inventory, bank and equipment. If the opal is missing, use [Thessalia](../../../tasks/ordinary-supply.ts) for missing gear before digging in level one soil. |
| Letter | Plain letter 682, stamped letter 683 | Examiner 618, curator 646 and examiner again. Confirm the first study stage. |
| Samples | Empty tray 677, mud tray 679, sample 672 | Pick up the tray before tea. Pan at 2363 and search until the student sample appears. |
| Samples | Brush 670, samples 671 and 673 | Pickpocket workman 613 for the brush and sample 671. Search 2358 for sample 673. Preserve outstanding samples and request two [meals](../../../tasks/quest-meals.ts) when needed for safety. |
| Exams and access | Trowel 676, certificates 691–693, specimen jar 669, talisman 681, permit 696 | Replace a lost trowel through the examiner. Search 2356 for the jar, dig for the talisman, show it to expert 619 and deliver the permit once. |
| Chemistry | Liquid 702 → 703, key 709, powder 700 → 701 | Use vial on barrel 2359 after opening it with the trowel. Recover the key from the private worker and inspect chest 2360 or 2361. The expert identifies each ingredient. |
| Chemistry | Charcoal 973 → ground charcoal 704, mixtures 705 and 706, root 708, compound 707 | Recover banked outputs first. Mix 703 with 701, then add ground charcoal and the cave root. [Partial-input checks](../../evidence/dt/east/README.md) cover banked mixture and the spare rope. |
| Secret chamber | Tablet 699 | Check the [blockage and shaft flags](../../../../server/content/scripts/quests/quest_itexam/configs/quest_itexam.constant). Re-enter the cleared cave for a missing tablet, pick it up at (3374, 9747) and use the exit before returning it to expert 619. |
| Reward | Two gold bars 2357 | The [reward procedure](../../../../server/content/scripts/quests/quest_itexam/scripts/quest_itexam.rs2) grants both bars, Mining and Herblore XP. Confirm the saved journal, bars and point gain. |

Individual short fills, depleted stock, contested pickups and interrupted preparation remain open where the manifest has a pending fixture or unresolved scenario.
