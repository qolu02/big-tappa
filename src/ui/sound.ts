import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { DEFAULT_SOUND, type SoundChoice, type SoundKey } from '../domain/sound';

/**
 * The sound a press makes. Which one, or none, is chosen in Settings > Sound.
 * A few players take turns, so quick taps each get their sound without cutting the last one short.
 */
const FILES: Record<SoundKey, number> = {
  pop: require('../../assets/sounds/pop.wav'),
  thock: require('../../assets/sounds/thock.wav'),
  knock: require('../../assets/sounds/knock.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  key: require('../../assets/sounds/key.wav'),
  drop: require('../../assets/sounds/drop.wav'),
};

const VOICES = 3;
let choice: SoundChoice = DEFAULT_SOUND;
let loaded: SoundKey | null = null;
let players: AudioPlayer[] = [];
let next = 0;

function ready(key: SoundKey): AudioPlayer[] {
  if (loaded !== key) {
    // Lie alongside whatever else is playing: a tap must never pause someone's music.
    if (loaded === null) setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false, shouldPlayInBackground: false }).catch(() => {});
    for (const old of players) old.remove();
    players = Array.from({ length: VOICES }, () => {
      const player = createAudioPlayer(FILES[key]);
      player.volume = 0.6;
      return player;
    });
    loaded = key;
    next = 0;
  }
  return players;
}

/** Follows the choice in Settings. */
export function setSound(value: SoundChoice): void {
  choice = value;
  try {
    if (choice !== 'off') ready(choice);
  } catch {
    // Without a sound the app is only quieter.
  }
}

export function pop(): void {
  if (choice === 'off') return;
  try {
    const player = ready(choice)[next];
    next = (next + 1) % VOICES;
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // A sound that cannot play is not worth interrupting anyone for.
  }
}
