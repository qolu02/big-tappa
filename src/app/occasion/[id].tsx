import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteOccasion, getOccasion, setOccasionPersonDone } from '../../db/occasions';
import { type Person, fullName, listPeople } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { orderRows, progressOf } from '../../domain/occasions';
import { Pressable } from '../../ui/Press';
import { dialog } from '../../ui/dialog';
import { GLIDE } from '../../ui/glide';
import { Avatar, BottomBar, Button, Header, Icon, IconButton, Screen, Txt, cut, pop, radius, useTheme } from '../../ui/kit';
import { back, open } from '../../ui/nav';

const ROW = 58;
/** How long a row just ticked stays above the others, while it travels. */
const FLIGHT_MS = 600;

/** One person to reach: a press ticks them off, a hold opens their page. */
function Row(props: { person: Person; done: boolean; lifted: boolean; onPress: () => void }) {
  const t = useTheme();
  const { person, done } = props;
  return (
    // Just ticked: it travels over the others on its way to its new place.
    <Animated.View layout={GLIDE} style={{ zIndex: props.lifted ? 1 : 0 }}>
      <Pressable
        onPress={props.onPress}
        onLongPress={() => open(`/profile/${person.id}`)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={fullName(person)}
        style={[{ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.large, paddingLeft: 15, paddingRight: 14, backgroundColor: t.raised, marginBottom: 10 }, pop(t)]}>
        {/* Remounted when it changes: a shadow swapped on a view already on screen is drawn square on Android. */}
        <View
          key={done ? 'done' : 'todo'}
          style={[
            { width: 28, height: 28, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
            done ? [{ backgroundColor: t.accent }, pop(t)] : [{ backgroundColor: t.sunk }, cut(t)],
          ]}>
          {done ? <Icon name="check" size={18} color={t.onAccent} stroke={3} /> : null}
        </View>
        <View style={{ opacity: done ? 0.45 : 1 }}>
          <Avatar photoUri={person.photoUri} firstName={person.firstName} lastName={person.lastName} size={36} color={person.avatarColor} seed={person.id} icon={person.avatarIcon} shaded />
        </View>
        <Txt w="semibold" size={16} numberOfLines={1} color={done ? t.muted : t.ink} style={{ flex: 1, textDecorationLine: done ? 'line-through' : 'none' }}>
          {fullName(person)}
        </Txt>
      </Pressable>
    </Animated.View>
  );
}

/** An occasion under way: the people to reach, ticked off one by one. */
export default function OccasionScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Without the Done bar under it, the count and the trash button keep clear of the phone's own bottom edge.
  const insets = useSafeAreaInsets();
  const occasion = useQuery((d) => getOccasion(d, id), [id]);
  const people = useQuery(listPeople);
  /** The person just ticked or unticked. */
  const [flying, setFlying] = useState<string | null>(null);
  useEffect(() => {
    if (flying === null) return;
    const timer = setTimeout(() => setFlying(null), FLIGHT_MS);
    return () => clearTimeout(timer);
  }, [flying]);

  // Finished or deleted, here or because its people are gone: there is nothing left to show.
  useEffect(() => {
    if (occasion === null) router.back();
  }, [occasion]);

  const rows = useMemo(() => {
    const byId = new Map((people ?? []).map((p) => [p.id, p]));
    // In the People list's order, which is the order they were shown in when chosen.
    const order = new Map((people ?? []).map((p, n) => [p.id, n]));
    const known = (occasion?.people ?? [])
      .flatMap((p) => {
        const person = byId.get(p.personId);
        return person ? [{ person, doneAt: p.doneAt }] : [];
      })
      .sort((a, b) => (order.get(a.person.id) ?? 0) - (order.get(b.person.id) ?? 0));
    return orderRows(known);
  }, [occasion, people]);

  if (!occasion) return <Screen>{null}</Screen>;
  const progress = progressOf(occasion);
  const name = occasion.holidayName ?? 'Occasion';

  const setDone = async (personId: string, done: boolean) => {
    setFlying(personId);
    await setOccasionPersonDone(db, id, personId, done ? Date.now() : null);
    changed();
  };

  const remove = async () => {
    await deleteOccasion(db, id);
    changed();
  };

  const confirmDelete = () =>
    dialog('Delete this occasion?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);

  const confirmDone = () =>
    dialog(occasion.holidayName ? `Done with ${occasion.holidayName}?` : 'Done with this occasion?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Done', onPress: remove },
    ]);

  return (
    <Screen>
      <Header title={name} onBack={back} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingTop: 16, paddingBottom: 24 }}>
        {rows.map((r) => (
          <Row key={r.person.id} person={r.person} done={r.doneAt !== null} lifted={flying === r.person.id} onPress={() => setDone(r.person.id, r.doneAt === null)} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12 + (progress.finished ? 0 : insets.bottom) }}>
        <Txt w="semibold" size={14} color={t.muted}>
          {progress.label}
        </Txt>
        <IconButton icon="trash" kind="danger" label="Delete" onPress={confirmDelete} />
      </View>
      {progress.finished ? (
        <BottomBar>
          <Button label="Done" icon="check" kind="primary" onPress={confirmDone} style={{ flex: 1 }} />
        </BottomBar>
      ) : null}
    </Screen>
  );
}
