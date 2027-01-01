import type { Reading, Model } from './assistant.js';

export type DuelInfo = {
    selfSlot: number;
    level: number;
    magicTab: number;
    rules: number;
    worn: number[];
    base: number[];
    quest?: (id: number) => number | undefined;
    x: number;
    z: number;
    foeX: number;
    foeZ: number;
    foeHp: number | null;
    foeMax: number | null;
    foeCycles: number[];
    foeDamage: number[];
    foeTypes?: number[];
    foeWorn?: number[];
    effective?: number[];
    damage: number[];
    energy: number;
    rapid: boolean;
    animation?: number;
    impact?: number;
};

export type Snapshot = Omit<Reading, 'tick' | 'hit'> & {
    combat?: DuelInfo;
    selfFace?: number;
    underground?: boolean;
    wilderness?: { slot: number; opponent: string; presence: object };
    cycles: number[];
    types: number[];
    visible: Set<string>;
    effect?: number;
};
export type MobileAction =
    | { rapid: 1771 | 1756 | 4453 }
    | { charge: true }
    | { cast: number; component: number }
    | { attack: number }
    | { eat: number; id?: number }
    | { walk: [number, number]; via?: [number, number] }
    | { special: true; cleave?: true; whip?: true; maul?: true }
    | { pray: number }
    | { remove: number; slot: number }
    | { equip: number; slot: number }
    | null;

export type CombatEvent = 'armed' | 'waiting' | 'locked' | 'selected' | 'switched' | 'retained' |
    'rearmed' | 'disarmed' | 'recording';
export type DuelCapture = {
    event?(kind: CombatEvent, reason: string, frame?: Snapshot, slot?: number, gapMs?: number): void;
    readonly active: boolean;
    readonly watchSlot?: number;
    tick(frame: Snapshot | null, before?: number[]): void;
    message?(message: string): void;
    result(kind: 'victory' | 'death' | 'timeout' | 'disconnect' | 'resigned'): void;
    releaseTarget?(): void;
    selectTarget?(frame: Snapshot, component?: number): void;
    manual(kind: string, ...args: number[]): void;
    settings(mode: string, model: string, safety: number, policy?: 'escape' | 'deathmatch' | 'pursuit'): void;
    decision(record?: string, readout?: string): void;
    order(action: NonNullable<MobileAction>, result: 'sent' | 'blocked' | 'skipped' | 'proposed', reason?: string): void;
};
export type Game = {
    duelCapture?: DuelCapture;
    pvpLine?(sight: boolean, x: number, z: number, X: number, Z: number): boolean;
    interactPlayer?(slot: number, option: number, approach: boolean): { success: boolean };
    spellOnPlayer?(slot: number, component: number, approach: boolean): { success: boolean };
    setSpecialAttack?(on: boolean): { success: boolean };
    ingame: boolean;
    pvpAssistant?: { tick(): void; stop(reason?: string): void; draft(text: string): boolean; selectTarget?(slot: number, component?: number): boolean };
    pvpFrame(watchSlot?: number): Snapshot | null;
    clickComponent(id: number): boolean;
    clickEquipmentSlot?(slot: number): boolean;
    useInventoryItem(slot: number, option: number): boolean;
    walkTo(x: number, z: number, running: boolean, via?: [number, number]): { moved: boolean };
};

export type DuelResult = { off: string; rearm?: boolean } | { off?: never; status: string; decision?: string; record?: string };
export type DuelFactory = (
    game: Game,
    model: Model,
    start: Snapshot,
    policy?: 'deathmatch' | 'escape' | 'pursuit',
    safety?: number,
    manualTarget?: boolean
) => {
    readonly policySafety?: number;
    readonly watchSlot?: number;
    readonly contact: number;
    readonly delayed: boolean;
    readonly rescue: boolean;
    readonly confirmed: boolean;
    pinTarget?(frame: Snapshot): boolean;
    step(frame: Snapshot): DuelResult;
    stop(): void;
};
