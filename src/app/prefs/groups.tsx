import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useState } from 'react';
import { View } from 'react-native';
import { createGroup, deleteGroup, listGroups, listPeople, renameGroup } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { Divider, IconButton, Input, Section } from '../../ui/kit';
import { EditableRow, PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

export default function GroupsScreen() {
  const db = useSQLiteContext();
  const groups = useQuery(listGroups);
  const people = useQuery(listPeople);
  const [newGroup, setNewGroup] = useState('');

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
    </PrefScreen>
  );
}
