import { useSQLiteContext } from 'expo-sqlite';
import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { requestAlerts } from '../../alerts/sync';
import { getSettings, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import type { AlertSettings } from '../../domain/alerts';
import { formatClock, parseClock } from '../../domain/text';
import { Leads } from '../../ui/LeadPicker';
import { Button, Line, Section, Segmented, Stepper, Toggle } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

const Below = (props: { children: ReactNode }) => <View style={{ marginTop: 12 }}>{props.children}</View>;

export default function AlertsScreen() {
  const db = useSQLiteContext();
  const settings = useQuery(getSettings);
  if (!settings) return <PrefScreen title="Alerts">{null}</PrefScreen>;
  const alerts = settings.alerts;

  const update = async (patch: Partial<AlertSettings>) => {
    await setSetting(db, 'alerts', { ...alerts, ...patch });
    changed();
  };

  /** Turning any alert on is the moment to ask the phone for permission to show notifications. */
  const allowed = async () => {
    if (await requestAlerts()) return true;
    dialog('Notifications are off', 'Allow notifications for Big Tappa in your phone settings to get alerts.');
    return false;
  };

  const birthdaysOn = alerts.birthdayLeads.length > 0;

  return (
    <PrefScreen title="Alerts">
      <Section>
        <Line title="Birthdays">
          <Toggle
            value={birthdaysOn}
            label="Birthday alerts"
            onChange={async (on) => {
              if (on && !(await allowed())) return;
              update({ birthdayLeads: on ? [0, 7] : [] });
            }}
          />
        </Line>
        {birthdaysOn ? <Below><Leads value={alerts.birthdayLeads} onChange={(birthdayLeads) => update({ birthdayLeads })} /></Below> : null}
      </Section>

      <Section>
        <Line title="Holidays">
          <Toggle
            value={alerts.holidayAlerts}
            label="Holiday alerts"
            onChange={async (on) => {
              if (on && !(await allowed())) return;
              update({ holidayAlerts: on, holidayLeads: on && alerts.holidayLeads.length === 0 ? [0] : alerts.holidayLeads });
            }}
          />
        </Line>
        {alerts.holidayAlerts ? (
          <Below>
            <Leads value={alerts.holidayLeads} onChange={(holidayLeads) => update(holidayLeads.length === 0 ? { holidayAlerts: false } : { holidayLeads })} />
          </Below>
        ) : null}
      </Section>

      <Section>
        <Line title="Checks">
          <Toggle
            value={alerts.checkLeads.length > 0}
            label="Check alerts"
            onChange={async (on) => {
              if (on && !(await allowed())) return;
              update({ checkLeads: on ? [0] : [] });
            }}
          />
        </Line>
        {alerts.checkLeads.length > 0 ? <Below><Leads value={alerts.checkLeads} onChange={(checkLeads) => update({ checkLeads })} /></Below> : null}
      </Section>

      <Section>
        <Line title="Time">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Stepper
              value={alerts.hour * 60 + alerts.minute}
              min={0}
              max={23 * 60 + 59}
              step={15}
              format={formatClock}
              parse={(text) => parseClock(text, alerts.hour >= 12)}
              width={62}
              label="Time of day for alerts"
              onChange={(minutes) => update({ hour: Math.floor(minutes / 60), minute: minutes % 60 })}
            />
            <View style={{ width: 96 }}>
              <Segmented
                options={[
                  { value: 'am', label: 'AM' },
                  { value: 'pm', label: 'PM' },
                ]}
                value={alerts.hour >= 12 ? 'pm' : 'am'}
                onChange={(half) => update({ hour: (alerts.hour % 12) + (half === 'pm' ? 12 : 0) })}
              />
            </View>
          </View>
        </Line>
      </Section>

      {/* Samsung and some other phones hold back alerts from apps they have put to sleep; this is where to stop that. */}
      <Button label="Alerts late? Set Battery to Unrestricted" icon="external" onPress={() => Linking.openSettings()} style={{ marginTop: 20 }} />
    </PrefScreen>
  );
}
