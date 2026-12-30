import { Agent, type Obs, type Option } from '../leg2/actor';

// Same prior observation, previous order, legal choices, weights and noise.
// Only the actual decision advances the live policy and its RNG.
export function audited(actor: Agent, s: Obs, options: Option[], draw: () => number) {
    if (!s.pending && !s.ui)
        return { ...actor.choose(s, options, draw, 0.1), hidden: undefined, withoutUI: undefined };
    const copy = new Agent(actor.m);
    copy.prev = actor.prev;
    copy.last = actor.last;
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
    const twin = new Agent(actor.m);
    twin.prev = copy.prev;
    twin.last = copy.last;
    let j = 0;
    const withoutUI = s.ui ? twin.choose({ ...s, ui: undefined }, options, () => noise[j++]!, 0.1).a : undefined;
    let i = 0;
    const hidden = copy.choose({ ...s, pending: undefined }, options, () => noise[i++]!, 0.1);
    return { ...result, hidden: s.pending ? hidden.a : undefined, withoutUI };
}
