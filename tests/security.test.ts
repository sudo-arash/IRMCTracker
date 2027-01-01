import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathSegment, validUuid, validUsername, retryableMethod, RequestGate, safeDisplayRole, isAllowedTrackerUrl, shouldModerate, isAllowedFaviconUrl } from '../src/services/security';
import { Cache } from '../src/services/cacheService';

test('path segments preserve ordinary names and encode delimiters', () => {
    assert.equal(pathSegment('My.Server-1'), 'My.Server-1');
    assert.equal(pathSegment('a?b#c'), 'a%3Fb%23c');
});
test('reject ambiguous or invalid path segments', () => {
    for (const value of ['', '.', '..', 'a/b', 'a\\b', '%2f', 'a\n', 'a\u0000']) {
        assert.throws(() => pathSegment(value));
    }
});
test('validate Minecraft usernames', () => {
    assert.equal(validUsername('Player_123'), true);
    for (const value of ['ab', 'a/b', 'a b', 'a'.repeat(17)]) assert.equal(validUsername(value), false);
});
test('validate UUIDs', () => {
    assert.equal(validUuid('0123456789abcdef0123456789abcdef'), true);
    assert.equal(validUuid('01234567-89ab-cdef-0123-456789abcdef'), true);
    assert.equal(validUuid('invalid'), false);
});
test('only read methods are retried', () => {
    for (const method of ['GET', 'head', 'options']) assert.equal(retryableMethod(method), true);
    for (const method of ['post', 'put', 'patch', 'delete', undefined]) assert.equal(retryableMethod(method), false);
});
test('request gate limits concurrency and cooldown', () => {
    let now = 0;
    const gate = new RequestGate(100, 1, 3, () => now);
    const release = gate.acquire('a')!;
    assert.equal(typeof release, 'function');
    assert.equal(gate.acquire('b'), undefined);
    release();
    release();
    assert.equal(gate.acquire('a'), undefined);
    now = 100;
    assert.equal(typeof gate.acquire('a'), 'function');
    assert.equal(gate.acquire('b'), undefined);
});
test('request gate bounds remembered users', () => {
    let now = 0;
    const gate = new RequestGate(100, 2, 1, () => now);
    gate.acquire('a')!();
    assert.equal(gate.acquire('b'), undefined);
    now = 100;
    assert.equal(typeof gate.acquire('b'), 'function');
});
test('cache expires entries at TTL boundary', () => {
    let now = 0;
    const cache = new Cache<number>(1, 2, () => now);
    cache.set('a', 1);
    now = 999;
    assert.equal(cache.get('a'), 1);
    now = 1000;
    assert.equal(cache.get('a'), undefined);
});
test('cache evicts oldest and supports replacement', () => {
    const cache = new Cache<number>(60, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 3);
    cache.set('c', 4);
    assert.equal(cache.get('b'), undefined);
    assert.equal(cache.get('a'), 3);
    assert.equal(cache.get('c'), 4);
    cache.clear();
    assert.equal(cache.get('a'), undefined);
});

test('same user cannot overlap requests after cooldown expires', () => {
    let now = 0;
    const gate = new RequestGate(100, 3, 10, () => now);
    const release = gate.acquire('a')!;
    now = 101;
    assert.equal(gate.acquire('a'), undefined);
    release();
    assert.equal(typeof gate.acquire('a'), 'function');
});
test('display role selection rejects privileged, managed and ambiguous roles', () => {
    const role = { id: '1', name: 'Example Staff', managed: false, editable: true, permissions: { bitfield: BigInt(0) } };
    assert.equal(safeDisplayRole([role], role.name, []), role);
    assert.equal(safeDisplayRole([], role.name, []), undefined);
    assert.throws(() => safeDisplayRole([role, {...role, id: '2'}], role.name, []));
    assert.throws(() => safeDisplayRole([{...role, managed: true}], role.name, []));
    assert.throws(() => safeDisplayRole([{...role, editable: false}], role.name, []));
    assert.throws(() => safeDisplayRole([{...role, permissions: {bitfield: BigInt(8)}}], role.name, []));
    assert.throws(() => safeDisplayRole([role], role.name, ['1']));
});

