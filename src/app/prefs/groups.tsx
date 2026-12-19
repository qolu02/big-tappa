import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useState } from 'react';
import { View } from 'react-native';
import { type Group, createGroup, deleteGroup, listGroups, listPeople, renameGroup, setGroupColor } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { type ColorMode, type HSL, parseColor, toHex } from '../../domain/theme';
import { ColorEditor, ColorModePicker } from '../../ui/ColorEditor';
import { Pressable } from '../../ui/Press';
import { Button, Divider, IconButton, Input, Section, Sheet, cut, pop, useTheme } from '../../ui/kit';
import { useThemeControl } from '../../ui/theme';
import { EditableRow, PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

export default function GroupsScreen() {
  const db = useSQLiteContext();
  const groups = useQuery(listGroups);
  const people = useQuery(listPeople);
  const [newGroup, setNewGroup] = useState('');
  const t = useTheme();
  const { choice } = useThemeControl();
  // The group whose color is being chosen, and the color as it is being mixed.
  const [coloring, setColoring] = useState<Group | null>(null);
  const [mixing, setMixing] = useState<HSL>(choice.accent);
  const [colorMode, setColorMode] = useState<ColorMode>('hex');

  const run = async (work: Promise<unknown>) => {
    await work;
    changed();
  };

  const add = () => {
    const name = newGroup.trim();
    if (!name) return;
    setNewGroup('');
    run(createGroup(db, name));
  };

  const size = (groupId: string) => (people ?? []).filter((p) => p.groupIds.includes(groupId)).length;

  return (
    <PrefScreen title="Groups">
      <Section>
        {(groups ?? []).map((g) => (
          <Fragment key={g.id}>
            <EditableRow
              value={g.name}
              count={size(g.id)}
              lead={
                // The group's color. One without a color shows an empty well, and starts from the theme's accent.
                <Pressable
                  key={g.color ?? 'none'}
                  onPress={() => {
                    setMixing((g.color ? parseColor(g.color) : null) ?? choice.accent);
                    setColoring(g);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Color of ${g.name}`}
                  hitSlop={8}
                  style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: g.color ?? t.sunk }, g.color ? pop(t) : cut(t)]}
                />
              }
              onRename={(name) => run(renameGroup(db, g.id, name))}
              onDelete={() =>
                dialog(`Delete "${g.name}"?`, 'The people in it are kept; they just leave this group.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => run(deleteGroup(db, g.id)) },
                ])
              }
            />
            <Divider />
          </Fragment>
        ))}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Input value={newGroup} onChangeText={setNewGroup} placeholder="New group" onSubmitEditing={add} style={{ flex: 1 }} />
          <IconButton icon="plus" label="Add group" disabled={!newGroup.trim()} onPress={add} />
        </View>
      </Section>
      <Sheet visible={coloring !== null} onClose={() => setColoring(null)} title={coloring?.name ?? ''}>
        {coloring ? (
          <View style={{ gap: 10 }}>
            <ColorModePicker value={colorMode} onChange={setColorMode} />
            <ColorEditor
              name={coloring.name}
              color={mixing}
              mode={colorMode}
              onChange={setMixing}
              onDone={(color) => {
                setMixing(color);
                run(setGroupColor(db, coloring.id, toHex(color)));
              }}
            />
            <Button
              label="No color"
              onPress={() => {
                run(setGroupColor(db, coloring.id, null));
                setColoring(null);
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </PrefScreen>
  );
}
