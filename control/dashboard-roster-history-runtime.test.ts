import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInspectorHistory } from './dashboard-roster-history.js';

// Model asynchronous history traversal; a second Back before popstate must
// not queue a second traversal out of Fleet Desk.
function browserHistory() {
    const entries: (Record<string, unknown> | null)[] = [null, { unrelated: 'preserved' }];
    let index = 1, queued = 0;
    return {
        get state() { return entries[index]; },
        get index() { return index; },
        get length() { return entries.length; },
        get queued() { return queued; },
        pushState(state: Record<string, unknown>) {
            entries.splice(index + 1, entries.length, state);
            index++;
        },
        replaceState(state: Record<string, unknown>) { entries[index] = state; },
        back() { queued++; },
        settle() { index -= queued; queued = 0; },
        forward() { index++; },
    };
}

test('opening an inspector adds one entry above the fleet, switching replaces it', () => {
    const browser = browserHistory(), inspector = createInspectorHistory(browser);
    assert.equal(inspector.name(), null);
    inspector.open('A Pirate');
    assert.equal(browser.length, 3);
    assert.equal(browser.index, 2);
    assert.equal(inspector.name(), 'A Pirate');
    assert.equal(browser.state?.unrelated, 'preserved');
    inspector.open('A Pirate');
    inspector.open('A Wayfarer');
    assert.equal(browser.length, 3);
    assert.equal(inspector.name(), 'A Wayfarer');
    assert.equal(inspector.back(), true);
    assert.equal(inspector.back(), true);
    assert.equal(browser.queued, 1);
    browser.settle();
    inspector.settled();
    assert.equal(browser.index, 1);
    assert.equal(inspector.name(), null);
    assert.equal(inspector.back(), false);
    assert.equal(browser.queued, 0);
});

test('native Back, Forward, reload and opening a different bot preserve the fleet entry', () => {
    const browser = browserHistory(), inspector = createInspectorHistory(browser);
    inspector.open('A Pirate');
    browser.replaceState(browser.state!); // Audit URL changes preserve existing history state.
    browser.back();
    browser.settle();
    inspector.settled();
    assert.equal(inspector.name(), null);
    browser.forward();
    assert.equal(inspector.name(), 'A Pirate');
    const reloaded = createInspectorHistory(browser);
    assert.equal(reloaded.name(), 'A Pirate');
    reloaded.open('A Pirate');
    assert.equal(browser.length, 3);
    browser.back();
    browser.settle();
    reloaded.settled();
    reloaded.open('A Wayfarer');
    assert.equal(browser.length, 3);
    assert.equal(reloaded.name(), 'A Wayfarer');
    reloaded.back();
    browser.settle();
    assert.equal(browser.index, 1);
    assert.equal(reloaded.name(), null);
});
