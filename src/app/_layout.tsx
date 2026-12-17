import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { syncAlerts } from '../alerts/sync';
import { migrate } from '../db/schema';
import { subscribe } from '../db/store';
import { DialogHost } from '../ui/dialog';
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

function Screens() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {/* Every screen draws its own header band, so the navigator's is off. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
      {/* One sheet of paper grain over everything, so every surface shares the same texture. */}
      <Grain />
      <DialogHost />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="bigtappa.db" onInit={migrate}>
      <AlertKeeper />
      <ThemeProvider>
        <Screens />
      </ThemeProvider>
    </SQLiteProvider>
  );
}
