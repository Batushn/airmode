import { expect, test } from 'vitest';
import { defaultSettings } from '../src/core/defaults';
import { db } from '../src/core/db';
import { loadStore, settings } from '../src/core/store';

test('a changed key map comes back as it was saved, commands and settings that did not exist yet get their default', async () => {
  const s = structuredClone(defaultSettings()), { Space: _, KeyP: photo, ...keyboard } = s.controls.keyboard;
  const { feed: __, ...older } = s;
  await db.set('kv', 'settings', { ...older, controls: { ...s.controls, keyboard: { ...keyboard, KeyX: 'arm_toggle' } } });
  await loadStore();
  expect(settings.value.controls.keyboard).toEqual({ ...keyboard, KeyX: 'arm_toggle', KeyP: photo });
  expect(settings.value.feed).toEqual(s.feed);
});
