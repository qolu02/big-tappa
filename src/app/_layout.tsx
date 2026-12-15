import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { syncAlerts } from '../alerts/sync';
import { migrate } from '../db/schema';
import { subscribe } from '../db/store';
import { useTheme } from '../ui/kit';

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
    const unsubscribe = subscribe(run);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [db]);
  return null;
}

export default function RootLayout() {
  const t = useTheme();
  return (
    <SQLiteProvider databaseName="habbit.db" onInit={migrate}>
      <AlertKeeper />
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bg },
          headerTintColor: t.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="person/[id]" options={{ title: 'Person' }} />
        <Stack.Screen name="clock/[personId]" options={{ title: 'Clock' }} />
      </Stack>
    </SQLiteProvider>
  );
}
