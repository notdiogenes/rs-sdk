// Shared by the task process, plan controller and read-only audit projection.
// Only authored, player-facing sentences cross this boundary. A missing
// explanation is valid. Never substitute logs, variable names or raw payloads.
export type ActivityExplanation = Partial<Record<'purpose'|'decision'|'quantity'|'outcome',string>>;
const parts = ['purpose','decision','quantity','outcome'] as const;
type Data = Record<string,any>;
export function explanation(value:unknown): ActivityExplanation | undefined {
    if (!value || typeof value!=='object' || Array.isArray(value)) return;
    const out:ActivityExplanation={};
    for (const key of parts) {
        const text=(value as Data)[key];
        if (typeof text==='string' && text.trim() && text.length<=360 && !/[\r\n]/.test(text)) out[key]=text.trim();
    }
    return Object.keys(out).length ? out : undefined;
}

export function explanationText(value:unknown) {
    const safe=explanation(value);
    return safe ? [...new Set(parts.map(k=>safe[k]).filter((s):s is string=>!!s))] : [];
}

// Read paths must not invent decisions for historical or incomplete signals.
export function explainSignal(d:Data) {
    return d.truncated ? undefined : explanation(d.explanation);
}
