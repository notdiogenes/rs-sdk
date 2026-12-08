import { candidateModule } from './candidate';
const { auditPrefix } = await candidateModule<typeof import('../../../sdk/audit-trace')>('sdk/audit-trace.ts');
const { BotSDK } = await candidateModule<typeof import('../../../sdk/index')>('sdk/index.ts');

const fault = process.env.REGICIDE_STAGE0_FAULT;
const journal = 8576;
const message = 3206;
const print = console.log.bind(console);
const component = BotSDK.prototype.sendClickComponent;
let injected = false;

function stopAtBoundary() {
    process.emit('SIGTERM');
    throw new Error('Stage 0 bench stopped before another journal stage could dispatch');
}

BotSDK.prototype.sendClickComponent = async function (id) {
    const state = this.getState();
    if (!injected && id === journal && state?.questJournal?.[journal] === 'in-progress' &&
        state.inventory.some(item => item.id === message)) {
        if (fault === 'stop-after-delivery' || fault === 'reject-journal-read') {
            injected = true;
            print(JSON.stringify({ phase: 'fault-applied', fault, tick: state.tick, journal: state.questJournal[journal],
                messages: state.inventory.filter(item => item.id === message).reduce((n, item) => n + item.count, 0) }));
            if (fault === 'stop-after-delivery') stopAtBoundary();
            return { success: false, message: 'Bench rejected the first post-delivery journal click',
                reason: 'bench_rejection', phase: 'dispatch' };
        }
    }
    return component.call(this, id);
};

console.log = (...args: unknown[]) => {
    const entry = args[0];
    if (typeof entry === 'string' && entry.startsWith(auditPrefix)) {
        const event = JSON.parse(entry.slice(auditPrefix.length));
        if (event.name === 'regicide-commission') {
            print(JSON.stringify({ phase: 'boundary', source: 'resumed-summons', tick: event.state?.tick }));
            stopAtBoundary();
        }
        if (event.name === 'regicide-journal-handoff' && event.expected === 1 && event.observed === 1) {
            print(...args);
            print(JSON.stringify({ phase: 'boundary', source: 'courier-handoff', tick: event.tick }));
            stopAtBoundary();
        }
    }
    print(...args);
};
