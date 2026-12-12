import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { onKaramja } from './bread-merchants';
import { FoodDropMiss, foodDropBlocker, gatherFoodDrop } from './food-drops';
import { readQuest, type QuestContext } from './quests/shared';

// Only local NPCs that actually expose Attack are candidates. Canifis citizens
// and their transformed counterparts have mutually exclusive drop tables.
const drops = [
    [1944, 'imp', [708], 20],
    [1933, 'imp', [708], 20],
    [1933, 'white-knight', [19], 50],
    [1933, 'black-knight', [178, 179], 50],
    [1933, 'tribesman', [191], 60],
    [1931, 'imp', [708], 20],
    [1925, 'canafis-citizen', [1024, 1025, 1026, 1027, 1028, 1029], 35],
    [1925, 'imp', [708], 20],
    [1925, 'viking-citizen', [1306, 1307, 1308, 1310, 1311, 1312], 50],
] as const;

export function cakeDropSources(ctx: QuestContext, itemId: number) {
    const { sdk } = ctx;
    return drops.filter(([item]) => item === itemId).map(([, key, ids, minimumHp]) => {
        const id = 'drop-' + key + '-' + itemId;
        function blocked() {
            const s = sdk.getState();
            if (!s || s.player?.level !== 0) return 'Requires a local ground-floor encounter';
            if (key === 'canafis-citizen' && (readQuest(ctx, 8115) !== 'complete' ||
                !s.equipment.some(i => i.slot === 3 && i.id === 2952)))
                return 'Canifis citizen would use the werewolf table';
            if (key === 'tribesman' && (!onKaramja(ctx) || (sdk.getSkill('Magic')?.level ?? 0) < 31 ||
                !s.equipment.some(i => i.slot === 3 && i.id === 1381) ||
                !countItems(s.inventory, 557) || !countItems(s.inventory, 563)))
                return 'No confirmed return from Karamja';
            return foodDropBlocker(ctx, ids, itemId, minimumHp);
        }
        return { id, blocked, work: async () => {
            const reason = blocked();
            if (reason) throw new Error(reason);
            const start = sdk.getState()!, life = start.player!.lifeId, before = countItems(start.inventory, itemId);
            try {
                await gatherFoodDrop(ctx, id, ids, itemId, minimumHp);
                return;
            } catch (error) {
                if (!(error instanceof FoodDropMiss)) throw error;
            }
            // One retry after a genuine miss. A lone Viking respawns after 60
            // ticks, an imp after 100. Never move elsewhere to find another.
            for (let waited = 0; waited <= 105; waited += 5) {
                throwIfExecutionAborted();
                const s = sdk.getState(), p = s?.player;
                if (!s?.inGame || !p || p.isDead || p.lifeId !== life || p.level !== 0 || p.hp < minimumHp ||
                    sdk.getStateAge() >= 2000 || countItems(s.inventory, itemId) !== before)
                    throw new Error('Lost the player or ingredient state after a drop miss');
                if (!blocked()) {
                    auditEvent('decision', 'cake-drop-retry', { source: id, itemId, before, waited, state: auditFrame(s) });
                    await gatherFoodDrop(ctx, id, ids, itemId, minimumHp);
                    return;
                }
                if (p.combat.inCombat || waited === 105) break;
                await sdk.waitForTicks(5);
            }
            throw new Error('No safe local repeat encounter');
        } };
    });
}
