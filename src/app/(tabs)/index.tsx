import { fitsOneLine } from '../../domain/text';
import { open } from '../../ui/nav';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../ui/Press';
import Animated from 'react-native-reanimated';
import {
  type ClockRow,
  type NameMode,
  fullName,
  listClocks,
  listGroups,
  listPeople,
  saveClock,
} from '../../db/repo';
import { saveSetting, useSettings } from '../../ui/useSettings';
import { changed, useQuery } from '../../db/store';
import { type TaskLoopRow, listTaskLoops, listTasks, saveTask, saveTaskLoop } from '../../db/tasks';
import { type ClockState, fractionRemaining, normalize, sortByUrgency, stateOf, timeLabel } from '../../domain/clock';
import { toDay } from '../../domain/days';
import { GROUP_COLOR_MODES, type GroupColorMode, groupColorOf } from '../../domain/groups';
import { DEFAULT_CLOCK_CHOICES } from '../../ui/ClockConfig';
import { ClockRing } from '../../ui/ClockRing';
import { GLIDE } from '../../ui/glide';
import { useNow } from '../../ui/useNow';
import { taskKey, useCheckTap } from '../../ui/useCheckTap';
import { Avatar, Button, Chip, Empty, FILTER, FilterBar, Header, Icon, IconButton, Popup, Screen, Sheet, Slider, Txt, radius, styles, useTheme } from '../../ui/kit';

const NAME_MODES: NameMode[] = ['off', 'first', 'full'];
const NAME_LABEL: Record<NameMode, string> = { off: 'Names off', first: 'First name', full: 'Full name' };
/** One letter for the first name alone, two for the whole name. */
const NAME_ICON = { off: 'name-first', first: 'name-first', full: 'name-full' } as const;
/** Group colors: as a badge on the ring, then as the color of the face. Off looks like the badge, switched off. */
const GROUP_COLOR_LABEL: Record<GroupColorMode, string> = { off: 'Group colors off', badge: 'Group color badges', face: 'Group colors on faces' };
const GROUP_COLOR_ICON = { off: 'group-badge', badge: 'group-badge', face: 'group-face' } as const;
const TOGGLE = FILTER;
/** How many clocks can sit in a row: the zoom slider runs between these. */
const FEWEST = 3;
const MOST = 7;
const SIDE = 8;

/** A loop in the grid: a person's, or a task's. */
type Row = (ClockRow | TaskLoopRow) & { name: string };
const keyOf = (row: ClockRow | TaskLoopRow) => ('taskId' in row ? taskKey(row.taskId) : row.personId);

/**
 * One check in the grid. A tap, or the minute passing, changes one or two checks; the rest are left as drawn.
 * `row` is a fresh object on every read of the database, so it is compared by what it holds.
 */
/** The lines a name is written on: one when the whole name fits the width, else first over last. */
function nameLines(first: string, last: string, size: number, width: number): string[] {
  const parts = [first, last].filter(Boolean);
  const whole = parts.join(' ');
  return fitsOneLine(whole, size, width) ? [whole] : parts;
}

