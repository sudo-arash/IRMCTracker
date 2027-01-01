export function pathSegment(value: String): string {
    const text = String(value);
    if (!text || text === '.' || text === '..' || /[\\/%\u0000-\u001f\u007f]/.test(text)) throw new Error('Invalid path segment');
    return encodeURIComponent(text);
}

export function validUuid(value: string): boolean {
    return /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value);
}

export function validUsername(value: string): boolean {
    return /^[A-Za-z0-9_]{3,16}$/.test(value);
}

export function retryableMethod(method?: string): boolean {
    return ['get', 'head', 'options'].includes((method ?? '').toLowerCase());
}

export class RequestGate {
    private readonly cooldowns = new Map<string, number>();
    private active = 0;
    constructor(private readonly cooldownMs = 15000, private readonly maxConcurrent = 3,
        private readonly maxUsers = 10000, private readonly now = Date.now) {}
    acquire(id: string): (() => void) | undefined {
        const now = this.now();
        for (const [key, expiry] of this.cooldowns) {
            if (expiry <= now) this.cooldowns.delete(key);
        }
        if (this.active >= this.maxConcurrent || this.cooldowns.has(id) || this.cooldowns.size >= this.maxUsers) return;
        this.cooldowns.set(id, now + this.cooldownMs);
        this.active++;
        let released = false;
        return () => { if (!released) { released = true; this.active--; } };
    }
}
