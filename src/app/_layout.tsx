import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Keyboard, TextInput, View } from 'react-native';
import { syncAlerts } from '../alerts/sync';
import { migrate } from '../db/schema';
import { alertTarget } from '../domain/alerts';
import { getSettings } from '../db/repo';
import { subscribe, useQuery } from '../db/store';
import { DialogHost } from '../ui/dialog';
import { setSound, setVolume } from '../ui/sound';
import { Grain, useTheme } from '../ui/kit';
import { ThemeProvider } from '../ui/theme';

/** Keeps pending alerts in step with the data: on open, on return, and after every change. */
function AlertKeeper() {
  const db = useSQLiteContext();
  useEffect(() => {
    const run = () => {
      syncAlerts(db).catch(() => {
        // Alerts are best-effort; a failed sync is retried on the next change or open.
      });
    };
    run();
    // Changes often come in a burst (several checks tapped one after another); wait for a pause and sync once.
    let pause: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(pause);
      pause = setTimeout(run, 1200);
    };
    const unsubscribe = subscribe(soon);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => {
      clearTimeout(pause);
      unsubscribe();
      appState.remove();
    };
  }, [db]);
  return null;
}

/** Keeps the press sound and its volume in step with Settings > Sound. */
function SoundKeeper() {
  const settings = useQuery(getSettings);
  const sound = settings?.sound;
  const volume = settings?.volume;
  useEffect(() => {
    if (sound !== undefined) setSound(sound);
  }, [sound]);
  useEffect(() => {
    if (volume !== undefined) setVolume(volume);
  }, [volume]);
  return null;
}

/** A tap on an alert opens what it was about: the person, the task, or the calendar for a holiday. */
function AlertOpener() {
  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!tapped || tapped.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = alertTarget(tapped.notification.request.identifier);
    // Forget the tap, so coming back to the app later does not open the same page again.
    Notifications.clearLastNotificationResponse();
    if (target === 'calendar') router.navigate('/birthdays');
    else if (target && 'task' in target) router.push(`/task/${target.task}`);
    else if (target) router.push(`/profile/${target.person}`);
  }, [tapped]);
  return null;
}

/** The box being typed in, if any. */
const typingIn = () => TextInput.State.currentlyFocusedInput();

function Screens() {
  const t = useTheme();
  // Closing the keyboard (the phone's back button or its own hide key) leaves a box focused on Android, cursor
  // still blinking. Finish the edit instead.
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => typingIn()?.blur());
    return () => hidden.remove();
  }, []);
  return (
    <View
      style={{ flex: 1, backgroundColor: t.bg }}
      // A touch anywhere but the box being typed in finishes the edit. The touch itself still goes where it was aimed.
      onTouchStart={(event) => {
        const box = typingIn();
        if (box && event.target !== box) box.blur();
      }}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {/* Every screen draws its own header band, so the navigator's is off. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
      {/* One sheet of paper grain over everything, so every surface shares the same texture. */}
      <AlertOpener />
      <Grain />
      <DialogHost />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="bigtappa.db" onInit={migrate}>
      <AlertKeeper />
      <SoundKeeper />
      <ThemeProvider>
        <Screens />
      </ThemeProvider>
    </SQLiteProvider>
  );
}
