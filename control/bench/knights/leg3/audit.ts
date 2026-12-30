import { Agent, type Obs, type Option } from '../leg2/actor';

// Same prior observation, previous order, legal choices, weights and noise.
// Only the actual decision advances the live policy and its RNG.
export function audited(actor: Agent, s: Obs, options: Option[], draw: () => number) {
    if (
        !s.pending &&
        !s.ui &&
        !s.history &&
        !actor.m.spatial &&
        !actor.m.quantity &&
        !actor.m.clock &&
        !actor.m.booth &&
        !actor.m.target
    )
        return {
            ...actor.choose(s, options, draw, 0.1),
            hidden: undefined,
            withoutUI: undefined,
            withoutHistory: undefined,
            withoutSpatial: undefined,
            withoutQuantity: undefined,
            withoutDestinations: undefined,
            withoutClock: undefined,
        };
    const copy = { past: actor.past.slice(), prev: actor.prev, last: actor.last };
    const noise: number[] = [];
    const result = actor.choose(
        s,
        options,
        () => {
            const v = draw();
            noise.push(v);
            return v;
        },
        0.1,
    );
    function alternative(observation: Obs, model = actor.m) {
        const shadow = new Agent(model);
        shadow.past = copy.past.slice();
        shadow.prev = copy.prev;
        shadow.last = copy.last;
        let i = 0;
        return shadow.choose(observation, options, () => noise[i++]!, 0.1).a;
    }
    return {
        ...result,
        hidden: s.pending ? alternative({ ...s, pending: undefined }) : undefined,
        withoutUI: s.ui ? alternative({ ...s, ui: undefined }) : undefined,
        withoutSpatial: actor.m.spatial && !s.bank ? alternative(s, { ...actor.m, spatial: undefined }) : undefined,
        withoutDestinations:
            !s.bank && (actor.m.booth || actor.m.target)
                ? alternative(s, { ...actor.m, booth: undefined, target: undefined })
                : undefined,
        withoutClock: actor.m.clock ? alternative({ ...s, elapsed: undefined }) : undefined,
        withoutQuantity: actor.m.quantity && s.bank ? alternative(s, { ...actor.m, quantity: undefined }) : undefined,
        withoutHistory: s.history ? alternative({ ...s, history: undefined }) : undefined,
    };
}
