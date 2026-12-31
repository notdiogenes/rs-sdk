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
export type Game = {
    pvpLine?(sight: boolean, x: number, z: number, X: number, Z: number): boolean;
    interactPlayer?(slot: number, option: number, approach: boolean): { success: boolean };
    spellOnPlayer?(slot: number, component: number, approach: boolean): { success: boolean };
    setSpecialAttack?(on: boolean): { success: boolean };
    ingame: boolean;
    pvpAssistant?: { tick(): void; stop(): void; draft(text: string): boolean };
    pvpFrame(watchSlot?: number): Snapshot | null;
    clickComponent(id: number): boolean;
    clickEquipmentSlot?(slot: number): boolean;
    useInventoryItem(slot: number, option: number): boolean;
    walkTo(x: number, z: number, running: boolean, via?: [number, number]): { moved: boolean };
};

export type DuelResult = { off: string } | { off?: never; status: string; decision?: string; record?: string };
export type DuelFactory = (
    game: Game,
    model: Model,
    start: Snapshot,
    policy?: 'deathmatch' | 'escape',
    safety?: number
) => {
    readonly policySafety?: number;
    readonly watchSlot?: number;
    readonly contact: number;
    readonly delayed: boolean;
    readonly rescue: boolean;
    readonly confirmed: boolean;
    step(frame: Snapshot): DuelResult;
    stop(): void;
};
