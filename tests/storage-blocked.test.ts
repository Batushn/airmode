// A browser that forbids storage (strict privacy settings, some embedded views) throws on the mere look at it. The game has to start all the same.
import { expect, test } from 'vitest';

test('starts and keeps settings for the visit when storage is forbidden', async () => {
  const deny = () => { throw new DOMException('The operation is insecure', 'SecurityError'); };
  for (const name of ['localStorage', 'sessionStorage', 'indexedDB']) Object.defineProperty(globalThis, name, { get: deny, configurable: true });
  const store = await import('../src/core/store');
  await store.loadStore();
  expect(store.booted.value).toBe(true);
  store.setSetting('pilot_name', 'Test');
  expect(store.settings.value.pilot_name).toBe('Test');
  const content = await import('../src/ui/content');
  expect(content.lastSession.value).toBe(null);
});
