import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { BotWorldState } from '../../../sdk/types';
import { questPhase, type QuestContext } from './shared';

export const inPrinceAliJail = (x: number, z: number) => x >= 3121 && x <= 3130 && z >= 3240 && z <= 3246;

const jailGuard = 917;
const closedDoor = 1536;
const openDoor = 1537;
const autoRetaliateOn = 150;
const autoRetaliateOff = 151;

export function joeInJail(npc: { name: string; x: number; z: number; tileX?: number; tileZ?: number }) {
    return /^joe$/i.test(npc.name) && inPrinceAliJail(npc.tileX ?? npc.x, npc.tileZ ?? npc.z);
}

function guards(state: BotWorldState) {
    return state.nearbyNpcs.filter(npc => npc.id === jailGuard && npc.hp !== 0)
        .map(npc => ({ index: npc.index, x: npc.tileX ?? npc.x, z: npc.tileZ ?? npc.z, target: npc.targetIndex }));
}

export async function isolateJoeFromGuards({ bot, sdk }: QuestContext) {
    const ready = (state = sdk.getState()) => {
        throwIfExecutionAborted();
        const player = state?.player;
        if (!state || !player || player.isDead || player.level !== 0) {
            throw new Error('Player must be alive on the jail floor for Joe’s handoff.');
        }
        if (player.hp < 8) throw new Error('Hitpoints fell below the jail retreat threshold.');
        return { state, player };
    };
    const life = ready().player.lifeId;
    const observe = () => {
        const observed = ready();
        if (observed.player.lifeId !== life) throw new Error('Player respawned during the jail approach.');
        return observed;
    };
    const inside = () => guards(observe().state).filter(guard => inPrinceAliJail(guard.x, guard.z));
    const walk = async (x: number, z: number) => {
        observe();
        const result = await bot.walkTo(x, z, 0, { timeout: 12_000 });
        observe();
        if (!result.success) throw new Error(`Could not reach jail tile (${x}, ${z}): ${result.message}`);
    };
    const readDoor = async () => (await sdk.scanNearbyLocs(8)).find(loc =>
        loc.x === 3128 && ((loc.id === closedDoor && loc.z === 3246) || (loc.id === openDoor && loc.z === 3247)));
    const check = (step: string, door?: number) => {
        const { state } = observe();
        auditEvent('check', 'prince-ali-jail-isolation', { step, door, guards: guards(state), after: auditFrame(state) });
    };
    const setDoor = async (id: number, command: 'Open' | 'Close') => {
        const door = await readDoor();
        if (door?.id === id) return;
        const option = door?.optionsWithIndex.find(entry => entry.text === command);
        if (!door || !option) throw new Error(`Could not find the north jail door’s ${command} option.`);
        const clicked = await sdk.sendInteractLoc(door.x, door.z, door.id, option.opIndex);
        if (!clicked.success) throw new Error(clicked.message);
        for (let tick = 0; tick < 9; tick++) {
            observe();
            if ((await readDoor())?.id === id) return;
            await sdk.waitForTicks(1);
        }
        throw new Error(`The north jail door did not confirm ${command.toLowerCase()}.`);
    };
    const waitWhile = async (ticks: number, pending: () => boolean) => {
        for (let tick = 0; tick < ticks && pending(); tick++) {
            observe();
            await sdk.waitForTicks(1);
        }
    };

    const startingPlayer = observe().player;
    if (!inPrinceAliJail(startingPlayer.worldX, startingPlayer.worldZ)) {
        await walk(3128, 3248);
        await setDoor(openDoor, 'Open');
        await walk(3128, 3246);
    }

    const following = new Set<number>();
    const outsideDoor = (z: number) => {
        const seen = guards(observe().state);
        return [...following].every(index => seen.some(guard => guard.index === index && guard.z >= z));
    };
    const joeInside = () => observe().state.nearbyNpcs.some(joeInJail);
    const guardsOutside = () => !inside().length && outsideDoor(3247);
    const restoreRetaliate = inside().length > 0 && observe().state.autoRetaliateEnabled === true;
    try {
        if (inside().length) {
            questPhase('prince-ali-jail-lure', 'Drawing the jail guards outside the north door');
            if (restoreRetaliate) {
                const toggled = await sdk.sendClickComponent(autoRetaliateOff);
                if (!toggled.success) throw new Error(toggled.message);
                await sdk.waitForCondition(state => state.autoRetaliateEnabled === false, 2_000);
            }
            await setDoor(openDoor, 'Open');
            await walk(3126, 3245);
            // The client encodes player targets at 32768 and above.
            await waitWhile(16, () => inside().some(guard => guard.target < 32768));
            check('bait');
            for (const guard of inside()) following.add(guard.index);
            await walk(3128, 3246);
            await waitWhile(10, () => inside().some(guard => guard.x < 3127));
            check('lined-up');
            await walk(3128, 3249);
            await waitWhile(10, () => inside().length > 0);
            await walk(3128, 3251);
            const behindDoor = () => !inside().length && outsideDoor(3248);
            await waitWhile(12, () => !behindDoor());
            check('outside');
            if (!behindDoor()) throw new Error('Jail guards did not clear the north doorway.');
            await walk(3128, 3246);
        }
        if (!joeInside()) {
            await setDoor(openDoor, 'Open');
            check('waiting-for-joe', openDoor);
            await waitWhile(36, () => !joeInside() && guardsOutside());
        }
        if (!joeInside() || !guardsOutside()) throw new Error('Joe and the jail guards did not separate at the north door.');
        await setDoor(closedDoor, 'Close');
    } finally {
        if (restoreRetaliate) {
            try {
                const restored = await sdk.sendClickComponent(autoRetaliateOn);
                if (!restored.success) throw new Error(restored.message);
                await sdk.waitForCondition(state => state.autoRetaliateEnabled === true, 2_000);
            } catch (error) {
                auditEvent('setback', 'prince-ali-jail-retaliate', {
                    message: error instanceof Error ? error.message : String(error),
                });
            }
        }
    }
    await walk(3125, 3245);
    await sdk.waitForCondition(state => state.nearbyNpcs.some(joeInJail), 6_000, { expectedTimeout: true }).catch(error => {
        const { state } = observe();
        auditEvent('setback', 'prince-ali-joe-target', {
            candidates: state.nearbyNpcs.filter(npc => /^joe$/i.test(npc.name)),
            after: auditFrame(state),
        });
        throw new Error('Joe did not become visible inside the jail.', { cause: error });
    });
    if ((await readDoor())?.id !== closedDoor || !guardsOutside()) {
        throw new Error('The north door or guard positions changed before Joe’s handoff.');
    }
    check('isolated', closedDoor);
}
