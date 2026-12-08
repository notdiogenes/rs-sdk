import { candidateModule } from './candidate';
const { auditPrefix } = await candidateModule<typeof import('../../../sdk/audit-trace')>('sdk/audit-trace.ts');
const { BotSDK } = await candidateModule<typeof import('../../../sdk/index')>('sdk/index.ts');

const fault = process.env.REGICIDE_JOURNAL_FAULT;
const startStage = Number(process.env.REGICIDE_JOURNAL_STAGE ?? '0');
const expected = startStage + 1;
const journal = 8576;
const message = 3206;
const kingId = 364;
const print = console.log.bind(console);
const component = BotSDK.prototype.sendClickComponent;
const interact = BotSDK.prototype.sendInteractNpc;
const choose = BotSDK.prototype.clickDialogByText;
let injected = false;
let commissionStarted = false;
let kingDialogueOpened = false;

function stopAtBoundary() {
    process.emit('SIGTERM');
    throw new Error('The bench stopped at the journal boundary');
}

BotSDK.prototype.sendClickComponent = async function (id) {
    const state = this.getState();
    const messages = state?.inventory.filter(item => item.id === message).reduce((n, item) => n + item.count, 0);
    const commissioned = commissionStarted && kingDialogueOpened && !state?.dialog?.isOpen;
    const handoffObserved = startStage === 0 ? messages === 1 : commissioned;
    if (!injected && id === journal && state?.questJournal?.[journal] === 'in-progress' && handoffObserved &&
        (fault === 'stop-after-delivery' || fault === 'stop-after-commission' || fault === 'reject-journal-read')) {
        injected = true;
        print(JSON.stringify({ phase: 'fault-applied', fault, tick: state.tick, journal: state.questJournal[journal],
            messages, commissioned }));
        if (fault !== 'reject-journal-read') stopAtBoundary();
        return { success: false, message: 'Bench rejected the first post-handoff journal click',
            reason: 'bench_rejection', phase: 'dispatch' };
    }
    return component.call(this, id);
};

BotSDK.prototype.sendInteractNpc = async function (index, option) {
    if (commissionStarted && !injected && fault === 'reject-king-open' &&
        this.getNearbyNpcs().some(npc => npc.index === index && npc.id === kingId)) {
        injected = true;
        print(JSON.stringify({ phase: 'fault-applied', fault, npcId: kingId, tick: this.getState()?.tick }));
        return { success: false, message: 'Bench rejected the first King Lathas interaction',
            reason: 'bench_rejection', phase: 'dispatch' };
    }
    return interact.call(this, index, option);
};

BotSDK.prototype.clickDialogByText = async function (choice) {
    if (commissionStarted && !injected && fault === 'stale-king-choice' && this.getDialog()?.isOpen) {
        injected = true;
        print(JSON.stringify({ phase: 'fault-applied', fault, npcId: kingId, tick: this.getState()?.tick }));
        return { success: false, message: 'Bench rejected a stale King Lathas dialogue choice',
            reason: 'stale_dialog' };
    }
    return choose.call(this, choice);
};

console.log = (...args: unknown[]) => {
    const entry = args[0];
    if (typeof entry === 'string' && entry.startsWith(auditPrefix)) {
        const event = JSON.parse(entry.slice(auditPrefix.length));
        if (startStage === 0 && event.name === 'regicide-commission') {
            print(JSON.stringify({ phase: 'boundary', source: 'resumed-summons', tick: event.state?.tick }));
            stopAtBoundary();
        }
        if (startStage === 1 && event.name === 'regicide-voyage') {
            print(JSON.stringify({ phase: 'boundary', source: 'resumed-commission', tick: event.state?.tick }));
            stopAtBoundary();
        }
        if (event.name === 'regicide-commission') commissionStarted = true;
        if (event.name === 'regicide-talk-to-npc' && event.npcId === kingId && event.observed === true) {
            kingDialogueOpened = true;
        }
        if (event.name === 'regicide-journal-handoff' && event.expected === expected && event.observed === expected) {
            print(...args);
            print(JSON.stringify({ phase: 'boundary', source: startStage === 0 ? 'courier-handoff' : 'commission-handoff',
                tick: event.tick }));
            stopAtBoundary();
        }
    }
    print(...args);
};
