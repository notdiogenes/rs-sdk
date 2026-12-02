import { describe, expect, test } from 'bun:test';
import { touristTrapStage } from './tourist-trap-progress';

describe('Tourist Trap journal progress', () => {
    test.each([
        ['', 0],
        ['I need to head into the desert and search for Ana', 1],
        ["I've killed the Mercenary Captain, I found a metal key on his|body.", 4],
        ['I should try to undo the locks on the slave in east end of|the desert mining camp.', 6],
        ['I think I should head deeper into the mine and look for Ana.', 9],
        ["@dbl@I need to get the mine guard a @dre@'Tenti' pineapple@dbl@ somehow.", 10],
        ["I need to get the mine guard a 'Tenti' pineapple somehow.|Al Shabim will give me a 'Tenti' pineapple if I can steal the|plans for a new secret weapon for him", 11],
        ['I managed to distract captain Siad and have stolen the|plans.', 12],
        ['Al Shabim will give me a pineapple if I make him a|prototype of the new secret throwing weapon.', 13],
        ["I've made the prototype dart tip, I should now add|feathers to it.", 14],
        ["I've made a prototype dart , I should now take it to|Al Shabim.", 15],
        ['Al Shabim gave me a Tenti pineapple, but I seem to have|misplaced it, perhaps I should get another one?', 16],
        ['I am sure Ana is down here somewhere...|I should find her.', 17],
        ['I have to find some way of getting Ana out of here...', 18],
        ['I need to get Ana (and her barrel) out of this mine camp!', 19],
        ['I should talk to Irena at the shantay pass for my reward.', 27],
        ['QUEST COMPLETE!', 30],
        ['Unexpected journal text', -1],
    ])('classifies %s as %d', (journal, expected) => {
        expect(touristTrapStage(journal)).toBe(expected);
    });
});
