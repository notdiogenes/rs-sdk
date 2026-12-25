import { auditEvent } from '../../../sdk/audit-trace';
import { defineFleetTask } from '../../fleet-task';
import { reportTaskActivity } from '../../dashboard-task-activity';
import { prepareQuestStep, changeFloor, groundItem, journalText, questLog, questPhase, waitForQuestJournal, readQuest, talk, walk } from './shared';

const journal = 7343;
const quest = 'Romeo & Juliet';
const juliet = { x: 3158, z: 3425 };
const stairs = { x: 3156, z: 3435 };
const keep = /^(?:message|cadava berries|cadava potion)$/i;
const choices = [/i guess i could find him/i, /certainly,? i will do so/i, /can i help find her/i];

export const runFleetTask = defineFleetTask(async ctx => {
    const { sdk } = ctx;
    await sdk.waitForReady();
    questPhase('quest-journal-preflight', 'Checking the quest journal');
    await waitForQuestJournal(ctx, journal, 'available', 15_000);
    questPhase('quest-prepare', 'Preparing for Romeo and Juliet');
    const status = () => readQuest(ctx, journal);
    if (status() === 'complete') { questLog('quest-already-complete', { quest }); return; }
    const leaveHouse = async () => {
        const p = sdk.getState()?.player;
        if (p?.level === 1 && Math.max(Math.abs(p.worldX - juliet.x), Math.abs(p.worldZ - juliet.z)) < 15) {
            await changeFloor(ctx, 'down', stairs.x, stairs.z);
        }
    };
    const prepare = (slots: number) => prepareQuestStep(ctx, { slots, keep, bank: [3185, 3440], beforeBank: leaveHouse });
    const visitRomeo = async () => {
        await leaveHouse();
        await walk(ctx, 3211, 3425, 4);
        await talk(ctx, /^romeo$/i, [...choices, /he sent me to the apothecary/i]);
    };
    const visitJuliet = async () => {
        if (sdk.getState()?.player?.level !== 1) {
            await walk(ctx, stairs.x, stairs.z, 2);
            await changeFloor(ctx, 'up', stairs.x, stairs.z);
        }
        await walk(ctx, juliet.x, juliet.z, 3);
        await talk(ctx, /^juliet$/i, choices);
        await leaveHouse();
    };
    const visitApothecary = async () => {
        await leaveHouse();
        await walk(ctx, 3195, 3404, 4);
        await talk(ctx, /^apothecary$/i, []);
    };
    questPhase('romeo-journal-steps', 'Checking the next step for Romeo and Juliet');
    questLog('quest-start', { quest });
    let previous = '';
    let attempts = 0;
    for (let step = 0; step < 18 && status() !== 'complete'; step++) {
        const text = await journalText(ctx, journal, /^romeo & juliet$/i);
        const has = (name: RegExp) => !!sdk.findInventoryItem(name);
        const milestone = text + JSON.stringify(sdk.getInventory().map(item => item.id));
        attempts = milestone === previous ? attempts + 1 : 0;
        previous = milestone;
        if (attempts) auditEvent('setback', 'romeo-journal-unchanged', { step: step + 1, repeats: attempts, journal: text.slice(-240) });
        if (attempts > 1) throw new Error('Quest journal is unchanged: ' + text.slice(-180));
        if (/i have to find romeo.*tell him what.s happened/i.test(text)) {
            questPhase('romeo-report', 'Telling Romeo what happened to Juliet');
            await visitRomeo();
        } else if (/i went to the apothecary regarding making this.*bring him some/i.test(text)) {
            questPhase('romeo-prepare-potion', 'Preparing the cadava potion for Juliet');
            if (has(/^cadava potion$/i)) {
                reportTaskActivity('Bringing the cadava potion to Juliet');
                await visitJuliet();
            } else if (has(/^cadava berries$/i)) {
                reportTaskActivity('Taking cadava berries to the apothecary');
                await visitApothecary();
            } else {
                reportTaskActivity('Gathering cadava berries for the apothecary');
                await leaveHouse();
                await prepare(1);
                await groundItem(ctx, /^cadava berries$/i, 3272, 3369);
                questLog('quest-ingredient', { quest, item: 'Cadava berries' });
            }
        } else if (/i need to find the apothecary/i.test(text)) {
            questPhase('romeo-apothecary', 'Speaking to the Varrock apothecary');
            await visitApothecary();
        } else if (/i should find father lawrence/i.test(text)) {
            questPhase('romeo-father-lawrence', 'Seeking advice from Father Lawrence');
            await leaveHouse();
            await walk(ctx, 3254, 3475, 4);
            await talk(ctx, /^father lawrence$/i, []);
        } else if (/i should take the message.*to romeo/i.test(text)) {
            questPhase('romeo-deliver-message', "Taking Juliet's message to Romeo");
            if (has(/^message$/i)) await visitRomeo();
            else {
                await prepareQuestStep(ctx, { keep, withdraw: [{ name: 'Message', count: 1 }], bank: [3185, 3440], beforeBank: leaveHouse });
                if (has(/^message$/i)) await visitRomeo();
                else await visitJuliet();
            }
        } else if (/i can start this quest/i.test(text)) {
            questPhase('romeo-start', 'Meeting Romeo in Varrock');
            await visitRomeo();
        } else if (/i should go and speak to juliet/i.test(text)) {
            questPhase('romeo-meet-juliet', 'Visiting Juliet at her house');
            await prepare(1);
            await visitJuliet();
        } else {
            throw new Error('Unrecognized Romeo & Juliet journal page: ' + text.slice(-180));
        }
    }
    await waitForQuestJournal(ctx, journal, 'complete', 12_000);
    questLog('quest-complete', { quest, evidence: 'journal', questPoints: sdk.getState()?.questPoints });
}, { printState: false, timeout: 900_000 }, result => {
    questLog('quest-failed', { quest, error: result.error?.message });
});

if (import.meta.main) await runFleetTask();
