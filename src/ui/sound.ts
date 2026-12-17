import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

/**
 * The app's one sound: a soft pop when something is pressed. It can be turned off in Settings.
 * A few players take turns, so quick taps each get their pop without cutting the last one short.
 */
const VOICES = 3;
let players: AudioPlayer[] | null = null;
let next = 0;
let on = true;

function ready(): AudioPlayer[] {
  if (!players) {
    // Lie alongside whatever else is playing: a tap must never pause someone's music.
    setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false, shouldPlayInBackground: false }).catch(() => {});
    players = Array.from({ length: VOICES }, () => {
      const player = createAudioPlayer(require('../../assets/sounds/pop.wav'));
      player.volume = 0.6;
      return player;
    });
  }
  return players;
}

/** Follows the Sound switch in Settings. */
export function setSound(value: boolean): void {
  on = value;
  if (on) ready();
}

export function pop(): void {
  if (!on) return;
  try {
    const player = ready()[next];
    next = (next + 1) % VOICES;
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // A sound that cannot play is not worth interrupting anyone for.
  }
}
