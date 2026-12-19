import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { newId, noteColorUsed } from '../../../db/repo';
import { changed } from '../../../db/store';
import { deleteTask, getTask, saveTask } from '../../../db/tasks';
import type { Clock } from '../../../domain/clock';
import { toDay } from '../../../domain/days';
import { NAME_MAX, isTaskName } from '../../../domain/tasks';
import { AVATAR_TONES, type ColorMode, type HSL, avatarColors, parseColor, toHex, toneFor, withRecentColor } from '../../../domain/theme';
import { saveSetting, useSettings } from '../../../ui/useSettings';
import { type ClockChoices, ClockConfig, DEFAULT_CLOCK_CHOICES } from '../../../ui/ClockConfig';
import { ColorEditor, ColorModePicker } from '../../../ui/ColorEditor';
import { RecentColors } from '../../../ui/RecentColors';
import { IconPicker } from '../../../ui/IconPicker';
import { Pressable } from '../../../ui/Press';
import { dialog } from '../../../ui/dialog';
import { readIcon } from '../../../ui/icons';
import { back } from '../../../ui/nav';
import { Avatar, BottomBar, Button, Card, Divider, Header, IconButton, Input, Line, Screen, Section, Sheet, Toggle, useTheme } from '../../../ui/kit';

/** One round swatch in the palette row. The chosen one wears a ring. */
function Swatch(props: { on: boolean; onPress: () => void; label: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.on }}
      hitSlop={4}
      style={[
        { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
        { borderColor: props.on ? t.ink : 'transparent' },
      ]}>
      <View style={{ width: 26, height: 26, borderRadius: 13, overflow: 'hidden' }}>{props.children}</View>
    </Pressable>
  );
}

const NONE: string[] = [];

