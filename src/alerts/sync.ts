import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { WINDOW_MONTHS, planAlerts } from '../domain/alerts';
import { addMonths, toDay } from '../domain/days';
import { listHolidays } from '../domain/holidays';
import { fullName, getSettings, listClocks, listPeople } from '../db/repo';
import { listTaskLoops } from '../db/tasks';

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

/** The alerts this run of the app has set, by key, each with what it says and when. Null until the first sync. */
let pending: Map<string, string> | null = null;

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

/** Whether this run of the app has already asked for permission on its own. */
let asked = false;

/**
 * Alerts are on from the start, so nobody has to flip a switch to get them, which means the switch cannot be
 * the only moment to ask. The first time there is a person or a task's loop to alert about, ask. Once in a run of the app;
 * the phone itself stops showing the question after it has been refused.
 */
async function allowedOrAsk(db: SQLiteDatabase): Promise<boolean> {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (asked || !now.canAskAgain) return false;
  const [people, clocks] = [await listPeople(db), await listClocks(db)];
  if (!people.some((p) => p.birthday) && clocks.length === 0 && (await listTaskLoops(db)).length === 0) return false;
  asked = true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function syncOnce(db: SQLiteDatabase): Promise<void> {
  if (!(await allowedOrAsk(db))) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const now = new Date();
  const [people, clocks, settings] = [await listPeople(db), await listClocks(db), await getSettings(db)];
  const taskLoops = await listTaskLoops(db);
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
      // A task's loop is alerted about on the same terms: its own times, or the default from Settings.
      tasks: taskLoops.map((l) => ({ id: l.taskId, name: l.name, clock: l.clock, alertLeads: l.alertCustom ? l.alertLeads : settings.alerts.checkLeads })),
      holidays,
      settings: settings.alerts,
    },
    now,
  );

  // The first sync after the app starts replaces everything. After that only the differences are sent to
  // Android: a tap on one check moves one or two alerts, not all of them.
  const wanted = new Map(plan.map((alert) => [alert.key, `${alert.fireAt.getTime()}|${alert.title}|${alert.body}`]));
  try {
    if (!pending) {
      await Notifications.cancelAllScheduledNotificationsAsync();
      pending = new Map();
    }
    for (const key of [...pending.keys()]) {
      if (wanted.get(key) === pending.get(key)) continue;
      // Gone, or changed: a changed one is scheduled afresh below.
      await Notifications.cancelScheduledNotificationAsync(key);
      pending.delete(key);
    }
    for (const alert of plan) {
      if (pending.has(alert.key)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: alert.key,
        content: { title: alert.title, body: alert.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: alert.fireAt, channelId: CHANNEL },
      });
      pending.set(alert.key, wanted.get(alert.key)!);
    }
  } catch (error) {
    // What is pending is no longer known for sure; the next sync starts from nothing again.
    pending = null;
    throw error;
  }
}
