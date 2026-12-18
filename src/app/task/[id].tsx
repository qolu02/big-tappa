import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { changed, useQuery } from '../../db/store';
import { type TaskLoopRow, getTask, removeTaskLoop, saveTaskLoop, setTaskDone } from '../../db/tasks';
import { fractionRemaining, stateOf } from '../../domain/clock';
import { loopWords } from '../../domain/tasks';
import { type ClockChoices, ClockConfig } from '../../ui/ClockConfig';
import { ClockRing } from '../../ui/ClockRing';
import { Pressable } from '../../ui/Press';
import { dialog } from '../../ui/dialog';
import { Avatar, Button, Card, Divider, Header, IconButton, Screen, Txt, useTheme } from '../../ui/kit';
import { back, open } from '../../ui/nav';
import { canStillUndo, taskKey, useCheckTap } from '../../ui/useCheckTap';
import { useNow } from '../../ui/useNow';

/**
 * A task, to read. With a loop, its ring is on top: tap it to check, and the gear opens the loop's settings.
 * Without one there is a button to tick it off. The pencil in the header opens the form.
 */
export default function TaskPage() {
  const t = useTheme();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const task = useQuery((d) => getTask(d, id), [id]);
  const [settingUp, setSettingUp] = useState(false);
  const { tap, isHeld, current, undoLast } = useCheckTap();
  const now = useNow();

  // Deleted from the form, or cleared from the list: there is nothing left to show here.
  useEffect(() => {
    if (task === null) router.back();
  }, [task]);

  if (!task) return <Screen>{null}</Screen>;
  const row: TaskLoopRow | null = task.loop ? current({ taskId: id, name: task.name, icon: task.icon, color: task.color, ...task.loop }) : null;
  const state = row ? stateOf(row.clock, now) : null;
  const words = row ? loopWords(row.clock, now) : null;
  const key = taskKey(id);
  const done = task.doneAt !== null;

  const save = async (c: ClockChoices) => {
    // From the loop as stored, not as shown: a restart still being held is not saved by a change of settings,
    // so it can still be undone.
    const stored = task.loop?.clock;
    if (!stored) return;
    await saveTaskLoop(
      db,
      id,
      {
        ...stored,
        duration: { amount: c.amount, unit: c.unit },
        mode: c.mode,
        // A loop that restarts at once has no resting state to be in.
        satisfiedOn: c.mode === 'instantReset' ? null : stored.satisfiedOn,
      },
      c,
    );
    changed();
  };

  const removeLoop = () =>
    dialog('Remove this loop?', `${task.name} stays in Tasks.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await removeTaskLoop(db, id);
          setSettingUp(false);
          changed();
        },
      },
    ]);

  const setDone = async (isDone: boolean) => {
    await setTaskDone(db, id, isDone ? Date.now() : null);
    changed();
  };

  return (
    <Screen>
      <Header title={task.name} onBack={() => back()} right={<IconButton icon="pencil" label="Edit" onPress={() => open(`/task/edit/${id}`)} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
        {row && state && words ? (
          <Card style={{ paddingVertical: 20 }}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Pressable onPress={() => tap(row)} accessibilityRole="button" accessibilityLabel="Check">
                <ClockRing
                  size={148}
                  state={state}
                  fraction={fractionRemaining(row.clock, now)}
                  photoUri={null}
                  firstName=""
                  lastName=""
                  color={task.color}
                  icon={task.icon ?? 'tasks'}
                  seed={id}
                  hold={isHeld(key)}
                />
              </Pressable>
              <Txt w="bold" size={22} color={state === 'overdue' ? t.danger : t.ink} style={{ marginTop: 8 }}>
                {words.headline}
              </Txt>
              <Txt size={14} color={t.muted}>
                {words.detail}
              </Txt>
              {/* The last restart can still be taken back here for a minute. */}
              {canStillUndo(row, Date.now()) && !isHeld(key) ? <Button label="Undo" icon="undo" onPress={() => undoLast(row)} style={{ marginTop: 10 }} /> : null}
            </View>
            <View style={{ position: 'absolute', top: 8, right: 8 }}>
              <IconButton icon={settingUp ? 'close' : 'settings'} label="Loop settings" size={38} onPress={() => setSettingUp(!settingUp)} />
            </View>
            {settingUp ? (
              <View style={{ marginTop: 18, gap: 14 }}>
                <Divider />
                <ClockConfig
                  value={{
                    amount: row.clock.duration.amount,
                    unit: row.clock.duration.unit,
                    mode: row.clock.mode,
                    alertCustom: row.alertCustom,
                    alertLeads: row.alertLeads,
                  }}
                  onChange={save}
                />
                <Button label="Remove loop" icon="trash" kind="danger" onPress={removeLoop} />
              </View>
            ) : null}
          </Card>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 20, gap: 16 }}>
            <View style={{ opacity: done ? 0.45 : 1 }}>
              <Avatar photoUri={null} firstName="" lastName="" size={96} color={task.color} icon={task.icon ?? 'tasks'} seed={id} shaded />
            </View>
            {/* Remounted when it changes kind: a button that turns from accent to plain keeps the wrong shadow on Android. */}
            {done ? (
              <Button key="undo" label="Not done" icon="undo" onPress={() => setDone(false)} />
            ) : (
              <Button key="done" label="Done" icon="check" kind="primary" onPress={() => setDone(true)} />
            )}
          </Card>
        )}

        {task.notes.trim() ? (
          <Card>
            <Txt size={15.5}>{task.notes.trim()}</Txt>
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
