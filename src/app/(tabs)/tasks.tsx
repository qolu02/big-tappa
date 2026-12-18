import { useSQLiteContext } from 'expo-sqlite';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { getSettings, setSetting } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { type Task, clearDoneTasks, listTasks, setTaskDone } from '../../db/tasks';
import { fractionRemaining, stateOf } from '../../domain/clock';
import { loopWords, orderTasks } from '../../domain/tasks';
import { ClockRing } from '../../ui/ClockRing';
import { Pressable } from '../../ui/Press';
import { dialog } from '../../ui/dialog';
import { GLIDE } from '../../ui/glide';
import { Avatar, Button, Empty, Header, Icon, IconButton, Screen, Txt, cut, pop, radius, useTheme } from '../../ui/kit';
import { open } from '../../ui/nav';
import { taskKey, useCheckTap } from '../../ui/useCheckTap';

const ROW = 62;
/** The width kept for what is tapped at the start of a row: the ring, or the box. */
const LEAD = 46;
/** How long a row just ticked stays above the others, while it travels. */
const FLIGHT_MS = 600;

/** The current time, refreshed every minute so rings and labels keep moving. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** One task: what is tapped to do it on the left, and the rest of the row opens its page. */
function Row(props: { id: string; lead: ReactNode; name: string; faded?: boolean; side?: ReactNode; lifted?: boolean }) {
  const t = useTheme();
  return (
    // Just done: it travels over the others on its way to its new place.
    <Animated.View layout={GLIDE} style={{ zIndex: props.lifted ? 1 : 0 }}>
    <View style={[{ height: ROW, flexDirection: 'row', alignItems: 'center', borderRadius: radius.large, paddingLeft: 8, backgroundColor: t.raised, marginBottom: 10 }, pop(t)]}>
      <View style={{ width: LEAD, alignItems: 'center' }}>{props.lead}</View>
      <Pressable
        onPress={() => open(`/task/${props.id}`)}
        accessibilityRole="button"
        accessibilityLabel={props.name}
        style={{ flex: 1, height: ROW, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10, paddingRight: 12 }}>
        <Txt
          w="semibold"
          size={16}
          numberOfLines={1}
          color={props.faded ? t.muted : t.ink}
          style={{ flex: 1, textDecorationLine: props.faded ? 'line-through' : 'none' }}>
          {props.name}
        </Txt>
        {props.side}
        <Icon name="forward" size={18} color={t.muted} />
      </Pressable>
    </View>
    </Animated.View>
  );
}

/** The box that ticks a task off: a well in the paper, and a piece of accent paper with a tick once done. */
function Box(props: { done: boolean; name: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.done }}
      accessibilityLabel={props.name}
      style={{ width: LEAD, height: ROW, alignItems: 'center', justifyContent: 'center' }}>
      {/* Remounted when it changes: a shadow swapped on a view already on screen is drawn square on Android. */}
      <View
        key={props.done ? 'done' : 'todo'}
        style={[
          { width: 28, height: 28, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
          props.done ? [{ backgroundColor: t.accent }, pop(t)] : [{ backgroundColor: t.sunk }, cut(t)],
        ]}>
        {props.done ? <Icon name="check" size={18} color={t.onAccent} stroke={3} /> : null}
      </View>
    </Pressable>
  );
}

export default function TasksScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const now = useNow();
  const tasks = useQuery(listTasks);
  const settings = useQuery(getSettings);
  const rings = settings?.taskList.rings ?? true;
  const { tap, isHeld, current, justChanged } = useCheckTap();
  /** The to-do just ticked or unticked. */
  const [flying, setFlying] = useState<string | null>(null);
  useEffect(() => {
    if (flying === null) return;
    const timer = setTimeout(() => setFlying(null), FLIGHT_MS);
    return () => clearTimeout(timer);
  }, [flying]);

  const { loops, todo, done } = useMemo(() => {
    // A loop just tapped is shown as changed at once, ahead of the save.
    const rows = (tasks ?? []).map((task) => {
      const loop = task.loop ? current({ taskId: task.id, name: task.name, icon: task.icon, color: task.color, ...task.loop }) : null;
      return { ...task, loop, clock: loop?.clock ?? null };
    });
    return orderTasks(rows, now);
  }, [tasks, now, current]);

  const add = () => open('/task/edit/new');

  const setRings = async (on: boolean) => {
    await setSetting(db, 'taskList', { rings: on });
    changed();
  };

  const setDone = async (task: Task, isDone: boolean) => {
    setFlying(task.id);
    await setTaskDone(db, task.id, isDone ? Date.now() : null);
    changed();
  };

  const clear = () =>
    dialog(done.length === 1 ? 'Clear 1 finished task?' : `Clear ${done.length} finished tasks?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          await clearDoneTasks(db);
          changed();
        },
      },
    ]);

  return (
    <Screen>
      <Header title="Tasks" right={<IconButton icon="plus" kind="accent" label="Add a task" onPress={add} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 16, paddingBottom: 24 }}>
        {tasks !== undefined && tasks.length === 0 ? (
          <Empty icon="tasks" title="No tasks yet" action={<Button label="Add a task" icon="plus" kind="primary" onPress={add} />} />
        ) : null}

        {loops.length > 0 ? (
          <View style={{ flexDirection: 'row', marginBottom: 14 }}>
            <IconButton icon="loop" label="Loops" size={34} on={rings} onPress={() => setRings(!rings)} />
          </View>
        ) : null}

        {/* One list of rows, each under its own key, so a row that is ticked is the same row afterwards and
            glides to its new place. */}
        {[
          ...loops.map((task) => {
          const row = task.loop!;
          const state = stateOf(row.clock, now);
          return (
            <Row
              key={task.id}
              id={task.id}
              name={task.name}
              lifted={justChanged(taskKey(task.id))}
              lead={
                rings ? (
                  <Pressable onPress={() => tap(row)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Check ${task.name}`}>
                    <ClockRing
                      size={44}
                      state={state}
                      fraction={fractionRemaining(row.clock, now)}
                      photoUri={null}
                      firstName=""
                      lastName=""
                      color={task.color}
                      icon={task.icon ?? 'tasks'}
                      seed={task.id}
                      hold={isHeld(taskKey(task.id))}
                    />
                  </Pressable>
                ) : (
                  <Pressable onPress={() => open(`/task/${task.id}`)} accessibilityElementsHidden importantForAccessibility="no">
                    <Avatar photoUri={null} firstName="" lastName="" size={38} color={task.color} seed={task.id} icon={task.icon ?? 'tasks'} shaded />
                  </Pressable>
                )
              }
              side={
                <Txt w={state === 'overdue' ? 'semibold' : 'regular'} size={13} color={state === 'overdue' ? t.danger : t.muted}>
                  {loopWords(row.clock, now).headline}
                </Txt>
              }
            />
          );
          }),
          ...todo.map((task) => (
          <Row key={task.id} id={task.id} name={task.name} lifted={flying === task.id} lead={<Box done={false} name={task.name} onPress={() => setDone(task, true)} />} />
          )),
          done.length > 0 ? (
          <Animated.View key="clear" layout={GLIDE} style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6, marginBottom: 12 }}>
            <Button label="Clear" icon="trash" onPress={clear} style={{ paddingVertical: 8 }} />
          </Animated.View>
          ) : null,
          ...done.map((task) => (
          <Row key={task.id} id={task.id} name={task.name} faded lifted={flying === task.id} lead={<Box done name={task.name} onPress={() => setDone(task, false)} />} />
          )),
        ]}
      </ScrollView>
    </Screen>
  );
}
