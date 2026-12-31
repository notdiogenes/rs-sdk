# Learning from paired outcomes

The [first selector](../paired/model.json) groups equal starts by visible equipment counts and venue. Both seats contribute to one difference per seed. The [estimator](../../v164_paired.py) subtracts a margin times the root sum of squared differences from each policy's win gain. It excludes policies that increased timeouts within the group and keeps v16.4 on ties or unknown inputs. [Fresh Referee results](../paired/referee/comparison.json) passed five checks. Duel tied at 265 wins each.

The [first Duel search](../duel/model.json) tied at 148 wins on 256 withheld starts. The [next search](../../v164_intent.py) lets a learned score compare the original order with attacks during movement and idle decisions, including a melee approach where movement is allowed. The inputs include distance and the type of original order. The objective uses fight outcomes with no reward for an item, style, movement or spell.

After the 1,280-fight screen, four 576-fight batches evaluated the same nine policies on both seats. The [selected policy](model.json) won 165 of 256 starts in leave-one-batch-out selection against 139 for v16.4. This was model selection. The [Referee](referee/comparison.json) reserved 576 fresh seeds and ran 4,480 fights. It recorded 996 versus 911 matched wins and 106 versus 90 direct wins. One extra matched timeout prevented promotion.

## Follow-up training

The [cross-distribution selector](../robust/model.json) compared five policies on 1,920 additional fights. Each choice needed a positive adjusted win margin and no extra timeouts on both training distributions. It retained one Duel inventory group. [Fresh qualification](../robust/referee/comparison.json) produced 454 wins to 434 in Duel Arena, with a lower bound of zero. One extra PvP Arena timeout also failed the gate.

The [field risk experiment](../risk/model.json) removed a group whenever any alternative produced more timeouts than the incumbent in training. Wins on withheld batches were 240 to 241. [Inventory feature selection](../field/model.json) reached 245 to 241 but selected no field switches on the complete dataset. Neither model entered qualification.
