import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, LinearTransition } from 'react-native-reanimated';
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
import { fractionRemaining, normalize, sortByUrgency, stateOf, timeLabel } from '../../domain/clock';
import { toDay } from '../../domain/days';
import { DEFAULT_CLOCK_CHOICES } from '../../ui/ClockConfig';
import { ClockRing } from '../../ui/ClockRing';
import { useCheckTap } from '../../ui/useCheckTap';
import { Avatar, Button, Chip, Empty, Header, Icon, IconButton, Screen, Sheet, Slider, Txt, radius, useTheme } from '../../ui/kit';

const NAME_MODES: NameMode[] = ['off', 'first', 'full'];
const NAME_LABEL: Record<NameMode, string> = { off: 'Names off', first: 'First name', full: 'Full name' };
/** How many clocks can sit in a row: the zoom slider runs between these. */
/** A check glides to its new place when the order changes, and the others slide over to make room. */
const GLIDE = LinearTransition.duration(460).easing(Easing.inOut(Easing.cubic));
const FEWEST = 3;
const MOST = 7;
const SIDE = 8;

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
  const { tap, isHeld, current, justChanged } = useCheckTap();

  // The zoom slider picks how many clocks sit in a row; a clock is sized to whatever share of this screen that is.
  // While the slider is being dragged the grid follows it, and the choice is stored when it is let go.
  const [zooming, setZooming] = useState<number | null>(null);
  const columns = Math.max(FEWEST, Math.min(MOST, zooming ?? settings?.clockList.columns ?? 5));
  const cell = Math.floor((width - SIDE * 2) / columns);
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
    () => sortByUrgency((clocks ?? []).map((c) => ({ ...current(c), name: fullName(c) })), now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clocks, now, current],
  );

  const setList = async (patch: { nameMode?: NameMode; showTime?: boolean; columns?: number }) => {
    await setSetting(db, 'clockList', { nameMode, showTime, columns, ...patch });
    changed();
  };

  /** Start a clock with the usual choices and stay here; it can be adjusted by holding it. */
  const startClock = async (personId: string) => {
    setAdding(false);
    const c = DEFAULT_CLOCK_CHOICES;
    await saveClock(
      db,
      personId,
      { duration: { amount: c.amount, unit: c.unit }, mode: c.mode, cycleStart: toDay(new Date()), satisfiedOn: null, previous: null },
      { alertCustom: c.alertCustom, alertLeads: c.alertLeads },
    );
    changed();
  };

  const newPerson = () => {
    setAdding(false);
    router.push('/person/new?clock=1');
  };

  const withoutClock = (people ?? []).filter((p) => !p.hasClock);

  return (
    <Screen>
      <Header title="Checks" right={<IconButton icon="plus" kind="accent" label="Add a check" onPress={() => setAdding(true)} />} />

      {sorted.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 }}>
          <Chip
            label={NAME_LABEL[nameMode]}
            icon="text"
            // One width for all three labels, so the chips beside it stay put as it cycles.
            width={114}
            selected={nameMode !== 'off'}
            onPress={() => setList({ nameMode: NAME_MODES[(NAME_MODES.indexOf(nameMode) + 1) % NAME_MODES.length] })}
          />
          <Chip label="Time left" icon="hourglass" selected={showTime} onPress={() => setList({ showTime: !showTime })} />
          {/* Zoom: further right is closer in, so bigger clocks and fewer to a row. */}
          <View style={{ flex: 1 }} />
          <View style={{ width: 96 }}>
            <Slider
              label="Size"
              value={FEWEST + MOST - columns}
              min={FEWEST}
              max={MOST}
              onChange={(v) => setZooming(FEWEST + MOST - v)}
              onDone={(v) => {
                setZooming(null);
                setList({ columns: FEWEST + MOST - v });
              }}
            />
          </View>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ paddingHorizontal: SIDE, paddingTop: 6, paddingBottom: 28 }}>
        {clocks !== undefined && sorted.length === 0 ? (
          <Empty
            icon="clock"
            title="No checks yet"
            action={<Button label="Add a check" icon="plus" kind="primary" onPress={() => setAdding(true)} />}
          />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {sorted.map((item) => {
            const state = stateOf(item.clock, now);
            return (
              // The one that was just tapped travels over the others. Nothing glides while the zoom is being dragged.
              <Animated.View key={item.personId} layout={zooming === null ? GLIDE : undefined} style={{ zIndex: justChanged(item.personId) ? 1 : 0 }}>
              <Pressable
                onPress={() => tap(item)}
                onLongPress={() => router.push(`/profile/${item.personId}`)}
                accessibilityLabel={`${fullName(item)}, ${timeLabel(item.clock, now)}. Tap to check, hold to open.`}
                style={{ width: cell, alignItems: 'center', paddingVertical: 8 }}>
                <ClockRing
                  size={cell - (columns > 5 ? 8 : 12)}
                  state={state}
                  fraction={fractionRemaining(item.clock, now)}
                  photoUri={item.photoUri}
                  firstName={item.firstName}
                  lastName={item.lastName}
                  color={item.avatarColor}
                  icon={item.avatarIcon}
                  seed={item.personId}
                  hold={isHeld(item.personId)}
                />
                {/* A full name is two lines, first over last, and each shortens with an ellipsis on its own. */}
                {nameMode !== 'off'
                  ? [item.firstName, nameMode === 'full' ? item.lastName : ''].filter(Boolean).map((part, line) => (
                      <Txt
                        key={line}
                        w="medium"
                        size={columns > 5 ? 11 : 12.5}
                        numberOfLines={1}
                        style={{ marginTop: line ? 0 : 5, maxWidth: cell - 6, lineHeight: columns > 5 ? 11.5 : 13, includeFontPadding: false }}>
                        {part}
                      </Txt>
                    ))
                  : null}
                {/* A finished check has no time left to show. */}
                {showTime && state !== 'satisfied' ? (
                  <Txt
                    w={state === 'overdue' ? 'semibold' : 'regular'}
                    size={columns > 5 ? 10 : 11.5}
                    color={state === 'overdue' ? t.danger : t.muted}
                    style={{ marginTop: nameMode === 'off' ? 5 : 0, lineHeight: columns > 5 ? 12 : 14 }}>
                    {timeLabel(item.clock, now)}
                  </Txt>
                ) : null}
              </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Start a check">
        <ScrollView>
          {withoutClock.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => startClock(p.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <Avatar photoUri={p.photoUri} firstName={p.firstName} lastName={p.lastName} size={42} color={p.avatarColor} seed={p.id} icon={p.avatarIcon} shaded />
              <Txt w="medium" size={16}>
                {fullName(p)}
              </Txt>
            </Pressable>
          ))}
          <Pressable onPress={newPerson} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <View
              style={{ width: 42, height: 42, borderRadius: radius.medium, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={22} color={t.onAccent} />
            </View>
            <Txt w="semibold" size={16}>
              Someone new
            </Txt>
          </Pressable>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
