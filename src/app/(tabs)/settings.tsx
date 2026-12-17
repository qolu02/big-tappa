import Constants from 'expo-constants';
import { open } from '../../ui/nav';
import { ScrollView, View } from 'react-native';
import { getSettings, listFields, listGroups } from '../../db/repo';
import { useQuery } from '../../db/store';
import { soundName } from '../../domain/sound';
import { PRESETS, sameColor } from '../../domain/theme';
import { Header, NavRow, Screen } from '../../ui/kit';

/** The settings menu. Each row opens a page of its own. */
export default function SettingsScreen() {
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
            onPress={() => open('/prefs/appearance')}
          />
          <NavRow
            icon="fields"
            title="Fields"
            detail={fields ? String(fieldsOn) : ''}
            onPress={() => open('/prefs/fields')}
          />
          <NavRow
            icon="tags"
            title="Groups"
            detail={groups ? String(groups.length) : ''}
            onPress={() => open('/prefs/groups')}
          />
          <NavRow icon="bell" title="Alerts" detail={alertText} onPress={() => open('/prefs/alerts')} />
          <NavRow icon="holiday" title="Holidays" detail={holidayText} onPress={() => open('/prefs/holidays')} />
          <NavRow icon="volume" title="Sound" detail={settings ? soundName(settings.sound) : ''} onPress={() => open('/prefs/sound')} />
          <NavRow icon="download" title="Backup" onPress={() => open('/prefs/backup')} />
          <NavRow
            icon="info"
            title="About"
            detail={Constants.expoConfig?.version ?? ''}
            onPress={() => open('/prefs/about')}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}
