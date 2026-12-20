import type { BotWorldState } from '../sdk/types';

type TaskUpdateState = Pick<BotWorldState, 'tick' | 'inGame' | 'player' | 'modalOpen' | 'dialog' | 'interface' | 'bank' | 'shop' | 'trade' | 'ge'>;

export function taskUpdateMinimumHp(maxHp: number) {
    return Math.min(maxHp, Math.max(8, Math.ceil(maxHp / 2)));
}

export function classifyTaskUpdateSafety(state: TaskUpdateState | null | undefined, stateAgeMs: number, allowOpenBank = false) {
    if (!state?.inGame || !state.player || !Number.isSafeInteger(state.tick) ||
        !Number.isFinite(stateAgeMs) || stateAgeMs < 0 || stateAgeMs > 2_000) return 'unsafe';
    const { player } = state;
    const damageTick = player.combat?.lastDamageTick;
    const minimumHp = taskUpdateMinimumHp(player.maxHp);
    const bankWindow = allowOpenBank && state.bank?.isOpen === true &&
        state.interface?.isOpen === true && state.interface.interfaceId === 5292;
    const windowsClosed = state.modalOpen === false && state.interface?.isOpen === false && state.bank?.isOpen === false;
    const settled = player.isDead === false && Number.isFinite(player.maxHp) && player.maxHp > 0 &&
        Number.isFinite(player.hp) && player.hp > 0 && player.hp >= minimumHp &&
        player.combat?.inCombat === false &&
        (windowsClosed || bankWindow) && state.dialog?.isOpen === false &&
        state.shop?.isOpen === false && !state.trade?.isOpen && !state.ge?.isOpen;
    if (!settled || damageTick === undefined || !Number.isSafeInteger(damageTick) || damageTick < -1 || damageTick > state.tick) {
        return 'unsafe';
    }
    return damageTick < 0 || state.tick - damageTick >= 3 ? 'ready' : 'recovering';
}

export function isSafeTaskUpdateState(state: TaskUpdateState | null | undefined, stateAgeMs: number, allowOpenBank = false): boolean {
    return classifyTaskUpdateSafety(state, stateAgeMs, allowOpenBank) === 'ready';
}
