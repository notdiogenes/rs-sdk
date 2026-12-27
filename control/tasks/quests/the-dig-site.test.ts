import { expect, test } from 'bun:test';
import { digSiteLateNeeds, winchRequiresRope, digSiteExamSupplies, digSiteProgress, digSiteWithdrawals, resolveDigFind, leaveInitialExam, waitForWorkmanSafety } from './the-dig-site';
import type { QuestContext } from './shared';

function examinerFixture(closeSucceeds = true) {
    const events: string[] = [];
    const state = { inventory: [{id: 683}], dialog: {isOpen: true} };
    const ctx = {
        sdk: {
            getDialog: () => state.dialog,
            waitForCondition: async (matches: (s: typeof state) => boolean) => {
                if (!matches(state)) {
                    events.push('letter accepted');
                    state.inventory.length = 0;
                }
                if (!matches(state)) throw new Error('Expected transition did not occur');
                events.push(state.dialog.isOpen ? 'question open' : 'question closed');
                return state;
            },
            sendCloseModal: async () => {
                events.push('close');
                if (closeSucceeds) state.dialog.isOpen = false;
                return { success: closeSucceeds, message: 'Close rejected' };
            },
        },
    } as unknown as QuestContext;
    return { ctx, events, state };
}

test('the examiner takes the stamped letter before the unanswerable dialogue is closed', async () => {
    const { ctx, events } = examinerFixture();
    await leaveInitialExam(ctx);
    expect(events).toEqual(['letter accepted', 'question open', 'close', 'question closed']);
});

test('a rejected exam dismissal cannot start the student errands', async () => {
    const { ctx, state } = examinerFixture(false);
    await expect(leaveInitialExam(ctx)).rejects.toThrow('Close rejected');
    expect(state.dialog.isOpen).toBe(true);
});

test('an exam that is already dismissed does not trigger another close', async () => {
    const { ctx, events, state } = examinerFixture();
    state.dialog.isOpen = false;
    await leaveInitialExam(ctx);
    expect(events).toEqual(['letter accepted', 'question closed']);
});

test.each([false,true])('workman restock waits for safe banking, changed life %s', async changed => {
    const player = {lifeId:7,isDead:false,combat:{inCombat:true}};
    const ctx = {sdk:{
        getState: () => ({player}),
        waitForCondition: async (ready: (s:{player:typeof player})=>boolean) => {
            expect(ready({player})).toBe(false);
            const next = {...player,lifeId:changed ? 8 : 7,combat:{inCombat:false}};
            expect(ready({player:next})).toBe(true);
            return {player:next};
        },
    }} as unknown as QuestContext;
    if (changed) await expect(waitForWorkmanSafety(ctx)).rejects.toThrow('Player changed');
    else await expect(waitForWorkmanSafety(ctx)).resolves.toBeUndefined();
});

test('exam loadout keeps two ropes, avoids resupplying tea, and banks only excess dig loot', () => {
    const empty = digSiteExamSupplies(() => 0,true);
    expect(empty.find(i=>i.id===954)?.count).toBe(2);
    expect(empty.map(i=>i.id)).toEqual([1978,954,229,233,590]);
    const afterTraining = digSiteExamSupplies(id=>id===973 ? 1 : 0);
    expect(afterTraining.map(i=>i.id)).toEqual([954,229,973,233,590]);
    const beforeTests = digSiteExamSupplies(() => 3);
    expect(beforeTests.map(i=>[i.id,i.count])).toEqual([[1609,1],[954,2],[229,1],[973,1],[233,1],[590,1]]);
});

test('prefer banked charcoal and cut opal to digging, without requesting leather gear', () => {
    const bank = [1609,973,1059,1061].map(id=>({id,count:5}));
    expect(digSiteWithdrawals([1609,973],bank,[]).map(i=>[i.id,i.count])).toEqual([[1609,1],[973,1]]);
    expect(digSiteWithdrawals([973],bank,[]).map(i=>i.id)).toEqual([973]);
    expect(digSiteWithdrawals([],bank,[])).toEqual([]);
});

test('uncut opal cannot replace a cut opal, and worn digging gear is not withdrawn', () => {
    const bank = [1625,1059,1061].map(id=>({id,count:1}));
    expect(digSiteWithdrawals([1609,973],bank,[]).map(i=>i.id)).toEqual([1059,1061]);
    expect(digSiteWithdrawals([1609],bank,[1059]).map(i=>i.id)).toEqual([1061]);
    expect(digSiteWithdrawals([1609],bank,[1059,1061])).toEqual([]);
    expect(digSiteWithdrawals([973],bank,[])).toEqual([]);
});

