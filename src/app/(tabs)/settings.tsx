import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Switch, Text, View } from 'react-native';
import { requestAlerts } from '../../alerts/sync';
import { buildBackup, parseBackup, restoreBackup } from '../../db/backup';
import {
  type AppSettings,
  addCustomField,
  deleteField,
  deleteGroup,
  getSettings,
  listFields,
  listGroups,
  renameField,
  renameGroup,
  setFieldEnabled,
  setSetting,
} from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { toDay } from '../../domain/days';
import { Button, Input, Label, Note, Section, styles, useTheme } from '../../ui/kit';

const pad = (n: number) => String(n).padStart(2, '0');

/** "0, 7" -> [0, 7]; null when the text is not a list of day counts. */
function parseLeads(text: string): number[] | null {
  const items = text.split(',').map((s) => s.trim()).filter(Boolean);
  const numbers = items.map((s) => (/^\d{1,3}$/.test(s) ? parseInt(s, 10) : NaN));
  if (numbers.some((n) => Number.isNaN(n) || n > 365)) return null;
  return [...new Set(numbers)].sort((a, b) => a - b);
}

function parseTime(text: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const hour = parseInt(m[1], 10);
  const minute = parseInt(m[2], 10);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

/** A text row that saves when the user leaves it, with a rename and delete affordance. */
function EditableRow(props: { value: string; onRename: (name: string) => void; onDelete: () => void }) {
  const [text, setText] = useState(props.value);
  useEffect(() => setText(props.value), [props.value]);
  const commit = () => {
    const name = text.trim();
    if (name && name !== props.value) props.onRename(name);
    else setText(props.value);
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
      <Input value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} style={{ flex: 1 }} />
      <Button label="Delete" kind="danger" onPress={props.onDelete} />
    </View>
  );
}

