import { open } from '../../ui/nav';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import { Pressable } from '../../ui/Press';
import { fullName, getSettings, listClocks, listGroups, listPeople, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { fractionRemaining, normalize, stateOf } from '../../domain/clock';
import { ClockRing } from '../../ui/ClockRing';
import { Avatar, Button, Chip, Empty, Header, Icon, IconButton, Screen, Txt, cut, pop, radius, useTheme } from '../../ui/kit';
import { font } from '../../ui/theme';

const ROW = 72;
/** The room kept for a picture, with its ring or without. */
const FACE = 50;

/** The current time, refreshed every minute so the rings keep moving. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export default function PeopleScreen() {
  const t = useTheme();
  const people = useQuery(listPeople);
  const groups = useQuery(listGroups);
  const db = useSQLiteContext();
  const now = useNow();
  const clocks = useQuery(listClocks);
  const settings = useQuery(getSettings);
  const rings = settings?.peopleList.rings ?? true;
  const anyLoop = (people ?? []).some((p) => p.hasClock);
  // Each person's loop as it stands now: one whose period has ended since it was done has started again.
  const loops = useMemo(() => new Map((clocks ?? []).map((c) => [c.personId, normalize(c.clock, now)])), [clocks, now]);
  const setRings = async (on: boolean) => {
    await setSetting(db, 'peopleList', { rings: on });
    changed();
  };
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState<string | null>(null);

  const groupNames = useMemo(() => new Map((groups ?? []).map((g) => [g.id, g.name])), [groups]);
  // A group that was deleted while selected no longer filters anything.
  const activeGroup = groupId && groupNames.has(groupId) ? groupId : null;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people ?? []).filter(
      (p) => (!activeGroup || p.groupIds.includes(activeGroup)) && (q === '' || fullName(p).toLowerCase().includes(q)),
    );
  }, [people, search, activeGroup]);

  const add = () => open('/person/new');
  const none = people !== undefined && people.length === 0;

  return (
    <Screen>
      <Header title="People" right={<IconButton icon="plus" kind="accent" label="Add a person" onPress={add} />} />

      {!none ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 12 }}>
          {/* One well holding the magnifier and the text side by side, so they always share a center line. */}
          <View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingLeft: 16, paddingRight: 6, borderRadius: radius.small, backgroundColor: t.sunk }, cut(t)]}>
            <Icon name="search" size={18} color={t.accentInk} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search"
              placeholderTextColor={t.hint}
              selectionColor={t.select}
        cursorColor={t.accentInk}
              style={{ flex: 1, height: 46, padding: 0, color: t.ink, fontFamily: search ? font.regular : font.hint, fontSize: search ? 16 : 14, textAlignVertical: 'center', includeFontPadding: false }}
            />
          </View>
          {anyLoop ? <IconButton icon="loop" label="Loops" size={34} on={rings} onPress={() => setRings(!rings)} /> : null}
        </View>
      ) : null}

      {(groups ?? []).length > 0 && !none ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Chip label="Everyone" selected={activeGroup === null} onPress={() => setGroupId(null)} />
            {(groups ?? []).map((g) => (
              <Chip key={g.id} label={g.name} selected={activeGroup === g.id} onPress={() => setGroupId(g.id)} />
            ))}
          </ScrollView>
        </View>
      ) : (
        // With no one here the gap matches the Checks screen's, so the two empty screens are drawn alike.
        <View style={{ height: none ? 6 : 10 }} />
      )}

      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        // Every row is the same height, so the list never has to guess and never jumps.
        getItemLayout={(_data, index) => ({ length: ROW, offset: ROW * index, index })}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
        ListEmptyComponent={
          none ? (
            <Empty icon="people" title="No one here yet" action={<Button label="Add a person" icon="plus" kind="primary" onPress={add} />} />
          ) : people === undefined ? undefined : (
            <Txt color={t.muted} style={{ textAlign: 'center', marginTop: 40 }}>
              No one matches.
            </Txt>
          )
        }
        extraData={[rings, loops]}
        renderItem={({ item }) => {
          const loop = rings ? loops.get(item.id) : undefined;
          return (
          <View style={{ height: ROW, justifyContent: 'center' }}>
            <Pressable
              onPress={() => open(`/profile/${item.id}`)}
              style={({ pressed }) => [
                { height: ROW - 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.large, paddingLeft: 7, paddingRight: 12, backgroundColor: t.raised },
                pop(t),
                pressed && { transform: [{ translateY: 1 }] },
              ]}>
              <View style={{ width: FACE, height: FACE, alignItems: 'center', justifyContent: 'center' }}>
                {loop ? (
                  <ClockRing size={FACE} state={stateOf(loop, now)} fraction={fractionRemaining(loop, now)} photoUri={item.photoUri} firstName={item.firstName} lastName={item.lastName} color={item.avatarColor} seed={item.id} icon={item.avatarIcon} />
                ) : (
                  <Avatar photoUri={item.photoUri} firstName={item.firstName} lastName={item.lastName} size={44} color={item.avatarColor} seed={item.id} icon={item.avatarIcon} shaded />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Txt w="semibold" size={16} numberOfLines={1}>
                  {fullName(item)}
                </Txt>
                {item.groupIds.length > 0 ? (
                  <Txt size={13} color={t.muted} numberOfLines={1}>
                    {item.groupIds.map((id) => groupNames.get(id)).filter(Boolean).join(' · ')}
                  </Txt>
                ) : null}
              </View>
              {item.hasClock && !rings ? <Icon name="loop" size={17} color={t.muted} /> : null}
              <Icon name="forward" size={18} color={t.muted} />
            </Pressable>
          </View>
          );
        }}
      />
    </Screen>
  );
}