test('a partial first exam resumes only the remaining student errands', () => {
    const progress = digSiteProgress('I need to study for my first exam. |' +
        'I need to speak to the student in the green top about the|exams. |He gave me an answer to one of the questions on the first|exam. |' +
        'I need to speak to the student in the purple shirt about|the exams.|She gave me an answer to one of the questions on the|first exam. |' +
        'I need to speak to the student in the orange top about the exams.');
    expect(progress).toMatchObject({letterAccepted:true,first:false,green:true,purple:true,orange:false});
});

test('third exam readiness does not require a second opal', () => {
    const text = 'I have passed my first Earth Science exam.|I have passed my second Earth Science exam.|';
    expect(digSiteProgress(text+'I need to bring her an opal.')).toMatchObject({second:true,opalDelivered:false});
    expect(digSiteProgress(text+'I should talk to the Examiner to take my third exam.'))
        .toMatchObject({first:true,second:true,third:false,opalDelivered:true});
});

test('journal distinguishes the permit letter, shaft access, compound and cleared cave', () => {
    const exam = 'I have passed my third Earth Science exam.|I need to take the letter to a workman near a winch.';
    expect(digSiteProgress(exam)).toMatchObject({third:true,permit:false});
    const permit = exam+'|I need to investigate the dig shafts.';
    expect(digSiteProgress(permit)).toMatchObject({permit:true,poured:false});
    const poured = permit+'|I covered the rocks in the cave with an explosive compound.';
    expect(digSiteProgress(poured)).toMatchObject({poured:true,cleared:false});
    expect(digSiteProgress(poured+'|I should look for an interesting find in the secret room I found.').cleared).toBe(true);
});

test('an opal or charcoal stock check can also replenish banked food', () => {
    const bank = [{id:385,count:20}];
    expect(digSiteWithdrawals([973],bank,[])).toEqual([{id:385,name:'Shark',count:2}]);
    expect(digSiteWithdrawals([],bank,[])).toEqual([]);
});

for (const id of [973, 1609] as const) {
    test('dig find ' + id + ' checks exact bank stock before collecting at the site', async () => {
        const inventory = [{ id: 1625, count: 1 }, { id: 676, count: 1 }];
        let stock = [{ id, count: 4 }];
        let digs = 0;
        const ctx = {
            sdk: {
                getState: () => ({ player: { lifeId: 1, isDead: false }, inGame: true }),
                isBankOpen: () => true,
                getBankItems: () => stock,
                getInventory: () => inventory,
            },
            bot: {
                withdrawItem: async (item: { id: number }, quantity: number, options: { asNote: boolean }) => {
                    expect([item.id, quantity, options.asNote]).toEqual([id, 1, false]);
                    inventory.push({ id, count: 1 });
                    return { success: true };
                },
                closeBank: async () => ({ success: true }),
            },
        } as unknown as QuestContext;
        const dig = async () => { digs++; inventory.push({ id, count: 1 }); };
        await resolveDigFind(ctx, id, dig);
        expect(digs).toBe(0);
        stock = [];
        await resolveDigFind(ctx, id, dig);
        expect(digs).toBe(0);
        inventory.pop();
        await resolveDigFind(ctx, id, dig);
        expect(digs).toBe(1);
        inventory.pop();
        await expect(resolveDigFind(ctx, id, async () => {})).rejects.toThrow('Missing');
    });
}

test('post-exam recovery uses the unfinished mixture and existing permit before replacing tools', () => {
    const plan = (ids: number[], permit=true, poured=false, cleared=false) => {
        const need = digSiteLateNeeds({permit,poured,cleared},id => Number(ids.includes(id)));
        return { ...need, tools: need.tools.map(s => s.id) };
    };
    expect(plan([],false)).toEqual({tools:[229,233,590],liquid:true,talisman:true,charcoal:true});
    expect(plan([696,702,973],false)).toEqual({tools:[233,590],liquid:false,talisman:false,charcoal:false});
    expect(plan([681,703,704],false)).toEqual({tools:[590],liquid:false,talisman:false,charcoal:false});
    expect(plan([705])).toEqual({tools:[233,590],liquid:false,talisman:false,charcoal:true});
    for (const id of [706,707])
        expect(plan([id])).toEqual({tools:[590],liquid:false,talisman:false,charcoal:false});
    expect(plan([],true,true).tools).toEqual([590]);
    expect(plan([],true,true,true).tools).toEqual([]);
    expect(plan([699]).tools).toEqual([]);
});

test('a prior shaft dialogue cannot require another rope on a tied winch', () => {
    const entry = {tick:25,text:['Hey, I think I could fit down here. I need something to', 'help me get all the way down.']};
    expect(winchRequiresRope([entry],24)).toBe(true);
    expect(winchRequiresRope([entry],25)).toBe(false);
    expect(winchRequiresRope([entry,{tick:28,text:['You lower yourself into the shaft.']}],27)).toBe(false);
});
