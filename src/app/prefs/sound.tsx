import { useSQLiteContext } from 'expo-sqlite';
import { Fragment } from 'react';
import { getSettings, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { SOUNDS, type SoundChoice } from '../../domain/sound';
import { Divider, Line, Radio, Section } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { Pressable } from '../../ui/Press';
import { pop, setSound } from '../../ui/sound';

const CHOICES: { key: SoundChoice; name: string }[] = [{ key: 'off', name: 'Off' }, ...SOUNDS];

export default function SoundScreen() {
  const db = useSQLiteContext();
  const settings = useQuery(getSettings);
  if (!settings) return <PrefScreen title="Sound">{null}</PrefScreen>;

  /** Choosing a sound plays it, so the list can be heard through. */
  const choose = async (key: SoundChoice) => {
    setSound(key);
    pop();
    await setSetting(db, 'sound', key);
    changed();
  };

  return (
    <PrefScreen title="Sound">
      <Section>
        {CHOICES.map((c, i) => (
          <Fragment key={c.key}>
            {i > 0 ? <Divider /> : null}
            {/* Quiet: the row plays the sound it stands for, not the one chosen before it. */}
            <Pressable quiet onPress={() => choose(c.key)} accessibilityRole="radio" accessibilityState={{ selected: settings.sound === c.key }}>
              <Line title={c.name}>
                <Radio on={settings.sound === c.key} />
              </Line>
            </Pressable>
          </Fragment>
        ))}
      </Section>
    </PrefScreen>
  );
}
