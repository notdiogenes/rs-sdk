import type { Option } from '../leg2/actor';

// Only client observations and successful submissions. No command masking.
export class InterfaceRequests {
    opens: number[] = [];
    closes: number[] = [];
    sent(a: Option, tick: number) {
        if (a.kind === 'open') this.opens.push(tick);
        if (a.kind === 'close') this.closes.push(tick);
    }
    observe(tick: number, open: boolean) {
        if (open) this.opens.length = 0;
        else this.closes.length = 0;
        while (this.opens.length && tick - this.opens[0]! > 8) this.opens.shift();
        while (this.closes.length && tick - this.closes[0]! > 8) this.closes.shift();
        if (!this.opens.length && !this.closes.length) return undefined;
        return [
            this.opens.length,
            this.closes.length,
            (tick - (this.opens[0] ?? tick)) / 8,
            (tick - (this.closes[0] ?? tick)) / 8,
        ];
    }
}
export class ModalFeed {
    queue: { open: boolean; due: number }[] = [];
    constructor(
        public visible: boolean,
        private draw: () => number,
        private lag: number,
    ) {}
    submit(tick: number, open: boolean) {
        const due = tick + 1 + Math.floor(this.draw() * (1 + this.lag));
        this.queue.push({ open, due: Math.max(this.queue.at(-1)?.due ?? 0, due) });
    }
    read(tick: number) {
        while (this.queue.length && this.queue[0]!.due <= tick) this.visible = this.queue.shift()!.open;
        return this.visible;
    }
}