const CheckCell = memo(
  function CheckCell(props: {
    row: Row;
    state: ClockState;
    fraction: number;
    time: string;
    held: boolean;
    /** Just tapped: it travels over the others on its way to its new place. */
    lifted: boolean;
    /** Off for a redraw in which the grid is reshaped: only a change of order glides. */
    glide: boolean;
    cell: number;
    columns: number;
    nameMode: NameMode;
    showTime: boolean;
    /** The person's group color, shown as a small badge on the ring. */
    badge: string | null;
    /** The person's group color, taking the place of their own on a face of initials or an icon. */
    face: string | null;
    onTap: (row: Row) => void;
    onHold: (row: Row) => void;
  }) {
    const t = useTheme();
    const { row: item, state, cell, columns, nameMode } = props;
    const isTask = 'taskId' in item;
    const nameSize = columns > 5 ? 11 : 12.5;
    const ring = cell - (columns > 5 ? 8 : 12);
    return (
      <Animated.View layout={props.glide ? GLIDE : undefined} style={{ zIndex: props.lifted ? 1 : 0 }}>
        <Pressable
          onPress={() => props.onTap(item)}
          onLongPress={() => props.onHold(item)}
          accessibilityLabel={`${item.name}, ${props.time}. Tap to check, hold to open.`}
          style={{ width: cell, alignItems: 'center', paddingVertical: 8 }}>
          <View>
          <ClockRing
            size={ring}
            state={state}
            fraction={props.fraction}
            photoUri={isTask ? null : item.photoUri}
            firstName={isTask ? '' : item.firstName}
            lastName={isTask ? '' : item.lastName}
            color={isTask ? item.color : (props.face ?? item.avatarColor)}
            // A task has no initials to fall back on, so one without an icon of its own shows the tasks mark.
            icon={isTask ? (item.icon ?? 'tasks') : item.avatarIcon}
            seed={isTask ? item.taskId : item.personId}
            hold={props.held}
          />
          {props.badge ? (
            <View
              style={{ position: 'absolute', right: ring * 0.03, top: ring * 0.03, width: ring * 0.2, height: ring * 0.2, borderRadius: ring * 0.1, backgroundColor: props.badge, borderWidth: Math.max(1, ring * 0.012), borderColor: t.bg }}
            />
          ) : null}
          </View>
          {/* A full name stays on one line when it fits. Otherwise it is two lines, first over last, and each
              shortens with an ellipsis on its own. */}
          {nameMode === 'off' ? null : isTask ? (
            // A task's name is not first and last: it is written whole, over two lines when it needs them.
            <Txt
              w="medium"
              size={nameSize}
              numberOfLines={2}
              style={{ marginTop: 5, maxWidth: cell - 6, lineHeight: columns > 5 ? 11.5 : 13, includeFontPadding: false, textAlign: 'center' }}>
              {item.name}
            </Txt>
          ) : (
            nameLines(item.firstName, nameMode === 'full' ? item.lastName : '', nameSize, cell - 6).map((part, line) => (
                <Txt
                  key={line}
                  w="medium"
                  size={nameSize}
                  numberOfLines={1}
                  style={{ marginTop: line ? 0 : 5, maxWidth: cell - 6, lineHeight: columns > 5 ? 11.5 : 13, includeFontPadding: false }}>
                  {part}
                </Txt>
              ))
          )}
          {/* A finished check has no time left to show. */}
          {props.showTime && state !== 'satisfied' ? (
            <Txt
              w={state === 'overdue' ? 'semibold' : 'regular'}
              size={columns > 5 ? 10 : 11.5}
              color={state === 'overdue' ? t.danger : t.muted}
              style={{ marginTop: nameMode === 'off' ? 5 : 0, lineHeight: columns > 5 ? 12 : 14 }}>
              {props.time}
            </Txt>
          ) : null}
        </Pressable>
      </Animated.View>
    );
  },
  (a, b) => {
    for (const key of Object.keys(a) as (keyof typeof a)[]) {
      if (key !== 'row' && a[key] !== b[key]) return false;
    }
    return a.row === b.row || JSON.stringify(a.row) === JSON.stringify(b.row);
  },
);