/** One task, as a single form with a single Save: its name, its look, its notes, and its loop if it has one. */
export default function TaskForm() {
  const t = useTheme();
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id: string; loop?: string }>();
  const isNew = params.id === 'new';
  const [id] = useState(() => (isNew ? newId() : params.id));

  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string | null>(null);
  // The disc behind the icon. A new task gets one tone when the form opens.
  const [color, setColor] = useState<string | null>(() => (isNew ? toneFor(id) : null));
  const [notes, setNotes] = useState('');
  const [loopOn, setLoopOn] = useState(isNew && params.loop === '1');
  const [loop, setLoop] = useState<ClockChoices>(DEFAULT_CLOCK_CHOICES);
  // Where an existing loop is in its period, kept so that saving the form does not restart it.
  const [existing, setExisting] = useState<Clock | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [mixing, setMixing] = useState<HSL | null>(null);
  const recent = useSettings()?.recentColors ?? NONE;
  const [colorMode, setColorMode] = useState<ColorMode>('hex');

  // What the form looked like when it was last in step with the database.
  const form = JSON.stringify([name, icon, color, notes, loopOn, loopOn ? loop : null]);
  const clean = useRef<string | null>(null);
  if (loaded && clean.current === null) clean.current = form;
  const dirty = loaded && clean.current !== form;

  useEffect(() => {
    if (isNew) return;
    let live = true;
    (async () => {
      const task = await getTask(db, id);
      if (!live || !task) return;
      setName(task.name);
      setIcon(task.icon);
      setColor(task.color);
      setNotes(task.notes);
      setLoopOn(task.loop !== null);
      if (task.loop) {
        setExisting(task.loop.clock);
        setLoop({
          amount: task.loop.clock.duration.amount,
          unit: task.loop.clock.duration.unit,
          mode: task.loop.clock.mode,
          alertCustom: task.loop.alertCustom,
          alertLeads: task.loop.alertLeads,
        });
      }
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [db, id, isNew]);

  const canSave = isTaskName(name);

  /** Save the whole form. Returns false (after saying why) when it cannot be saved. */
  const save = async (): Promise<boolean> => {
    if (!canSave) {
      dialog('Add a name');
      return false;
    }
    const duration = { amount: loop.amount, unit: loop.unit };
    // A loop that is already running keeps its place in its period; only the choices change.
    const latest = loopOn && !isNew ? ((await getTask(db, id))?.loop?.clock ?? existing) : null;
    const clock: Clock | null = !loopOn
      ? null
      : latest
        ? { ...latest, duration, mode: loop.mode, satisfiedOn: loop.mode === 'instantReset' ? null : latest.satisfiedOn }
        : { duration, mode: loop.mode, cycleStart: toDay(new Date()), satisfiedOn: null, previous: null };
    await saveTask(db, {
      id,
      name: name.trim(),
      icon,
      color,
      notes,
      loop: clock ? { clock, alertCustom: loop.alertCustom, alertLeads: loop.alertLeads } : null,
    });
    await noteColorUsed(db, color);
    setExisting(clock);
    clean.current = form;
    changed();
    return true;
  };

  // One save at a time: a second press while the first is being stored would go back twice.
  const saving = useRef(false);
  const saveAndClose = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      if (await save()) router.back();
    } finally {
      saving.current = false;
    }
  };

  /** Leave the screen, asking first if there are changes that would be lost. */
  const leave = useCallback(() => {
    if (!dirty) {
      back();
      return;
    }
    const discard = { text: 'Discard', style: 'destructive' as const, onPress: back };
    // Saving is only offered when it would work.
    if (canSave) dialog('Save your changes?', undefined, [{ text: 'Keep editing', style: 'cancel' }, discard, { text: 'Save', onPress: saveAndClose }]);
    else dialog('Discard your changes?', undefined, [{ text: 'Keep editing', style: 'cancel' }, discard]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, form]);

  // The phone's own back button and gesture go through the same check.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [leave]),
  );

  const remove = () =>
    dialog('Delete this task?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTask(db, id);
          changed();
          // The task's page, under this form, closes itself once it sees the task is gone.
          router.back();
        },
      },
    ]);

  if (!loaded) return <Screen>{null}</Screen>;

  const tone = color ?? toneFor(id);
  // A color of its own that is among the recent ones is shown there, not a second time in the first row.
  const ownColor = tone.startsWith('#') && !recent.includes(tone.toLowerCase());
  const mix = () => setMixing(parseColor(avatarColors(t, color, id).paper) ?? { h: 180, s: 40, l: 45 });
  /** Close the color sheet. A color mixed there becomes the most recent one. */
  const closeMixing = () => {
    setMixing(null);
    const next = color ? withRecentColor(recent, color) : recent;
    if (next !== recent) void saveSetting(db, 'recentColors', next);
  };
  const shown = icon ?? 'tasks';

  return (
    <Screen>
      <Header title={isNew ? 'New task' : name.trim() || 'Task'} onBack={leave} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          <Card>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Pressable onPress={() => setPickingIcon(true)} accessibilityRole="button" accessibilityLabel="Pick an icon">
                <Avatar photoUri={null} firstName="" lastName="" size={56} color={color} seed={id} icon={shown} shaded />
              </Pressable>
              {/* The length is capped; nothing typed is taken away. */}
              <Input value={name} onChangeText={setName} placeholder="Name" maxLength={NAME_MAX} autoCapitalize="sentences" autoFocus={isNew} style={{ flex: 1 }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, marginLeft: -4 }}>
              {AVATAR_TONES.map((option) => (
                <Swatch key={option} on={tone === option} onPress={() => setColor(option)} label={`Color ${option}`}>
                  <View style={{ flex: 1, backgroundColor: avatarColors(t, option, id).paper }} />
                </Swatch>
              ))}
              {ownColor ? (
                <Swatch on onPress={() => setMixing(parseColor(tone))} label="Your own color">
                  <View style={{ flex: 1, backgroundColor: tone }} />
                </Swatch>
              ) : null}
              <IconButton
                icon="pencil"
                label="Pick any color"
                size={36}
                onPress={mix}
              />
            </View>
            <RecentColors value={color} onPick={setColor} onEmpty={mix} />
          </Card>

          <Section>
            <Input value={notes} onChangeText={setNotes} placeholder="Notes" multiline />
          </Section>

          <Section>
            <Line title="Loop" icon="clock">
              <Toggle value={loopOn} onChange={setLoopOn} label="Keep a loop" />
            </Line>
            {loopOn ? (
              <>
                <Divider />
                <ClockConfig value={loop} onChange={setLoop} />
              </>
            ) : null}
          </Section>

          {!isNew ? <Button label="Delete task" icon="trash" kind="danger" onPress={remove} style={{ marginTop: 26 }} /> : null}
        </ScrollView>
        <BottomBar>
          <Button label={isNew ? 'Add task' : dirty ? 'Save' : 'Saved'} icon="check" kind="primary" onPress={saveAndClose} style={{ flex: 1 }} />
        </BottomBar>
      </KeyboardAvoidingView>
      <Sheet visible={mixing !== null} onClose={closeMixing} title="Color">
        {mixing ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 2 }}>
              <Avatar photoUri={null} firstName="" lastName="" size={56} color={toHex(mixing)} seed={id} icon={shown} shaded />
              <View style={{ flex: 1 }}>
                <ColorModePicker value={colorMode} onChange={setColorMode} />
              </View>
            </View>
            <ColorEditor
              name="Color"
              color={mixing}
              mode={colorMode}
              onChange={setMixing}
              onDone={(picked) => {
                setMixing(picked);
                setColor(toHex(picked));
              }}
            />
          </View>
        ) : null}
      </Sheet>
      <IconPicker visible={pickingIcon} title="Icon" value={readIcon(icon)} onPick={setIcon} onClose={() => setPickingIcon(false)} />
    </Screen>
  );
}
