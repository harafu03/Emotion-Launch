import { MemoryPresenceStore } from './presence.store.js';
describe('MemoryPresenceStore', () => {
  it('tracks distinct device sockets without overwriting or removing other devices', async () => {
    const store = new MemoryPresenceStore();
    await store.set({ socketId: 'a', userId: 'one', lastSeenAt: 1 });
    await store.set({ socketId: 'b', userId: 'one', lastSeenAt: 2 });
    await store.remove('a');
    expect(await store.get('a')).toBeUndefined();
    expect(await store.get('b')).toEqual({
      socketId: 'b',
      userId: 'one',
      lastSeenAt: 2,
    });
    expect(await store.list()).toHaveLength(1);
  });
  it('does not leak mutable references out of the store', async () => {
    const store = new MemoryPresenceStore();
    const record = { socketId: 'a', userId: 'one', lastSeenAt: 1 };
    await store.set(record);
    record.lastSeenAt = 99;
    const copy = await store.get('a');
    copy!.lastSeenAt = 100;
    expect((await store.get('a'))?.lastSeenAt).toBe(1);
  });
});
