import { carriedMiningPickaxe, ensureMiningPickaxe, resolveItemSupply } from '../supply-requirements';
import { defineFleetTask } from '../../fleet-task';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { prepareQuestStep, itemNamed, questLog, questPhase, waitForQuestJournal, readQuest, talkAt, travel, walk } from './shared';

const quest = "Doric's Quest";
const journal = 7336;
const ores = [['Clay', 6, 2986, 3240, [2108, 2109]], ['Copper ore', 4, 2978, 3247, [2090, 2091]], ['Iron ore', 2, 2972, 3239, [2092, 2093]]] as const;
const keep = /^(?:clay|copper ore|iron ore|.* pickaxe)$/i;
const bank = [2946, 3369] as const;

export const runFleetTask = defineFleetTask(async ctx => {
    const { sdk, bot } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', "Preparing for Doric's Quest");
    if (readQuest(ctx, journal) === 'complete') { questLog('quest-already-complete', { quest }); return; }
    const visit = async () => {
        await travel(ctx, 2952, 3451, 0);
        await talkAt(ctx, 2952, 3451, /^doric$/i, [/wanted to use your anvils/i, /yes,? i will get you materials/i], 10_000);
    };
    questPhase('doric-start', 'Asking Doric about his anvils');
    if (readQuest(ctx, journal) === 'not-started') { questLog('quest-start', { quest }); await visit(); }
    const held = (name: string) => sdk.countInventoryItems(itemNamed(name));
    const missing = ores.reduce((total, [name, count]) => total + Math.max(0, count - held(name)), 0);
    const ironMissing = Math.max(0, 2 - held('Iron ore'));
    const iron = ironMissing > 0 && (sdk.getSkill('Mining')?.baseLevel ?? 0) < 15;
    const needsPickaxe = missing > (iron ? ironMissing : 0) && !carriedMiningPickaxe(sdk.getState()!);
    if (missing) {
        await prepareQuestStep(ctx, {
            slots: missing + Number(needsPickaxe), keep,
            withdraw: iron ? [{ name: 'Iron ore', count: 2 }] : [], bank,
        });
        if (iron && held('Iron ore') < 2) throw new Error("Doric needs two iron ore. Bring them or reach level 15 Mining.");
        if (needsPickaxe && ores.some(([name, count]) => held(name) < count)) {
            await ensureMiningPickaxe(ctx, {
                withdraw: (items, slots, any, visit) => prepareQuestStep(ctx, { bank, keep, slots, withdraw: items, withdrawAny: any, ...visit }),
            });
        }
    }
    questPhase('doric-mine-ores', 'Gathering clay and ore for Doric');
    for (const [name, count, x, z, ids] of ores) {
        if (held(name) >= count) continue;
        const result = await resolveItemSupply(ctx, {
            name, target: count, count: () => held(name),
            sources: [{ id: 'doric-mine', acquire: mine }],
        });
        if (result.shortage) throw new Error(`Could not mine the required ${name}.`);
        questLog('quest-ingredient', { quest, item: `${count} × ${name}` });

        async function mine() {
            reportTaskActivity(`Mining ${name.toLowerCase()} for Doric`);
            await walk(ctx, x, z, 3);
            let lastOreTick = sdk.getState()!.tick;
            let feedback = 'No mineable rock was visible';
            while (held(name) < count) {
                if (sdk.getState()!.tick - lastOreTick > 150) throw new Error(`Could not mine the required ${name}: ${feedback}`);
                const rocks = (await sdk.scanNearbyLocs(12)).filter(loc => ids.some(id => id === loc.id) &&
                    loc.optionsWithIndex.some(o => /^mine$/i.test(o.text)) && loc.reachable !== false);
                const rock = rocks.sort((a, b) => a.distance - b.distance)[0];
                const before = held(name);
                if (rock) {
                    const mined = await bot.mineRock(rock, { timeout: 8500 });
                    feedback = mined.message;
                }
                const gainedOre = held(name) > before;
                if (gainedOre) lastOreTick = sdk.getState()!.tick;
                if (held(name) < count) await sdk.waitForTicks(gainedOre ? 3 : 5);
            }
        }
    }
    questPhase('doric-deliver', 'Bringing the clay and ore to Doric');
    await visit();
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 900_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();
