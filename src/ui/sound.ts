import { requireOptionalNativeModule } from 'expo';
import { DEFAULT_SOUND, type SoundChoice } from '../domain/sound';

/**
 * The sound a press makes. Which one, or none, is chosen in Settings > Sound.
 * It is played by the small native module in modules/tap-sound, which starts a sound the moment it is asked.
 */
const native = requireOptionalNativeModule<{ prepare(): void; play(name: string): void }>('TapSound');

let choice: SoundChoice = DEFAULT_SOUND;
native?.prepare();

/** Follows the choice in Settings. */
export function setSound(value: SoundChoice): void {
  choice = value;
}

export function pop(): void {
  if (choice !== 'off') native?.play(choice);
}
