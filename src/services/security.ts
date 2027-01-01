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
    private readonly activeUsers = new Set<string>();
    constructor(private readonly cooldownMs = 15000, private readonly maxConcurrent = 3,
        private readonly maxUsers = 10000, private readonly now = Date.now) {}
    acquire(id: string): (() => void) | undefined {
        const now = this.now();
        for (const [key, expiry] of this.cooldowns) {
            if (expiry <= now) this.cooldowns.delete(key);
        }
        if (this.active >= this.maxConcurrent || this.activeUsers.has(id) || this.cooldowns.has(id) || this.cooldowns.size >= this.maxUsers) return;
        this.cooldowns.set(id, now + this.cooldownMs);
        this.active++;
        this.activeUsers.add(id);
        let released = false;
        return () => { if (!released) { released = true; this.active--; this.activeUsers.delete(id); } };
    }
}

export function safeDisplayRole<T extends { name: string; managed: boolean; editable: boolean; permissions: { bitfield: bigint }; id: string }>(roles: Iterable<T>, name: string, excluded: readonly string[]): T | undefined {
    const matches = [...roles].filter(role => role.name === name);
    if (matches.length === 0) return undefined;
    if (matches.length !== 1) throw new Error('Ambiguous staff role');
    const role = matches[0];
    if (role.managed || !role.editable || role.permissions.bitfield !== BigInt(0) || excluded.includes(role.id)) {
        throw new Error('Unsafe staff role');
    }
    return role;
}

export function isAllowedTrackerUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return (url.protocol === 'https:' || url.protocol === 'http:') &&
            !url.username && !url.password &&
            (url.hostname === 'mctracker.ir' || url.hostname.endsWith('.mctracker.ir'));
    } catch {
        return false;
    }
}

export interface ModerationPolicy {
    ticketChannelIds?: readonly string[];
    ticketCategoryIds?: readonly string[];
}
export interface ModerationInput {
    content: string;
    bot: boolean;
    inGuild: boolean;
    administrator: boolean;
    channelId: string;
    categoryId?: string | null;
    parentChannelId?: string | null;
}
export function shouldModerate(input: ModerationInput, policy: ModerationPolicy = {}): boolean {
    if (input.bot || !input.inGuild || input.administrator) return false;
    if (policy.ticketChannelIds?.includes(input.channelId) ||
        (input.parentChannelId && policy.ticketChannelIds?.includes(input.parentChannelId)) ||
        (input.categoryId && policy.ticketCategoryIds?.includes(input.categoryId))) return false;
    const inviteRegex = /(?:https?:\/\/)?(?:www\.)?discord(?:\.gg|\.io|\.me|\.li|\.com|\.net)\/[^\s]+/i;
    const ipRegex = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
    if (inviteRegex.test(input.content) || ipRegex.test(input.content)) return true;
    const urls = input.content.match(/\bhttps?:\/\/\S+/gi);
    return urls?.some(url => !isAllowedTrackerUrl(url)) ?? false;
}

export function isAllowedFaviconUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.port && isAllowedTrackerUrl(value);
    } catch {
        return false;
    }
}
