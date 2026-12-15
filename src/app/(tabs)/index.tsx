import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import {
  type ClockRow,
  type NameMode,
  fullName,
  getSettings,
  listClocks,
  listPeople,
  saveClock,
  setSetting,
} from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import {
  NO_TAPS,
  type TapMemory,
  UNDO_WINDOW_MS,
  checkIn,
  fractionRemaining,
  normalize,
  sortByUrgency,
  stateOf,
  tapIntent,
  timeLabel,
  undo,
} from '../../domain/clock';
import { toDay } from '../../domain/days';
import { ClockRing } from '../../ui/ClockRing';
import { Avatar, Button, Chip, useTheme } from '../../ui/kit';

const NAME_MODES: NameMode[] = ['off', 'first', 'full'];
const NAME_LABEL: Record<NameMode, string> = { off: 'Names off', first: 'First name', full: 'Full name' };

/** The current time, refreshed every minute so rings and labels keep moving. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export default function ClocksScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const now = useNow();
  const { width } = useWindowDimensions();
  const clocks = useQuery(listClocks);
  const settings = useQuery(getSettings);
  const people = useQuery(listPeople);
  const [adding, setAdding] = useState(false);
  const [undoFor, setUndoFor] = useState<string | null>(null);
  const taps = useRef(new Map<string, TapMemory>());
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const columns = width >= 600 ? 4 : 3;
  const cell = Math.floor((width - 24) / columns);
  const nameMode = settings?.clockList.nameMode ?? 'first';
  const showTime = settings?.clockList.showTime ?? true;

  // A satisfied clock whose cycle has ended starts its next cycle; store that once it is seen.
  useEffect(() => {
    if (!clocks) return;
    const rolled = clocks.filter((c) => normalize(c.clock, now) !== c.clock);
    if (rolled.length === 0) return;
    Promise.all(rolled.map((c) => saveClock(db, c.personId, normalize(c.clock, now), c))).then(changed);
  }, [clocks, now, db]);

  const sorted = useMemo(
    () => sortByUrgency((clocks ?? []).map((c) => ({ ...c, name: fullName(c) })), now),
    [clocks, now],
  );

  const showUndo = (personId: string | null) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoFor(personId);
    if (personId) undoTimer.current = setTimeout(() => setUndoFor(null), UNDO_WINDOW_MS);
  };

  const onTap = async (row: ClockRow) => {
    const at = new Date();
    const memory = taps.current.get(row.personId) ?? NO_TAPS;

    if (undoFor === row.personId) {
      // The undo arrow is showing and was pressed: put things back. The next tap is intentional.
      await saveClock(db, row.personId, undo(row.clock), row);
      taps.current.set(row.personId, { checkedInAt: null, afterUndo: true });
      showUndo(null);
      changed();
      return;
    }
    if (tapIntent(memory, at.getTime()) === 'offerUndo' && row.clock.previous) {
      // A second tap right after a check-in: offer undo instead of acting.
      showUndo(row.personId);
      return;
    }
    await saveClock(db, row.personId, checkIn(row.clock, at), row);
    taps.current.set(row.personId, { checkedInAt: at.getTime(), afterUndo: false });
    showUndo(null);
    changed();
  };

  const setList = async (next: { nameMode: NameMode; showTime: boolean }) => {
    await setSetting(db, 'clockList', next);
    changed();
  };

  const startClock = async (personId: string) => {
    setAdding(false);
    await saveClock(
      db,
      personId,
      {
        duration: { amount: 3, unit: 'weeks' },
        mode: 'stayGray',
        cycleStart: toDay(new Date()),
        satisfiedOn: null,
        previous: null,
      },
      { alertEnabled: false, alertLeadDays: 0 },
    );
    changed();
    router.push(`/clock/${personId}`);
  };

  const withoutClock = (people ?? []).filter((p) => !p.hasClock);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Chip
          label={NAME_LABEL[nameMode]}
          icon="text-outline"
          selected={nameMode !== 'off'}
          onPress={() =>
            setList({ nameMode: NAME_MODES[(NAME_MODES.indexOf(nameMode) + 1) % NAME_MODES.length], showTime })
          }
        />
        <Chip
          label="Time"
          icon="hourglass-outline"
          selected={showTime}
          onPress={() => setList({ nameMode, showTime: !showTime })}
        />
        <View style={{ flex: 1 }} />
        <Button label="Add" icon="add" kind="primary" onPress={() => setAdding(true)} />
      </View>

      <FlatList
        key={columns}
        data={sorted}
        numColumns={columns}
        keyExtractor={(c) => c.personId}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24 }}
        ListEmptyComponent={
          <Text style={{ color: t.muted, textAlign: 'center', marginTop: 60, paddingHorizontal: 30, lineHeight: 22 }}>
            {clocks === undefined
              ? ''
              : 'No clocks yet. Add a person in the People tab, then tap Add here to start a clock for them.'}
          </Text>
        }
        renderItem={({ item }) => {
          const state = stateOf(item.clock, now);
          return (
            <Pressable
              onPress={() => onTap(item)}
              onLongPress={() => router.push(`/clock/${item.personId}`)}
              style={{ width: cell, alignItems: 'center', paddingVertical: 10 }}>
              <ClockRing
                size={cell - 22}
                state={state}
                fraction={fractionRemaining(item.clock, now)}
                photoUri={item.photoUri}
                firstName={item.firstName}
                lastName={item.lastName}
                offerUndo={undoFor === item.personId}
              />
              {nameMode !== 'off' ? (
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 13, marginTop: 6, maxWidth: cell - 10 }}>
                  {nameMode === 'full' ? fullName(item) : item.firstName}
                </Text>
              ) : null}
              {showTime ? (
                <Text style={{ color: state === 'overdue' ? t.danger : t.muted, fontSize: 12, marginTop: 2 }}>
                  {timeLabel(item.clock, now)}
                </Text>
              ) : null}
            </Pressable>
          );
        }}
      />

      <Modal visible={adding} animationType="slide" transparent onRequestClose={() => setAdding(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setAdding(false)} />
        <View style={{ backgroundColor: t.bg, maxHeight: '70%', padding: 16, paddingBottom: 28 }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '700', marginBottom: 10 }}>Start a clock for…</Text>
          <FlatList
            data={withoutClock}
            keyExtractor={(p) => p.id}
            ListEmptyComponent={
              <Text style={{ color: t.muted, paddingVertical: 20 }}>
                {(people ?? []).length === 0
                  ? 'Add someone in the People tab first.'
                  : 'Everyone already has a clock.'}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => startClock(item.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
                <Avatar photoUri={item.photoUri} firstName={item.firstName} lastName={item.lastName} size={40} />
                <Text style={{ color: t.text, fontSize: 16 }}>{fullName(item)}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}
