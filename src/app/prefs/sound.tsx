import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useEffect, useState } from 'react';
import { View } from 'react-native';
import { getSettings, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { LOUDEST, QUIETEST, SOUNDS, type SoundChoice } from '../../domain/sound';
import { Divider, Icon, Line, Radio, Section, Slider, useTheme } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { Pressable } from '../../ui/Press';
import { pop, setSound, setVolume } from '../../ui/sound';

const CHOICES: { key: SoundChoice; name: string }[] = [{ key: 'off', name: 'Off' }, ...SOUNDS];

export default function SoundScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const settings = useQuery(getSettings);
  // Where the marker is while it is being dragged; null when it is at rest on the stored volume.
  const [dragging, setDragging] = useState<number | null>(null);
  // The dial stays in charge until the stored volume has caught up with it, so the knob does not flick back
  // to the old place for a moment when it is let go.
  const stored = settings?.volume;
  useEffect(() => {
    if (dragging !== null && dragging === stored) setDragging(null);
  }, [dragging, stored]);

  if (!settings) return <PrefScreen title="Sound">{null}</PrefScreen>;

  /** Choosing a sound plays it, so the list can be heard through. */
  const choose = async (key: SoundChoice) => {
    setSound(key);
    pop();
    await setSetting(db, 'sound', key);
    changed();
  };

  /** Letting go of the dial plays the sound at the new volume. */
  const loud = async (volume: number) => {
    setVolume(volume);
    pop();
    await setSetting(db, 'volume', volume);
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
      {settings.sound === 'off' ? null : (
        <Section>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38 }}>
            <Icon name="volumeLow" size={18} color={t.accentInk} />
            <View style={{ flex: 1 }}>
              {/* Quiet: the dial plays the sound at the volume it was moved to, not the one before. */}
              <Slider quiet label="Volume" value={dragging ?? settings.volume} min={QUIETEST} max={LOUDEST} onChange={setDragging} onDone={loud} />
            </View>
            <Icon name="volume" size={18} color={t.accentInk} />
          </View>
        </Section>
      )}
    </PrefScreen>
  );
}
