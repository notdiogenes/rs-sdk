// The legacy journal uses a single entry for the entire barrel transport.
export function touristTrapStage(text: string) {
    const journal = text.replace(/@[a-z0-9]{3}@/gi, '').replace(/[|\s]+/g, ' ').trim();
    const entries = [
        [30, /quest complete/i],
        [27, /talk to Irena.*for my reward/i],
        [19, /and her barrel.*out of this mine camp/i],
        [18, /some way of getting Ana out of here/i],
        [17, /Ana is down here somewhere/i],
        [16, /Now I have a pineapple|gave me a Tenti pineapple, but I seem to have/i],
        [15, /made a prototype dart\b(?! tip)/i],
        [14, /made the prototype dart tip/i],
        [13, /make him a prototype/i],
        [12, /distract captain Siad/i],
        [11, /will give me.*if I can steal/i],
        [10, /need to get the mine guard/i],
        [9, /head deeper into the mine/i],
        [8, /managed to swap the desert robes/i],
        [7, /managed to pick the locks/i],
        [6, /try to undo the locks/i],
        [5, /look around this desert mining camp/i],
        [4, /killed the Mercenary Captain/i],
        [3, /found some suspicious guards/i],
        [1, /agreed to help find her|head into the desert and search for Ana/i],
    ] as const;
    return entries.find(([, pattern]) => pattern.test(journal))?.[0] ?? (journal ? -1 : 0);
}