export default function SettingsScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const fields = useQuery(listFields);
  const groups = useQuery(listGroups);
  const settings = useQuery(getSettings);

  const [newField, setNewField] = useState('');
  const [birthdayLeads, setBirthdayLeads] = useState('');
  const [holidayLeads, setHolidayLeads] = useState('');
  const [time, setTime] = useState('');

  const alerts = settings?.alerts;
  useEffect(() => {
    if (!alerts) return;
    setBirthdayLeads(alerts.birthdayLeads.join(', '));
    setHolidayLeads(alerts.holidayLeads.join(', '));
    setTime(`${alerts.hour}:${pad(alerts.minute)}`);
  }, [alerts?.birthdayLeads.join(), alerts?.holidayLeads.join(), alerts?.hour, alerts?.minute]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings || !fields || !groups) return null;

  const update = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    await setSetting(db, key, value);
    changed();
  };

  const run = async (work: Promise<unknown>) => {
    await work;
    changed();
  };

  const saveBirthdayLeads = async () => {
    const leads = parseLeads(birthdayLeads);
    if (!leads) {
      Alert.alert('Check the days', 'Enter day counts separated by commas, for example: 0, 7');
      setBirthdayLeads(settings.alerts.birthdayLeads.join(', '));
      return;
    }
    // Turning birthday alerts on is the moment to ask for notification permission.
    if (leads.length > 0 && !(await requestAlerts())) {
      Alert.alert('Notifications are off', 'Allow notifications for Habbit in your phone settings to get alerts.');
    }
    update('alerts', { ...settings.alerts, birthdayLeads: leads });
  };

  const saveHolidayLeads = () => {
    const leads = parseLeads(holidayLeads);
    if (!leads) {
      Alert.alert('Check the days', 'Enter day counts separated by commas, for example: 0, 7');
      setHolidayLeads(settings.alerts.holidayLeads.join(', '));
      return;
    }
    update('alerts', { ...settings.alerts, holidayLeads: leads });
  };

  const saveTime = () => {
    const parsed = parseTime(time);
    if (!parsed) {
      Alert.alert('Check the time', 'Use 24-hour time such as 9:00 or 18:30.');
      setTime(`${settings.alerts.hour}:${pad(settings.alerts.minute)}`);
      return;
    }
    update('alerts', { ...settings.alerts, ...parsed });
  };

  const setHolidayAlerts = async (on: boolean) => {
    if (on) await requestAlerts();
    update('alerts', { ...settings.alerts, holidayAlerts: on });
  };

  const exportData = async () => {
    try {
      const backup = await buildBackup(db);
      const file = new File(Paths.cache, `habbit-backup-${toDay(new Date())}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(backup, null, 1));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your Habbit backup' });
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const importData = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
      if (picked.canceled) return;
      const parsed = parseBackup(await new File(picked.assets[0].uri).text());
      if (!parsed.ok) {
        Alert.alert('Cannot import', parsed.reason);
        return;
      }
      Alert.alert(
        'Replace everything?',
        `This backup has ${parsed.summary}. Importing it replaces all the data currently in the app.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: async () => {
              try {
                await restoreBackup(db, parsed.backup);
                changed();
                Alert.alert('Imported', `Restored ${parsed.summary}.`);
              } catch (e) {
                Alert.alert('Import failed', e instanceof Error ? e.message : 'Nothing was changed.');
              }
            },
          },
        ],
      );
    } catch (e) {
      Alert.alert('Import failed', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const confirmDelete = (what: string, detail: string, work: () => Promise<unknown>) =>
    Alert.alert(`Delete ${what}?`, detail, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run(work()) },
    ]);

  const prefabs = fields.filter((f) => f.kind === 'prefab');
  const custom = fields.filter((f) => f.kind === 'custom');
  const text = { color: t.text, fontSize: 15, flex: 1 } as const;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
      <Section title="Fields for every person">
        {prefabs.map((f) => (
          <View key={f.id} style={[styles.row, { paddingVertical: 4 }]}>
            <Text style={text}>{f.label}</Text>
            <Switch value={f.enabled} onValueChange={(on) => run(setFieldEnabled(db, f.id, on))} />
          </View>
        ))}
        <Label>Your own fields</Label>
        {custom.map((f) => (
          <EditableRow
            key={f.id}
            value={f.label}
            onRename={(name) => run(renameField(db, f.id, name))}
            onDelete={() =>
              confirmDelete(`"${f.label}"`, 'What you wrote in this field for every person is deleted too.', () =>
                deleteField(db, f.id),
              )
            }
          />
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Input value={newField} onChangeText={setNewField} placeholder="New field, e.g. Favorite food" style={{ flex: 1 }} />
          <Button
            label="Add"
            onPress={() => {
              const label = newField.trim();
              if (!label) return;
              setNewField('');
              run(addCustomField(db, label));
            }}
          />
        </View>
      </Section>

      <Section title="Groups">
        {groups.length === 0 ? <Note>Create groups while editing a person.</Note> : null}
        {groups.map((g) => (
          <EditableRow
            key={g.id}
            value={g.name}
            onRename={(name) => run(renameGroup(db, g.id, name))}
            onDelete={() =>
              confirmDelete(`"${g.name}"`, 'The people in it are kept; they just leave this group.', () => deleteGroup(db, g.id))
            }
          />
        ))}
      </Section>

      <Section title="Alerts">
        <Label>Birthday alerts: days before (0 is on the day; empty turns them off)</Label>
        <Input value={birthdayLeads} onChangeText={setBirthdayLeads} onBlur={saveBirthdayLeads} keyboardType="numbers-and-punctuation" />
        <View style={[styles.row, { marginTop: 16 }]}>
          <Text style={text}>Holiday alerts</Text>
          <Switch value={settings.alerts.holidayAlerts} onValueChange={setHolidayAlerts} />
        </View>
        {settings.alerts.holidayAlerts ? (
          <>
            <Label>Holiday alerts: days before</Label>
            <Input value={holidayLeads} onChangeText={setHolidayLeads} onBlur={saveHolidayLeads} keyboardType="numbers-and-punctuation" />
          </>
        ) : null}
        <Label>Time of day for alerts (24-hour)</Label>
        <Input value={time} onChangeText={setTime} onBlur={saveTime} keyboardType="numbers-and-punctuation" style={{ width: 110 }} />
        <Note>
          Clock alerts are off unless you turn one on in a clock's own settings. Alerts are scheduled up to a year
          ahead each time you open Habbit.
        </Note>
        <Note>
          Some phones, Samsung included, put apps to sleep and can hold back their alerts. If alerts arrive late or
          not at all, open the app settings below and set Battery to Unrestricted.
        </Note>
        <Button label="Open app settings" icon="open-outline" onPress={() => Linking.openSettings()} style={{ marginTop: 10 }} />
      </Section>

      <Section title="Holidays on the calendar">
        <View style={[styles.row, { paddingVertical: 4 }]}>
          <Text style={text}>Jewish holidays</Text>
          <Switch
            value={settings.holidaySets.jewish}
            onValueChange={(on) => update('holidaySets', { ...settings.holidaySets, jewish: on })}
          />
        </View>
        <View style={[styles.row, { paddingVertical: 4 }]}>
          <Text style={text}>US public holidays</Text>
          <Switch
            value={settings.holidaySets.us}
            onValueChange={(on) => update('holidaySets', { ...settings.holidaySets, us: on })}
          />
        </View>
      </Section>

      <Section title="Backup">
        <Note>Your data lives only on this phone. Export a backup file now and then, and keep it somewhere safe.</Note>
        <View style={{ gap: 10, marginTop: 12 }}>
          <Button label="Export everything to a file" icon="download-outline" onPress={exportData} />
          <Button label="Import from a file" icon="push-outline" onPress={importData} />
        </View>
      </Section>

      <Section title="About">
        <Text style={text}>Habbit {Constants.expoConfig?.version ?? ''}</Text>
        <Note>
          Habbit works entirely offline. Nothing you enter leaves this device unless you export it yourself. The
          release version of the app does not even have permission to use the internet.
        </Note>
        <Note>City list from GeoNames (geonames.org), licensed CC BY 4.0. Jewish holiday dates by Hebcal.</Note>
      </Section>
    </ScrollView>
  );
}
