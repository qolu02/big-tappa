import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { getSettings, listFields, listGroups, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { PRESETS, sameColor } from '../../domain/theme';
import { Card, Header, Line, NavRow, Screen, Toggle } from '../../ui/kit';

/** The settings menu. Each row opens a page of its own. */
export default function SettingsScreen() {
  const db = useSQLiteContext();
  const fields = useQuery(listFields);
  const groups = useQuery(listGroups);
  const settings = useQuery(getSettings);

  const fieldsOn = (fields ?? []).filter((f) => f.enabled).length;
  const alerts = settings?.alerts;
  const alertText = !alerts
    ? ''
    : alerts.birthdayLeads.length === 0 && !alerts.holidayAlerts
      ? 'Off'
      : [alerts.birthdayLeads.length > 0 ? 'Birthdays' : null, alerts.holidayAlerts ? 'Holidays' : null].filter(Boolean).join(', ');
  const sets = settings?.holidaySets;
  const holidayText = !sets ? '' : [sets.jewish ? 'Jewish' : null, sets.us ? 'US public' : null].filter(Boolean).join(', ') || 'Off';

  return (
    <Screen>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        <View style={{ gap: 11 }}>
          <NavRow
            icon="palette"
            title="Appearance"
            detail={settings ? ([...PRESETS, ...settings.savedThemes].find((p) => sameColor(p.ground, settings.theme.ground) && sameColor(p.accent, settings.theme.accent))?.name ?? 'Custom') : ''}
            onPress={() => router.push('/prefs/appearance')}
          />
          <NavRow
            icon="fields"
            title="Fields"
            detail={fields ? String(fieldsOn) : ''}
            onPress={() => router.push('/prefs/fields')}
          />
          <NavRow
            icon="tags"
            title="Groups"
            detail={groups ? String(groups.length) : ''}
            onPress={() => router.push('/prefs/groups')}
          />
          <NavRow icon="bell" title="Alerts" detail={alertText} onPress={() => router.push('/prefs/alerts')} />
          <NavRow icon="holiday" title="Holidays" detail={holidayText} onPress={() => router.push('/prefs/holidays')} />
          <NavRow icon="download" title="Backup" onPress={() => router.push('/prefs/backup')} />
          <NavRow
            icon="info"
            title="About"
            detail={Constants.expoConfig?.version ?? ''}
            onPress={() => router.push('/prefs/about')}
          />
          <Card pad={12}>
            <Line title="Sound">
              <Toggle
                value={settings?.sound ?? true}
                label="Sound"
                onChange={async (sound) => {
                  await setSetting(db, 'sound', sound);
                  changed();
                }}
              />
            </Line>
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}
