import { DEFAULT_SOUND, DEFAULT_VOLUME, LOUDEST, QUIETEST, gain, readSound, readVolume, soundName } from '../sound';

test('a stored volume is read back, and anything unusable falls to the default', () => {
  expect(readVolume(4)).toBe(4);
  expect(readVolume(undefined)).toBe(DEFAULT_VOLUME);
  expect(readVolume('loud')).toBe(DEFAULT_VOLUME);
  expect(readVolume(NaN)).toBe(DEFAULT_VOLUME);
});

test('a volume out of range is brought in', () => {
  expect(readVolume(0)).toBe(QUIETEST);
  expect(readVolume(99)).toBe(LOUDEST);
  expect(readVolume(4.6)).toBe(5);
});

test('the loudest volume plays at full level and quieter ones fall away faster than a straight line', () => {
  expect(gain(LOUDEST)).toBe(1);
  expect(gain(5)).toBeCloseTo(0.25);
  expect(gain(QUIETEST)).toBeGreaterThan(0);
});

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
