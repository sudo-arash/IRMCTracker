interface CacheItem<T> {
    data: T;
    timestamp: number;
}

export class Cache<T> {
    private cache: Map<string, CacheItem<T>> = new Map();
    private ttl: number;

    constructor(ttlSeconds: number, private readonly maxEntries = 2048, private readonly now = Date.now) {
        if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new Error('Invalid cache capacity');
        this.ttl = ttlSeconds * 1000; // Convert to milliseconds
    }

    set(key: string, value: T): void {
        this.cache.delete(key);
        if (this.cache.size >= this.maxEntries) {
            const oldest = this.cache.keys().next();
            if (!oldest.done) this.cache.delete(oldest.value);
        }
        this.cache.set(key, {
            data: value,
            timestamp: this.now()
        });
    }

    get(key: string): T | undefined {
        const item = this.cache.get(key);
        if (!item) return undefined;

        if (this.now() - item.timestamp >= this.ttl) {
            this.cache.delete(key);
            return undefined;
        }

        return item.data;
    }

    clear(): void {
        this.cache.clear();
    }
}
