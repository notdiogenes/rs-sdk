const metals = ['Bronze', 'Iron', 'Steel', 'Mithril', 'Adamant', 'Rune'];
const knifeAndDartMetals = [...metals.slice(0, 3), 'Black', ...metals.slice(3)];

export function rangedAmmoKey(name: string) {
    return name.trim().toLowerCase().replace(/\s*\(p\+{0,2}\)$/, '')
        .replace(/\badamnt\b/g, 'adamant').replace(/knives$/, 'knife')
        .replace(/ fire (?=arrows?$)/, ' ')
        .replace(/(arrow|bolt|dart|javelin|thrownaxe)s$/, '$1').replace(/\s+/g, '-');
}

export const rangedAmmoChoices = [
    ...metals.map(metal => `${metal} arrows`), 'Ice arrows', 'Ogre arrows',
    'Bolts', 'Opal bolts', 'Pearl bolts', 'Barbed bolts',
    ...knifeAndDartMetals.map(metal => `${metal} darts`), 'Poisoned dart(p)',
    ...knifeAndDartMetals.map(metal => `${metal} knives`),
    ...metals.map(metal => `${metal} javelins`),
    ...metals.map(metal => `${metal} thrownaxes`),
].map(label => ({ value: rangedAmmoKey(label), label }));

export const defaultBlockedRangedAmmo = [rangedAmmoKey('Rune arrows')] as const;
