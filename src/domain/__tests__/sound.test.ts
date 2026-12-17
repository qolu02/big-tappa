import { DEFAULT_SOUND, readSound, soundName } from '../sound';

test('a stored sound choice is read back, and anything else falls to the default', () => {
  expect(readSound('thock')).toBe('thock');
  expect(readSound('off')).toBe('off');
  expect(readSound(undefined)).toBe(DEFAULT_SOUND);
  expect(readSound('kazoo')).toBe(DEFAULT_SOUND);
});

test('the old on/off switch is still understood', () => {
  expect(readSound(false)).toBe('off');
  expect(readSound(true)).toBe(DEFAULT_SOUND);
});

test('a choice has a name to show', () => {
  expect(soundName('knock')).toBe('Knock');
  expect(soundName('off')).toBe('Off');
});
