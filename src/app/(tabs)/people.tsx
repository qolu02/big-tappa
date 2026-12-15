import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { fullName, listGroups, listPeople } from '../../db/repo';
import { useQuery } from '../../db/store';
import { Avatar, Button, Chip, Input, useTheme } from '../../ui/kit';

export default function PeopleScreen() {
  const t = useTheme();
  const people = useQuery(listPeople);
  const groups = useQuery(listGroups);
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState<string | null>(null);

  const groupNames = useMemo(() => new Map((groups ?? []).map((g) => [g.id, g.name])), [groups]);
  // A group that was deleted while selected no longer filters anything.
  const activeGroup = groupId && groupNames.has(groupId) ? groupId : null;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people ?? []).filter(
      (p) =>
        (!activeGroup || p.groupIds.includes(activeGroup)) && (q === '' || fullName(p).toLowerCase().includes(q)),
    );
  }, [people, search, activeGroup]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 8 }}>
        <Input value={search} onChangeText={setSearch} placeholder="Search" style={{ flex: 1 }} />
        <Button label="Add" icon="add" kind="primary" onPress={() => router.push('/person/new')} />
      </View>

      {(groups ?? []).length > 0 ? (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 10 }}>
            <Chip label="Everyone" selected={activeGroup === null} onPress={() => setGroupId(null)} />
            {(groups ?? []).map((g) => (
              <Chip key={g.id} label={g.name} selected={activeGroup === g.id} onPress={() => setGroupId(g.id)} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24, paddingTop: 4 }}
        ListEmptyComponent={
          <Text style={{ color: t.muted, textAlign: 'center', marginTop: 60, paddingHorizontal: 30, lineHeight: 22 }}>
            {people === undefined
              ? ''
              : people.length === 0
                ? 'No one here yet. Tap Add to create your first person.'
                : 'No one matches.'}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/person/${item.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
            <Avatar photoUri={item.photoUri} firstName={item.firstName} lastName={item.lastName} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 16 }}>{fullName(item)}</Text>
              {item.groupIds.length > 0 ? (
                <Text numberOfLines={1} style={{ color: t.muted, fontSize: 13, marginTop: 2 }}>
                  {item.groupIds.map((id) => groupNames.get(id)).filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
