import { useSQLiteContext } from 'expo-sqlite';
import { getSettings, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import type { HolidaySet } from '../../domain/holidays';
import { Divider, Line, Section, Toggle } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';

export default function HolidaysScreen() {
  const db = useSQLiteContext();
  const settings = useQuery(getSettings);
  if (!settings) return <PrefScreen title="Holidays">{null}</PrefScreen>;

  const set = async (key: HolidaySet, on: boolean) => {
    await setSetting(db, 'holidaySets', { ...settings.holidaySets, [key]: on });
    changed();
  };

  return (
    <PrefScreen title="Holidays">
      <Section>
        <Line title="Jewish holidays">
          <Toggle value={settings.holidaySets.jewish} onChange={(on) => set('jewish', on)} label="Jewish holidays" />
        </Line>
        <Divider />
        <Line title="US public holidays">
          <Toggle value={settings.holidaySets.us} onChange={(on) => set('us', on)} label="US public holidays" />
        </Line>
      </Section>
    </PrefScreen>
  );
}
