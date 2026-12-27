export function deathPlateauProgress(text: string) {
    const equipment = [/unlocked the door/i, /IOU was written on the back/i, /me an IOU/i,
        /bought the guard a drink/i, /says to buy the guard a drink/i, /guard wouldn't talk to me/i,
        /Eohric said that the equipment room guard/i, /find the combination/i];
    const secretWay = [/I have found another way up Death Plateau for Denulth|I checked the secret way and it is safe for the Imperial Guard to use/i,
        /given me a map of the secret way/i, /I gave Tenzing the ten loaves/i, /given Dunstan the certificate/i,
        /Denulth gave me a certificate/i, /Dunstan will help me/i, /I found the sherpa's house/i, /Saba says that there is a sherpa/i];
    const stageOf = (markers: RegExp[]) => {
        const strongest = markers.findIndex(marker => marker.test(text));
        return strongest === -1 ? 0 : markers.length - strongest;
    };
    return { equipment: stageOf(equipment), secretWay: stageOf(secretWay) };
}

// The journal remembers both milestones, but not which documents have
// already been handed in. Only the player's missing-document lines are
// requests for replacements. A receipt from Denulth must never match.
export function missingPlateauDocument(text: string) {
    const page = text.replace(/\s+/g, ' ');
    if (/I don['’]t have the map on me/i.test(page)) return 'map';
    if (/I don['’]t have the combination on me/i.test(page)) return 'combination';
    return undefined;
}
