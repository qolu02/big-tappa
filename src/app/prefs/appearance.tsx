import { View } from 'react-native';
import { Pressable } from '../../ui/Press';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { getSettings, newId, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { type ColorMode, PRESETS, type ThemeChoice, type ThemePreset, derive, sameColor } from '../../domain/theme';
import { dialog } from '../../ui/dialog';
import { ColorEditor, ColorModePicker } from '../../ui/ColorEditor';
import { Icon, IconButton, Input, Section, Txt, cut, pop, radius, useTheme } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { useThemeControl } from '../../ui/theme';

export default function AppearanceScreen() {
  const t = useTheme();
  const { choice, preview, commit } = useThemeControl();
  const db = useSQLiteContext();
  const saved = useQuery(getSettings)?.savedThemes ?? [];
  const [name, setName] = useState('');
  // The ready-made themes, then the ones saved here.
  // A saved theme that has since become a built-in one is listed once.
  const themes: ThemePreset[] = [...PRESETS, ...saved.filter((s) => !PRESETS.some((p) => sameColor(p.ground, s.ground) && sameColor(p.accent, s.accent)))];
  const current = themes.find((p) => sameColor(p.ground, choice.ground) && sameColor(p.accent, choice.accent));

  const store = async (next: ThemePreset[]) => {
    await setSetting(db, 'savedThemes', next);
    changed();
  };
  const save = () => {
    const title = name.trim();
    if (!title) return;
    setName('');
    store([...saved, { key: newId(), name: title, ground: choice.ground, accent: choice.accent }]);
  };
  const remove = (theme: ThemePreset) =>
    dialog(`Delete "${theme.name}"?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => store(saved.filter((x) => x.key !== theme.key)) },
    ]);

  const [mode, setMode] = useState<ColorMode>('hex');

  const dials = (key: keyof ThemeChoice, name: string) => (
    <ColorEditor
      name={name}
      mode={mode}
      color={choice[key]}
      onChange={(color) => preview({ ...choice, [key]: color })}
      onDone={(color) => commit({ ...choice, [key]: color })}
    />
  );

  return (
    <PrefScreen title="Appearance">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {themes.map((preset) => {
          const mine = saved.some((x) => x.key === preset.key);
          const p = derive(preset);
          const on = current?.key === preset.key;
          return (
            <Pressable
              key={preset.key}
              quiet={on}
              onPress={() => commit({ ground: preset.ground, accent: preset.accent })}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={preset.name}
              style={{ width: '48.2%' }}>
              {/* Each swatch is the theme in miniature: a disc of accent paper on a sheet of ground. */}
              <View
                style={[
                  { height: 74, borderRadius: radius.large, backgroundColor: p.bg, overflow: 'hidden', justifyContent: 'center' },
                  { borderWidth: on ? 3 : 1, borderColor: on ? t.ink : t.faint },
                  pop(t),
                ]}>
                <View style={{ position: 'absolute', left: 14, right: 70, gap: 7 }}>
                  <View style={{ width: '80%', height: 6, borderRadius: 3, backgroundColor: p.ink }} />
                  <View style={{ width: '50%', height: 6, borderRadius: 3, backgroundColor: p.muted }} />
                </View>
                <View
                  style={{ position: 'absolute', right: 12, width: 46, height: 46, borderRadius: radius.medium, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={24} color={p.onAccent} stroke={3} /> : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 34 }}>
                <Txt w={on ? 'semibold' : 'medium'} size={13.5} color={on ? t.ink : t.muted} numberOfLines={1} style={{ flex: 1, marginLeft: 2 }}>
                  {preset.name}
                </Txt>
                {mine ? <IconButton icon="trash" kind="danger" label={`Delete ${preset.name}`} size={24} onPress={() => remove(preset)} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Section>
        <ColorModePicker value={mode} onChange={setMode} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 2 }}>
          <View style={[{ width: 24, height: 24, borderRadius: radius.small, backgroundColor: t.bg }, cut(t)]} />
          <Txt w="semibold" size={15}>
            Ground
          </Txt>
        </View>
        {dials('ground', 'Ground')}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 2 }}>
          <View style={[{ width: 24, height: 24, borderRadius: radius.small, backgroundColor: t.accent }, pop(t)]} />
          <Txt w="semibold" size={15}>
            Accent
          </Txt>
        </View>
        {dials('accent', 'Accent')}
        {/* Colors that are not already a theme can be kept as one. */}
        {current ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18 }}>
            <Input value={name} onChangeText={setName} onSubmitEditing={save} placeholder="Name this theme" style={{ flex: 1 }} />
            <IconButton icon="plus" label="Save as a theme" disabled={!name.trim()} onPress={save} />
          </View>
        )}
      </Section>
    </PrefScreen>
  );
}
