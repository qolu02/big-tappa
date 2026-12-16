import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { WINDOW_MONTHS, planAlerts } from '../domain/alerts';
import { addMonths, toDay } from '../domain/days';
import { listHolidays } from '../domain/holidays';
import { fullName, getSettings, listClocks, listPeople } from '../db/repo';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function alertsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Ask for notification permission. Called when the user first turns an alert on. */
export async function requestAlerts(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

let running: Promise<void> | null = null;
let again = false;

/**
 * Replace every pending alert with the ones that should exist right now.
 * Runs when the app opens and after any change to people, clocks or settings.
 */
export function syncAlerts(db: SQLiteDatabase): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce(db);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce(db: SQLiteDatabase): Promise<void> {
  if (!(await alertsAllowed())) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const now = new Date();
  const [people, clocks, settings] = [await listPeople(db), await listClocks(db), await getSettings(db)];
  const today = toDay(now);
  const holidays = listHolidays(settings.holidaySets, today, addMonths(today, WINDOW_MONTHS + 1)).starts;

  const plan = planAlerts(
    {
      people: people.map((p) => ({ id: p.id, name: fullName(p), birthday: p.birthday })),
      clocks: clocks.map((c) => ({
        personId: c.personId,
        name: fullName(c),
        clock: c.clock,
        // A check without an alert of its own follows the default from Settings.
        alertLeads: c.alertCustom ? c.alertLeads : settings.alerts.checkLeads,
      })),
      holidays,
      settings: settings.alerts,
    },
    now,
  );

  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const alert of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: alert.key,
      content: { title: alert.title, body: alert.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: alert.fireAt, channelId: CHANNEL },
    });
  }
}
