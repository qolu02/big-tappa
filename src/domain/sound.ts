/** The sounds a press can make. Each is a file in modules/tap-sound, made by scripts/build-sounds.py. */
export const SOUNDS = [
  { key: 'pop', name: 'Pop' },
  { key: 'thock', name: 'Thock' },
  { key: 'knock', name: 'Knock' },
  { key: 'tick', name: 'Tick' },
  { key: 'key', name: 'Key' },
] as const;

export type SoundKey = (typeof SOUNDS)[number]['key'];
export type SoundChoice = SoundKey | 'off';

export const DEFAULT_SOUND: SoundChoice = 'thock';

/** What Settings shows for a choice. */
export const soundName = (choice: SoundChoice): string => SOUNDS.find((s) => s.key === choice)?.name ?? 'Off';

/** How loud a press is, as Settings shows it: a whole number from QUIETEST to LOUDEST. */
export const QUIETEST = 1;
export const LOUDEST = 10;
export const DEFAULT_VOLUME = LOUDEST;

/** Reads a stored volume. Anything that is not a number falls to the default; one out of range is brought in. */
export function readVolume(stored: unknown): number {
  if (typeof stored !== 'number' || !Number.isFinite(stored)) return DEFAULT_VOLUME;
  return Math.max(QUIETEST, Math.min(LOUDEST, Math.round(stored)));
}

/**
 * The share of full level to play at, from 0 to 1. Squared, because the ear hears level in ratios: on a
 * straight line the lower half of the slider would all sound about as loud as the top.
 */
export const gain = (volume: number): number => (readVolume(volume) / LOUDEST) ** 2;

/** Reads a stored choice. The setting began as a plain on/off switch, so true and false are still understood. */
export function readSound(stored: unknown): SoundChoice {
  if (stored === false || stored === 'off') return 'off';
  return SOUNDS.find((s) => s.key === stored)?.key ?? DEFAULT_SOUND;
}
