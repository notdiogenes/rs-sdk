import { runScript, type ScriptContext } from '../../sdk/runner';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { reportTaskActivity } from '../dashboard-task-activity';

export function parseSlayerAssignment(text: string) {
    const normalized = text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const match = normalized.match(/you're currently assigned to kill (.+?); only (\d+) more to go\.?/i);
    if (match) return { target: match[1], remaining: Number(match[2]) };
    if (/you need something new to hunt/i.test(normalized)) return { target: null, remaining: 0 };
}

export async function inspectSlayerAssignment({ sdk, bot }: ScriptContext) {
    reportTaskActivity('Checking Slayer assignment');
    await sdk.waitForReady();
    const state = sdk.getState();
    if (!state?.inGame || !state.player || sdk.getStateAge() > 10_000) throw new Error('No fresh game state');
    if (state.player.combat?.inCombat) throw new Error('Cannot inspect the gem during combat');
    const gem = sdk.findInventoryItem(/^enchanted gem$/i);
    if (!gem) throw new Error('Enchanted gem is missing from the backpack');
    await bot.closeInterface();
    const startTick = sdk.getState()?.tick ?? state.tick;
    const opened = await sdk.sendUseItem(gem.slot, 1);
    if (!opened.success) throw new Error(opened.message);
    let asked = false;
    let observed: ReturnType<typeof parseSlayerAssignment>;
    for (;;) {
        await sdk.waitForTicks(1);
        const current = sdk.getState();
        if (!current?.inGame || sdk.getStateAge() > 10_000) continue;
        const dialog = sdk.getDialog();
        const pages = [dialog?.text ?? '', (dialog?.allComponents ?? []).map(component => component.text).join(' '),
            ...(current.recentDialogs ?? []).filter(page => page.tick >= startTick).map(page => page.text.join(' '))];
        if (asked && !observed) {
            for (const text of pages) {
                const assignment = parseSlayerAssignment(text);
                if (!assignment) continue;
                observed = assignment;
                auditEvent('milestone', 'slayer-assignment-observed', { ...assignment, before: auditFrame(current) });
                console.log('Slayer assignment:', JSON.stringify(assignment));
                break;
            }
        }
        if (observed && !dialog?.isOpen) return observed;
        if (!dialog?.isOpen || dialog.isWaiting) continue;
        const question = dialog.options.find(option => /how am i doing so far/i.test(option.text));
        const next = dialog.options.find(option => /click here to continue/i.test(option.text));
        const finish = dialog.options.find(option => /that.s all thanks/i.test(option.text));
        if (observed && finish) {
            await sdk.clickDialogByText(/that.s all thanks/i);
        } else if (!asked && question) {
            const result = await sdk.clickDialogByText(/how am i doing so far/i);
            if (result.success) asked = true;
        } else if (next) {
            await sdk.clickDialogByText(/click here to continue/i);
        } else if (asked && question) {
            continue;
        } else if (dialog.options.length) {
            throw new Error('Unexpected Slayer gem dialogue: ' + dialog.options.map(option => option.text).join(' | '));
        } else {
            await sdk.sendClickDialog(0);
        }
    }
}

export function runFleetTask(connection?: ScriptContext) {
    return runScript(inspectSlayerAssignment, { connection, printState: false });
}

if (import.meta.main) await runFleetTask();
