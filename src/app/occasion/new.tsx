import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, View, useWindowDimensions } from 'react-native';
import { createOccasion } from '../../db/occasions';
import { type NameMode, type Person, fullName, listGroups, listPeople } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { type Day, toDay } from '../../domain/days';
import { familyChoice, pickedFrom, shownFor, tickedOnArrival } from '../../domain/occasions';
import { Pressable } from '../../ui/Press';
import { Avatar, BottomBar, Button, Chip, Empty, FILTER, Header, Icon, IconButton, Screen, Txt, pop, useTheme } from '../../ui/kit';
import { back, open } from '../../ui/nav';
import { saveSetting, useSettings } from '../../ui/useSettings';

const COLUMNS = 4;
const SIDE = 14;
const NAME_MODES: NameMode[] = ['off', 'first', 'full'];
const NAME_LABEL: Record<NameMode, string> = { off: 'Names off', first: 'First name', full: 'Full name' };
const NAME_ICON = { off: 'name-first', first: 'name-first', full: 'name-full' } as const;

/** One person in the picker: on the list while ticked, left out while faded. */
function Face(props: { person: Person; on: boolean; cell: number; nameMode: NameMode; onPress: () => void }) {
  const t = useTheme();
  const { person, on, cell } = props;
  const size = cell - 22;
  const tick = Math.round(size * 0.34);
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={fullName(person)}
      style={{ width: cell, alignItems: 'center', paddingTop: 8, paddingBottom: 10 }}>
      <View style={{ width: size, height: size }}>
        <View style={{ opacity: on ? 1 : 0.3 }}>
          <Avatar photoUri={person.photoUri} firstName={person.firstName} lastName={person.lastName} size={size} color={person.avatarColor} seed={person.id} icon={person.avatarIcon} shaded />
        </View>
        {on ? (
          <View
            style={[
              { position: 'absolute', right: -3, bottom: -3, width: tick, height: tick, borderRadius: tick / 2, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
              pop(t),
            ]}>
            <Icon name="check" size={tick * 0.62} color={t.onAccent} stroke={3} />
          </View>
        ) : null}
      </View>
      {props.nameMode === 'off' ? null : (
        <Txt w="medium" size={12.5} numberOfLines={2} color={on ? t.ink : t.muted} style={{ textAlign: 'center', marginTop: 7, lineHeight: 15, paddingHorizontal: 2 }}>
          {props.nameMode === 'full' ? fullName(person) : person.firstName}
        </Txt>
      )}
    </Pressable>
  );
}

/** Choosing who an occasion is for: groups narrow who is shown, and a press on a face ticks that person or leaves them out. */
export default function NewOccasionScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const screen = useWindowDimensions();
  const params = useLocalSearchParams<{ holiday?: string; day?: string }>();
  const holiday = params.holiday && params.day ? { name: params.holiday, day: params.day as Day } : null;
  const people = useQuery(listPeople);
  const groups = useQuery(listGroups);
  const nameMode = useSettings()?.occasionList.nameMode ?? 'full';
  /** The groups chosen by hand; null until one is pressed, while Family (if there is one) stands chosen. */
  const [byHand, setByHand] = useState<string[] | null>(null);
  /** Who is ticked; null until a group or a face is first pressed, while the ticks are as they were on arrival. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const starting = useRef(false);

  const chosen = useMemo(() => {
    const all = groups ?? [];
    // A group deleted since it was chosen no longer narrows anything.
    return byHand ? byHand.filter((id) => all.some((g) => g.id === id)) : familyChoice(all);
  }, [byHand, groups]);
  const shown = useMemo(() => shownFor(people ?? [], chosen), [people, chosen]);
  // Until the first press the groups are as on arrival too, so this is the arrival's ticks.
  const tickedNow = useMemo(() => ticked ?? tickedOnArrival(shown, chosen), [ticked, shown, chosen]);
  const picked = useMemo(() => pickedFrom(shown, tickedNow), [shown, tickedNow]);
  // Changing the groups ticks no one new: whoever it brings in starts left out.
  const pressGroup = (groupId: string) => {
    setTicked(tickedNow);
    setByHand(flip(chosen, groupId));
  };
  const cell = Math.floor((screen.width - SIDE * 2) / COLUMNS);

  const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);

  const start = async () => {
    if (picked.length === 0 || starting.current) return;
    starting.current = true;
    const id = await createOccasion(db, { holiday, startedDay: toDay(new Date()), personIds: picked.map((p) => p.id), now: Date.now() });
    changed();
    // The list takes this screen's place, so going back from it returns to the calendar.
    router.replace(`/occasion/${id}`);
  };

  const none = people !== undefined && people.length === 0;

  return (
    <Screen>
      <Header title={holiday?.name ?? 'Occasion'} onBack={back} />
      {none ? (
        <Empty icon="people" title="No one here yet" action={<Button label="Add a person" icon="plus" kind="primary" onPress={() => open('/person/new')} />} />
      ) : (
        <>
          <Txt w="semibold" size={18} style={{ paddingHorizontal: SIDE, paddingTop: 16 }}>
            Who do you want to message today?
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: SIDE, paddingTop: 4 }}>
            <IconButton
              icon={NAME_ICON[nameMode]}
              label={NAME_LABEL[nameMode]}
              size={FILTER}
              on={nameMode !== 'off'}
              onPress={() => void saveSetting(db, 'occasionList', { nameMode: NAME_MODES[(NAME_MODES.indexOf(nameMode) + 1) % NAME_MODES.length] })}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingVertical: 10 }}>
              {(groups ?? []).map((g) => (
                <Chip key={g.id} label={g.name} selected={chosen.includes(g.id)} onPress={() => pressGroup(g.id)} />
              ))}
            </ScrollView>
          </View>
          <FlatList
            data={shown}
            keyExtractor={(p) => p.id}
            numColumns={COLUMNS}
            extraData={[tickedNow, nameMode, cell]}
            contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: 16 }}
            ListEmptyComponent={
              people === undefined ? undefined : (
                <Txt color={t.muted} style={{ textAlign: 'center', marginTop: 40 }}>
                  No one in these groups.
                </Txt>
              )
            }
            renderItem={({ item }) => (
              <Face person={item} on={tickedNow.includes(item.id)} cell={cell} nameMode={nameMode} onPress={() => setTicked(flip(tickedNow, item.id))} />
            )}
          />
          <BottomBar>
            <View style={{ flex: 1 }} />
            <IconButton icon="forward" kind="accent" size={48} label="Next" disabled={picked.length === 0} onPress={start} />
          </BottomBar>
        </>
      )}
    </Screen>
  );
}
