import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { claimLocalFrames, offerLocalFrames } from '../sdk/local-sdk-frames';
import { closestNpc } from './tasks/closest-npc';
import { executionContext, executionWait } from '../sdk/execution-context';
import { createSharedTasks } from './shared-tasks';
import { ChatHistory, FLEET_CHAT_HISTORY_LIMIT } from '../sdk/chat-history';
import type { GameMessage, NearbyNpc } from '../sdk/types';

test('local state offers bind once per account, bound pending frames and isolate the publisher', () => {
    const inbox = offerLocalFrames('bob');
    expect(claimLocalFrames('alice', inbox.token)).toBeUndefined();
    const stage = claimLocalFrames('bob', inbox.token)!;
    expect(claimLocalFrames('bob', inbox.token)).toBeUndefined();
    const source = { items: [12] };
    const id = stage(source)!;
    for (let i = 0; i < 7; i++) expect(stage(source)).toBeDefined();
    expect(stage(source)).toBeUndefined();
    (inbox.take(id) as typeof source).items.push(4);
    expect(source.items).toEqual([12]);
    expect(inbox.take(id)).toBeUndefined();
    const queued = stage(source)!;
    inbox.close();
    expect(inbox.take(queued)).toBeUndefined();
    expect(stage(source)).toBeUndefined();
});

test('nearest NPC keeps ordering on ties and applies exclusions', () => {
    const npc = (distance: number, overrides = {}) =>
        ({ distance, name: 'Hero', optionsWithIndex: [{ text: 'Pickpocket' }], ...overrides } as NearbyNpc);
    const a = npc(4), b = npc(4), rejected = npc(1);
    const group = [npc(1, { reachable: false }), npc(1, { inCombat: true }), npc(0, { name: 'Guard' }),
        npc(0, { optionsWithIndex: [] }), rejected, npc(7), a, b];
    expect(closestNpc(group, /hero/i, /pick/i, true, n => n !== rejected)).toBe(a);
    expect(closestNpc(group, /hero/i, /fish/i)).toBeUndefined();
});

test('short unattended history keeps the seen cursor and standalone behavior', () => {
    const input = Array.from({ length: 510 }, (_, tick) => ({ tick, type: 0, text: String(tick) } as GameMessage));
    for (const [history, length] of [[new ChatHistory(), 500], [new ChatHistory(FLEET_CHAT_HISTORY_LIMIT), 20]] as const) {
        history.record(input);
        expect(history.seen).toBe(510);
        expect(history.since(0)).toHaveLength(length);
        expect(history.record(input)).toEqual([]);
    }
});

test('shared accounts stop, fail, restart and receive controls independently', async () => {
    const messages: any[] = [];
    const pool = createSharedTasks(msg => messages.push(msg), (_, __, key) => key === 'local', async (_, channel) => {
        const text = await executionWait(value => channel.subscribe(value));
        if (text === 'fail') throw new Error('test failure');
        channel.send({ text, name: executionContext.getStore()?.fleet?.env.BOT_USERNAME });
    });
    const start = (bot: string, sessionId: string, key = 'local') => pool.accept({
        type: 'sdk-start', sessionId, bot, script: join(import.meta.dir, 'tasks/pickpocket.ts'),
        env: { RS_ACTIVITY: 'pickpocket-heroes', BOT_USERNAME: bot, PASSWORD: key, RS_ACTIVITY_AUDIT: '1', GATEWAY_URL: 'ws://127.0.0.1:1337/gateway',
            RS_PATHFINDING_SOCKET: 'a', RS_TOOLKIT_PLANNER_SOCKET: 'b' },
    });
    start('invalid', '0', 'wrong');
    start('bob', '1');
    start('alice', '2');
    start('ted', '3');
    pool.accept({ type: 'sdk-stop', sessionId: '1', force: true });
    pool.accept({ type: 'sdk-message', sessionId: '3', message: 'fail' });
    await Bun.sleep(5);
    start('bob', '4');
    pool.accept({ type: 'sdk-message', sessionId: '2', message: 'ready' });
    pool.accept({ type: 'sdk-message', sessionId: '4', message: 'resumed' });
    await Bun.sleep(5);
    const codes = Object.fromEntries(messages.filter(m => m.type === 'sdk-ended').map(m => [m.sessionId, m.exitCode]));
    expect(codes).toEqual({ 0: 1, 1: 137, 2: 0, 3: 1, 4: 0 });
    expect(messages.filter(m => m.type === 'sdk-message').map(m => m.message)).toEqual([
        { text: 'ready', name: 'alice' }, { text: 'resumed', name: 'bob' },
    ]);
});

test('the adapter rejects stale or failed comparisons before starting the task', () => {
    const before = process.env.RS_FLEET_RUNTIME_REVISION;
    const runtime = 'a'.repeat(40);
    const task = 'b'.repeat(40);
    const replies: object[] = [];
    const pool = createSharedTasks(message => replies.push(message), () => true, async () => {
        throw new Error('An unverified task started');
    });
    try {
        process.env.RS_FLEET_RUNTIME_REVISION = runtime;
        for (const adapterCheck of [{ runtime: 'c'.repeat(40), task }, { runtime, task, issue: 'dependencies' },
            { runtime, task, issue: 'unverified' }]) {
            const sessionId = String(replies.length);
            pool.accept({ type: 'sdk-start', bot: 'Scout', sessionId, adapterCheck,
                script: join(import.meta.dir, 'tasks/pickpocket.ts'),
                env: { RS_ACTIVITY: 'pickpocket-heroes', BOT_USERNAME: 'Scout', RS_ACTIVITY_AUDIT: '1', GATEWAY_URL: 'ws://127.0.0.1:1000/gateway',
                    RS_FLEET_RUNTIME_REVISION: adapterCheck.runtime, RS_PATHFINDING_SOCKET: 'a', RS_TOOLKIT_PLANNER_SOCKET: 'b' } });
            expect(replies.at(-1)).toMatchObject({ type: 'sdk-ended', sessionId, exitCode: 1 });
        }
        expect(replies).toHaveLength(3);
    } finally {
        if (before === undefined) delete process.env.RS_FLEET_RUNTIME_REVISION;
        else process.env.RS_FLEET_RUNTIME_REVISION = before;
    }
});
