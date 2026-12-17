/** The sounds a press can make. Each is a file in assets/sounds, made by scripts/build-sounds.py. */
export const SOUNDS = [
  { key: 'pop', name: 'Pop' },
  { key: 'thock', name: 'Thock' },
  { key: 'knock', name: 'Knock' },
  { key: 'tick', name: 'Tick' },
  { key: 'key', name: 'Key' },
  { key: 'drop', name: 'Drop' },
] as const;

export type SoundKey = (typeof SOUNDS)[number]['key'];
export type SoundChoice = SoundKey | 'off';

export const DEFAULT_SOUND: SoundChoice = 'pop';

/** What Settings shows for a choice. */
export const soundName = (choice: SoundChoice): string => SOUNDS.find((s) => s.key === choice)?.name ?? 'Off';

/** Reads a stored choice. The setting began as a plain on/off switch, so true and false are still understood. */
export function readSound(stored: unknown): SoundChoice {
  if (stored === false || stored === 'off') return 'off';
  return SOUNDS.find((s) => s.key === stored)?.key ?? DEFAULT_SOUND;
}