test('tracker URL allowlist requires exact domain or subdomain', () => {
    assert.equal(isAllowedTrackerUrl('https://mctracker.ir/path'), true);
    assert.equal(isAllowedTrackerUrl('https://api.mctracker.ir/'), true);
    for (const value of ['https://notmctracker.ir', 'https://mctracker.ir.example.com', 'https://mctracker.ir@example.com', 'https://user@mctracker.ir', 'not a URL', 'ftp://mctracker.ir']) {
        assert.equal(isAllowedTrackerUrl(value), false);
    }
});

const ordinaryMessage = { content: 'https://example.org', bot: false, inGuild: true, administrator: false, channelId: 'general' };
test('moderation blocks external URLs and allows tracker URLs', () => {
    assert.equal(shouldModerate(ordinaryMessage), true);
    assert.equal(shouldModerate({...ordinaryMessage, content: 'https://mctracker.ir/news'}), false);
    assert.equal(shouldModerate({...ordinaryMessage, content: 'hello everyone'}), false);
});
test('moderation blocks invites and IPv4 advertisements', () => {
    for (const content of ['discord.gg/example', 'https://discord.com/invite/example', '192.0.2.1']) {
        assert.equal(shouldModerate({...ordinaryMessage, content}), true);
    }
});
test('moderation checks every URL in a message', () => {
    assert.equal(shouldModerate({...ordinaryMessage, content: 'https://mctracker.ir https://example.org'}), true);
});
test('moderation exempts administrators, bots and DMs', () => {
    for (const overrides of [{administrator: true}, {bot: true}, {inGuild: false}]) {
        assert.equal(shouldModerate({...ordinaryMessage, ...overrides}), false);
    }
});
test('configured ticket channels are exempt', () => {
    assert.equal(shouldModerate({...ordinaryMessage, channelId: 'ticket1'}, {ticketChannelIds: ['ticket1']}), false);
    assert.equal(shouldModerate(ordinaryMessage, {ticketChannelIds: ['ticket1']}), true);
});
test('configured ticket categories exempt their children', () => {
    assert.equal(shouldModerate({...ordinaryMessage, categoryId: 'support'}, {ticketCategoryIds: ['support']}), false);
    assert.equal(shouldModerate({...ordinaryMessage, categoryId: 'other'}, {ticketCategoryIds: ['support']}), true);
});
test('threads inherit trusted ticket channel exemption', () => {
    assert.equal(shouldModerate({...ordinaryMessage, parentChannelId: 'ticket1'}, {ticketChannelIds: ['ticket1']}), false);
});
test('channel names alone never exempt moderation', () => {
    assert.equal(shouldModerate({...ordinaryMessage, channelId: 'ticket-example'}), true);
});
test('missing ticket configuration fails closed', () => {
    assert.equal(shouldModerate(ordinaryMessage, {}), true);
});
test('request gate releases capacity after a rejected operation', async () => {
    const gate = new RequestGate(100, 1);
    const release = gate.acquire('a')!;
    await assert.rejects(async () => { try { throw new Error('failure'); } finally { release(); } });
    assert.equal(typeof gate.acquire('b'), 'function');
});

test('favicon policy accepts trusted HTTPS origins', () => {
    assert.equal(isAllowedFaviconUrl('https://mctracker.ir/icon.png'), true);
    assert.equal(isAllowedFaviconUrl('https://cdn.mctracker.ir/icon.png'), true);
});
test('favicon policy rejects insecure schemes and nonstandard ports', () => {
    for (const url of ['http://mctracker.ir/icon.png', 'https://mctracker.ir:8443/icon.png', 'file:///tmp/icon.png', 'invalid']) assert.equal(isAllowedFaviconUrl(url), false);
});
test('favicon policy rejects untrusted hosts and credentials', () => {
    for (const url of ['https://example.org/icon.png', 'https://127.0.0.1/icon.png', 'https://user@mctracker.ir/icon.png', 'https://notmctracker.ir/icon.png']) assert.equal(isAllowedFaviconUrl(url), false);
});