export default function ClocksScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const now = useNow();
  const { width } = useWindowDimensions();
  const clocks = useQuery(listClocks);
  const settings = useSettings();
  const people = useQuery(listPeople);
  const taskLoops = useQuery(listTaskLoops);
  const tasks = useQuery(listTasks);
  const [adding, setAdding] = useState(false);
  const groups = useQuery(listGroups);
  // The groups whose people are shown; none chosen shows everyone. A group deleted while chosen no longer counts.
  const [chosen, setChosen] = useState<string[]>([]);
  const [tagging, setTagging] = useState(false);
  const tags = useMemo(() => chosen.filter((id) => (groups ?? []).some((g) => g.id === id)), [chosen, groups]);
  const groupsOf = useMemo(() => new Map((people ?? []).map((p) => [p.id, p.groupIds])), [people]);
  const { tap, isHeld, current, justChanged } = useCheckTap();

  // The zoom slider picks how many clocks sit in a row; a clock is sized to whatever share of this screen that is.
  // While the slider is being dragged the grid follows it, and the choice is stored when it is let go.
  const [zooming, setZooming] = useState<number | null>(null);
  const columns = Math.max(FEWEST, Math.min(MOST, zooming ?? settings?.clockList.columns ?? 5));
  const cell = Math.floor((width - SIDE * 2) / columns);
  const nameMode = settings?.clockList.nameMode ?? 'first';
  const showTime = settings?.clockList.showTime ?? true;
  const groupColor = settings?.clockList.groupColor ?? 'off';
  // Whose loops are shown. A kind cannot be hidden when that would leave the grid empty: its switch is locked,
  // and a stored choice that would show nothing (the last loop of the other kind is gone) is not followed.
  // Both stored as hidden means nothing was chosen: show both.
  const neither = settings?.clockList.people === false && settings?.clockList.tasks === false;
  const wantPeople = neither || (settings?.clockList.people ?? true);
  const wantTasks = neither || (settings?.clockList.tasks ?? true);
  const peopleOnly = !(wantTasks && (taskLoops ?? []).length > 0);
  const tasksOnly = !(wantPeople && (clocks ?? []).length > 0);
  const showPeople = wantPeople || peopleOnly;
  const showTasks = wantTasks || tasksOnly;

  // The slider's choice stays in charge until the stored one has caught up with it, so the grid does not
  // flick back to its old size for a moment when the slider is let go.
  const storedColumns = settings?.clockList.columns;
  useEffect(() => {
    if (zooming !== null && zooming === storedColumns) setZooming(null);
  }, [zooming, storedColumns]);

  // Checks glide only when their order changes. When the grid itself is reshaped (the zoom, the name and time
  // labels, the screen's width) everything simply takes its new place.
  const shape = `${cell}|${columns}|${nameMode}|${showTime}`;
  const lastShape = useRef(shape);
  const reshaped = lastShape.current !== shape;
  useEffect(() => {
    lastShape.current = shape;
  });

  // A satisfied clock whose cycle has ended starts its next cycle; store that once it is seen.
  useEffect(() => {
    if (!clocks) return;
    const rolled = clocks.filter((c) => normalize(c.clock, now) !== c.clock);
    if (rolled.length === 0) return;
    Promise.all(rolled.map((c) => saveClock(db, c.personId, normalize(c.clock, now), c))).then(changed);
  }, [clocks, now, db]);
  // The same for the loops on tasks.
  useEffect(() => {
    if (!taskLoops) return;
    const rolled = taskLoops.filter((l) => normalize(l.clock, now) !== l.clock);
    if (rolled.length === 0) return;
    Promise.all(rolled.map((l) => saveTaskLoop(db, l.taskId, normalize(l.clock, now), l))).then(changed);
  }, [taskLoops, now, db]);

  // People's loops and tasks' loops share the grid, in one order.
  const sorted = useMemo(
    () =>
      sortByUrgency<Row>(
        [
          ...(showPeople ? (clocks ?? []) : [])
            .filter((c) => tags.length === 0 || (groupsOf.get(c.personId) ?? []).some((id) => tags.includes(id)))
            .map((c) => ({ ...current(c), name: fullName(c) })),
          ...(showTasks ? (taskLoops ?? []) : []).map((l) => current(l)),
        ],
        now,
      ),
    [clocks, taskLoops, now, current, showPeople, showTasks, tags, groupsOf],
  );
  /** The color a person's loop takes from their groups. A task has none. */
  const tintOf = (row: Row) => ('taskId' in row ? null : groupColorOf(groupsOf.get(row.personId) ?? [], groups ?? [], tags));
  // Holding a loop opens it. The first time retires the line at the foot of the screen that says so.
  const hintSeen = settings?.holdHintSeen ?? true;
  const hold = useCallback(
    (row: Row) => {
      if (!hintSeen) void saveSetting(db, 'holdHintSeen', true);
      open('taskId' in row ? `/task/${row.taskId}` : `/profile/${row.personId}`);
    },
    [db, hintSeen],
  );
  const loaded = clocks !== undefined && taskLoops !== undefined;
  const any = (clocks ?? []).length + (taskLoops ?? []).length > 0;

  const setList = async (patch: { nameMode?: NameMode; showTime?: boolean; columns?: number; people?: boolean; tasks?: boolean; groupColor?: GroupColorMode }) => {
    await saveSetting(db, 'clockList', { nameMode, showTime, columns, people: wantPeople, tasks: wantTasks, groupColor, ...patch });
  };

  /** Start a clock with the usual choices and stay here; it can be adjusted by holding it. */
  const startClock = async (personId: string) => {
    setAdding(false);
    // A loop just added is shown, even if its kind was hidden.
    if (!showPeople) await setList({ people: true });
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
    if (!showPeople) void setList({ people: true });
    open('/person/new?clock=1');
  };

  /** The same for a task that has none yet. */
  const startTaskLoop = async (taskId: string) => {
    setAdding(false);
    const task = (tasks ?? []).find((x) => x.id === taskId);
    if (!task) return;
    if (!showTasks) await setList({ tasks: true });
    const c = DEFAULT_CLOCK_CHOICES;
    await saveTask(db, {
      ...task,
      loop: {
        clock: { duration: { amount: c.amount, unit: c.unit }, mode: c.mode, cycleStart: toDay(new Date()), satisfiedOn: null, previous: null },
        alertCustom: c.alertCustom,
        alertLeads: c.alertLeads,
      },
    });
    changed();
  };

  const newTask = () => {
    setAdding(false);
    if (!showTasks) void setList({ tasks: true });
    open('/task/edit/new?loop=1');
  };

  const withoutClock = (people ?? []).filter((p) => !p.hasClock);
  // Tasks still to do that have no loop. One already ticked off is finished, not waiting for a loop.
  const tasksWithoutLoop = (tasks ?? []).filter((x) => !x.loop && x.doneAt === null);

  return (
    <Screen>
      <Header title="Loops" right={<IconButton icon="plus" kind="accent" label="Add a loop" onPress={() => setAdding(true)} />} />

      {any ? (
        <FilterBar>
          <IconButton
            icon={NAME_ICON[nameMode]}
            label={NAME_LABEL[nameMode]}
            size={TOGGLE}
            on={nameMode !== 'off'}
            onPress={() => setList({ nameMode: NAME_MODES[(NAME_MODES.indexOf(nameMode) + 1) % NAME_MODES.length] })}
          />
          <IconButton icon="hourglass" label="Time left" size={TOGGLE} on={showTime} onPress={() => setList({ showTime: !showTime })} />
          <IconButton icon="people" label="People" size={TOGGLE} on={showPeople} locked={showPeople && peopleOnly} onPress={() => setList({ people: !showPeople })} />
          {/* Groups belong to people, so with people hidden there is nothing for them to narrow. */}
          {(groups ?? []).length > 0 ? (
            <IconButton icon="tags" label="Groups" size={TOGGLE} on={showPeople && tags.length > 0} disabled={!showPeople} onPress={() => setTagging(true)} />
          ) : null}
          <IconButton icon="tasks" label="Tasks" size={TOGGLE} on={showTasks} locked={showTasks && tasksOnly} onPress={() => setList({ tasks: !showTasks })} />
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
                setZooming(FEWEST + MOST - v);
                setList({ columns: FEWEST + MOST - v });
              }}
            />
          </View>
        </FilterBar>
      ) : null}

      <ScrollView contentContainerStyle={{ paddingHorizontal: SIDE, paddingTop: 6, paddingBottom: 28 }}>
        {loaded && !any ? (
          <Empty
            icon="loop"
            title="No loops yet"
            action={<Button label="Add a loop" icon="plus" kind="primary" onPress={() => setAdding(true)} />}
          />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {sorted.map((item) => {
            const state = stateOf(item.clock, now);
            return (
              <CheckCell
                key={keyOf(item)}
                row={item}
                state={state}
                fraction={fractionRemaining(item.clock, now)}
                time={timeLabel(item.clock, now)}
                held={isHeld(keyOf(item))}
                lifted={justChanged(keyOf(item))}
                glide={!reshaped}
                cell={cell}
                columns={columns}
                nameMode={nameMode}
                showTime={showTime}
                badge={groupColor === 'badge' ? tintOf(item) : null}
                face={groupColor === 'face' ? tintOf(item) : null}
                onTap={tap}
                onHold={hold}
              />
            );
          })}
        </View>
      </ScrollView>
      {any && !hintSeen ? (
        <Txt w="hint" size={14} color={t.hint} style={{ paddingHorizontal: SIDE, paddingTop: 6, paddingBottom: 10 }}>
          Hold down a loop to view it.
        </Txt>
      ) : null}

      <Popup visible={tagging} onClose={() => setTagging(false)}>
        <ScrollView contentContainerStyle={styles.wrap}>
          {(groups ?? []).map((g) => (
            <Chip
              key={g.id}
              label={g.name}
              selected={tags.includes(g.id)}
              onPress={() => setChosen(tags.includes(g.id) ? tags.filter((id) => id !== g.id) : [...tags, g.id])}
            />
          ))}
        </ScrollView>
        {/* How the groups' colors are shown on the loops. Offered once a group has a color. */}
        {(groups ?? []).some((g) => g.color) ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
            <IconButton
              icon={GROUP_COLOR_ICON[groupColor]}
              label={GROUP_COLOR_LABEL[groupColor]}
              size={TOGGLE}
              on={groupColor !== 'off'}
              onPress={() => setList({ groupColor: GROUP_COLOR_MODES[(GROUP_COLOR_MODES.indexOf(groupColor) + 1) % GROUP_COLOR_MODES.length] })}
            />
          </View>
        ) : null}
      </Popup>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Start a loop">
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
          {tasksWithoutLoop.map((x) => (
            <Pressable key={x.id} onPress={() => startTaskLoop(x.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <Avatar photoUri={null} firstName="" lastName="" size={42} color={x.color} seed={x.id} icon={x.icon ?? 'tasks'} shaded />
              <Txt w="medium" size={16} numberOfLines={1} style={{ flex: 1 }}>
                {x.name}
              </Txt>
            </Pressable>
          ))}
          {(
            [
              ['Someone new', newPerson],
              ['Something new', newTask],
            ] as const
          ).map(([label, start]) => (
            <Pressable key={label} onPress={start} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <View
                style={{ width: 42, height: 42, borderRadius: radius.medium, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={22} color={t.onAccent} />
              </View>
              <Txt w="semibold" size={16}>
                {label}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
