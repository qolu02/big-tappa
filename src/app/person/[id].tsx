import { type IconName, PREFAB_ICONS, readIcon } from '../../ui/icons';
import { IconPicker } from '../../ui/IconPicker';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Pressable } from '../../ui/Press';
import { keepPhoto, removePhoto } from '../../db/photos';
import {
  type City,
  createGroup,
  deleteClock,
  deletePerson,
  getClock,
  getFieldValues,
  getPerson,
  listFields,
  listGroups,
  newId,
  saveClock,
  savePerson,
  noteColorUsed,
} from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { toDay } from '../../domain/days';
import { ordinal } from '../../domain/text';
import { type Birthday, isDayText, isYearText } from '../../domain/birthdays';
import { AVATAR_TONES, type ColorMode, type HSL, avatarColors, parseColor, toHex, toneFor, withRecentColor } from '../../domain/theme';
import { saveSetting, useSettings } from '../../ui/useSettings';
import { ColorEditor, ColorModePicker } from '../../ui/ColorEditor';
import { RecentColors } from '../../ui/RecentColors';
import { CityPicker } from '../../ui/CityPicker';
import { type ClockChoices, ClockConfig, DEFAULT_CLOCK_CHOICES } from '../../ui/ClockConfig';
import {
  Avatar,
  BottomBar,
  Button,
  Card,
  Chip,
  Divider,
  Header,
  Icon,
  IconButton,
  Input,
  Line,
  Screen,
  Section,
  Sheet,
  Toggle,
  Txt,
  cut,
  pop,
  radius,
  styles,
  useTheme,
} from '../../ui/kit';
import { back } from '../../ui/nav';
import { dialog } from '../../ui/dialog';

/** The space between month columns on the birthday card. */
const COL_GAP = 6;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

/** How many letters fit beside a field's name before the value is given a line of its own. */
const BESIDE = 22;

/**
 * A custom field: its name, a colon, and a box for the value. The box grows
 * taller as the value does; a value too long to sit beside the name moves onto
 * its own line under it. (Decided by length, so it cannot flicker between the two.)
 */
/** The name in front of a box on the details card. Every name takes the width of the widest, so the boxes line up. */
function FieldName(props: { name: string; icon?: IconName; width: number; onWidth: (width: number) => void; free?: boolean }) {
  const t = useTheme();
  return (
    <View
      onLayout={(e) => props.onWidth(Math.ceil(e.nativeEvent.layout.width))}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, props.free ? undefined : { minWidth: props.width, maxWidth: '40%' }]}>
      {props.icon ? <Icon name={props.icon} size={16} color={t.accentInk} /> : null}
      <Txt w="semibold" size={14} color={t.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
        {props.name}:
      </Txt>
    </View>
  );
}

function Field(props: { name: string; icon?: IconName; value: string; onChange: (text: string) => void; width: number; onWidth: (width: number) => void }) {
  const below = props.value.length > BESIDE || props.value.includes('\n');
  return (
    <View style={below ? { gap: 6 } : { flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <FieldName name={props.name} icon={props.icon} width={props.width} onWidth={below ? () => {} : props.onWidth} free={below} />
      <Input value={props.value} onChangeText={props.onChange} multiline accessibilityLabel={props.name} style={below ? undefined : { flex: 1 }} />
    </View>
  );
}

/**
 * One person, as a single form with a single Save. Their clock is set up right
 * here too, so adding someone and starting their clock is one trip, not three.
 */
export default function PersonScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id: string; clock?: string }>();
  const isNew = params.id === 'new';
  const [id] = useState(() => (isNew ? newId() : params.id));

  const fields = useQuery(listFields);
  const groups = useQuery(listGroups);

  const [loaded, setLoaded] = useState(isNew);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(null);
  // The disc behind the initials. A new person gets one tone when the form opens, and it stays put while the name is typed.
  const [avatarColor, setAvatarColor] = useState<string | null>(() => (isNew ? toneFor(id) : null));
  const [avatarIcon, setAvatarIcon] = useState<string | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [mixing, setMixing] = useState<HSL | null>(null);
  const recent = useSettings()?.recentColors ?? NONE;
  const [colorMode, setColorMode] = useState<ColorMode>('hex');
  const [dayFocused, setDayFocused] = useState(false);
  const [month, setMonth] = useState<number | null>(null);
  const [dayText, setDayText] = useState('');
  const [yearText, setYearText] = useState('');
  const [yearFocused, setYearFocused] = useState(false);
  // The widest field name on the details card; every name is given this width.
  const [nameWidth, setNameWidth] = useState(0);
  const widen = useCallback((width: number) => setNameWidth((w) => Math.max(w, width)), []);
  const [notes, setNotes] = useState('');
  const [city, setCity] = useState<City | null>(null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [hadClock, setHadClock] = useState(false);
  const [clockOn, setClockOn] = useState(isNew && params.clock === '1');
  const [clock, setClock] = useState<ClockChoices>(DEFAULT_CLOCK_CHOICES);
  const [newGroup, setNewGroup] = useState('');
  const [pickingCity, setPickingCity] = useState(false);

  // What the form looked like when it was last in step with the database.
  const form = JSON.stringify([firstName, lastName, photoUri, avatarColor, avatarIcon, month, dayText, yearText, notes, city, groupIds, values, clockOn, clockOn ? clock : null]);
  const clean = useRef<string | null>(null);
  if (loaded && clean.current === null) clean.current = form;
  const dirty = loaded && clean.current !== form;

  useEffect(() => {
    if (isNew) return;
    let live = true;
    (async () => {
      const person = await getPerson(db, id);
      const fieldValues = await getFieldValues(db, id);
      const existing = await getClock(db, id);
      if (!live || !person) return;
      setFirstName(person.firstName);
      setLastName(person.lastName);
      setPhotoUri(person.photoUri);
      setSavedPhotoUri(person.photoUri);
      setAvatarColor(person.avatarColor);
      setAvatarIcon(person.avatarIcon);
      setMonth(person.birthday?.month ?? null);
      setDayText(person.birthday ? String(person.birthday.day) : '');
      setYearText(person.birthday?.year ? String(person.birthday.year) : '');
      setNotes(person.notes);
      setCity(person.city);
      setGroupIds(person.groupIds);
      setValues(fieldValues);
      setHadClock(existing !== null);
      setClockOn(existing !== null);
      if (existing) {
        setClock({
          amount: existing.clock.duration.amount,
          unit: existing.clock.duration.unit,
          mode: existing.clock.mode,
          alertCustom: existing.alertCustom,
          alertLeads: existing.alertLeads,
        });
      }
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [db, id, isNew]);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      shape: 'oval',
      quality: 0.7,
    });
    if (result.canceled) return;
    // Copy it into the app's own storage so it survives the original being deleted.
    const kept = keepPhoto(result.assets[0].uri);
    if (photoUri && photoUri !== savedPhotoUri) removePhoto(photoUri);
    setPhotoUri(kept);
  };

  const clearPhoto = () => {
    if (photoUri && photoUri !== savedPhotoUri) removePhoto(photoUri);
    setPhotoUri(null);
  };

  const addGroup = async () => {
    const name = newGroup.trim();
    if (!name) return;
    const group = await createGroup(db, name);
    setGroupIds((ids) => (ids.includes(group.id) ? ids : [...ids, group.id]));
    setNewGroup('');
    changed();
  };

  /** The birthday as typed: none, a real one, or 'bad' when what is there cannot be saved. */
  const readBirthday = (): Birthday | null | 'bad' => {
    if (month === null && dayText === '' && yearText === '') return null;
    const year = yearText === '' ? null : isYearText(yearText, new Date().getFullYear()) ? parseInt(yearText, 10) : undefined;
    if (month === null || year === undefined || !isDayText(dayText, month, year)) return 'bad';
    return { month, day: parseInt(dayText, 10), year };
  };
  const canSave = firstName.trim() !== '' && readBirthday() !== 'bad';

  /** Save the whole form. Returns false (after telling the user why) when something is invalid. */
  const save = async (): Promise<boolean> => {
    if (!firstName.trim()) {
      dialog('Add a first name');
      return false;
    }
    const birthday = readBirthday();
    if (birthday === 'bad') {
      dialog('Check the birthday');
      return false;
    }
    await savePerson(
      db,
      { id, firstName: firstName.trim(), lastName: lastName.trim(), photoUri, avatarColor, avatarIcon, birthday, notes, city, groupIds },
      values,
    );
    // With a photo the color is not on show, so it was not used.
    if (!photoUri) await noteColorUsed(db, avatarColor);

    const alert = { alertCustom: clock.alertCustom, alertLeads: clock.alertLeads };
    const duration = { amount: clock.amount, unit: clock.unit };
    if (clockOn) {
      // An existing clock keeps its place in its cycle; only the choices change.
      const existing = await getClock(db, id);
      await saveClock(
        db,
        id,
        existing
          ? {
              ...existing.clock,
              duration,
              mode: clock.mode,
              satisfiedOn: clock.mode === 'instantReset' ? null : existing.clock.satisfiedOn,
            }
          : { duration, mode: clock.mode, cycleStart: toDay(new Date()), satisfiedOn: null, previous: null },
        alert,
      );
    } else if (hadClock) {
      await deleteClock(db, id);
    }

    if (savedPhotoUri && savedPhotoUri !== photoUri) removePhoto(savedPhotoUri);
    setSavedPhotoUri(photoUri);
    setHadClock(clockOn);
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
    const discard = {
      text: 'Discard',
      style: 'destructive' as const,
      onPress: () => {
        if (photoUri && photoUri !== savedPhotoUri) removePhoto(photoUri);
        back();
      },
    };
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
    dialog('Delete this person?', 'Their notes, photo and loop are deleted too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePerson(db, id);
          removePhoto(savedPhotoUri);
          if (photoUri !== savedPhotoUri) removePhoto(photoUri);
          changed();
          router.back();
        },
      },
    ]);

  if (!loaded) return <Screen>{null}</Screen>;

  const enabled = (fields ?? []).filter((f) => f.enabled);
  const showLocation = enabled.some((f) => f.prefabKey === 'location');
  const textFields = enabled.filter((f) => f.prefabKey !== 'location');

  const tone = avatarColor ?? toneFor(id);
  // A color of their own that is among the recent ones is shown there, not a second time in the first row.
  const ownColor = tone.startsWith('#') && !recent.includes(tone.toLowerCase());
  const mix = () => setMixing(parseColor(avatarColors(t, avatarColor, id).paper) ?? { h: 180, s: 40, l: 45 });
  /** Close the color sheet. A color mixed there becomes the most recent one. */
  const closeMixing = () => {
    setMixing(null);
    const next = avatarColor ? withRecentColor(recent, avatarColor) : recent;
    if (next !== recent) void saveSetting(db, 'recentColors', next);
  };
  const day = parseInt(dayText, 10);
  const thisYear = new Date().getFullYear();
  const yearOf = (text: string) => (isYearText(text, thisYear) ? parseInt(text, 10) : null);
  // Nothing typed is ever taken away. A value that cannot be right is shown in red until it is fixed.
  const dayBad = dayText !== '' && !isDayText(dayText, month, yearOf(yearText));
  const yearBad = yearText !== '' && !isYearText(yearText, thisYear) && (yearText.length === 4 || !yearFocused);

  return (
    <Screen>
      <Header title={isNew ? 'New person' : firstName.trim() || 'Person'} onBack={leave} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          <Card>
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
              <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={photoUri ? 'Change photo' : 'Add a photo'}>
                <View>
                  <Avatar photoUri={photoUri} firstName={firstName} lastName={lastName} size={96} color={avatarColor} seed={id} icon={avatarIcon} shaded />
                </View>
                <View
                  style={[
                    { position: 'absolute', right: -4, bottom: -4, width: 32, height: 32, borderRadius: radius.medium },
                    { alignItems: 'center', justifyContent: 'center', backgroundColor: t.raisedHi },
                    pop(t),
                  ]}>
                  <Icon name="image" size={17} />
                </View>
              </Pressable>
              <View style={{ flex: 1, gap: 8 }}>
                <Input value={firstName} onChangeText={setFirstName} placeholder="First name" autoCapitalize="words" autoFocus={isNew} />
                <Input value={lastName} onChangeText={setLastName} placeholder="Last name" autoCapitalize="words" />
              </View>
            </View>
            {photoUri ? (
              <Button label="Remove photo" icon="close" onPress={clearPhoto} style={{ marginTop: 14, alignSelf: 'flex-start', paddingVertical: 8 }} />
            ) : (
              <>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, marginLeft: -4 }}>
                {AVATAR_TONES.map((option) => (
                  <Swatch key={option} on={tone === option} onPress={() => setAvatarColor(option)} label={`Initials color ${option}`}>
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
                <IconButton faded={!readIcon(avatarIcon)} icon={readIcon(avatarIcon) ?? 'smile'} label="Pick an icon" size={36} onPress={() => setPickingIcon(true)} />
              </View>
              <RecentColors value={avatarColor} onPick={setAvatarColor} onEmpty={mix} />
              </>
            )}
          </Card>

          <Section title="Birthday">
            {[0, 6].map((from) => (
              <View key={from} style={{ flexDirection: 'row', gap: COL_GAP, marginBottom: COL_GAP }}>
                {MONTHS.slice(from, from + 6).map((name, at) => {
                  const m = from + at + 1;
                  return <Chip key={name} fill label={name} selected={month === m} onPress={() => setMonth(month === m ? null : m)} />;
                })}
              </View>
            ))}
            {/* Day spans two month columns and year four: each grows from the gaps it covers. */}
            <View style={{ flexDirection: 'row', gap: COL_GAP }}>
              <Input
                // Shown as "14th" at rest, and as the bare number while it is being typed.
                value={!dayFocused && day >= 1 && !dayBad ? ordinal(day) : dayText}
                onChangeText={(text) => {
                  setDayText(text.replace(/\D/g, '').slice(0, 2));
                }}
                onFocus={() => setDayFocused(true)}
                onBlur={() => setDayFocused(false)}
                placeholder="Day"
                keyboardType="number-pad"
                maxLength={dayFocused ? 2 : 4}
                style={{ flexGrow: 2, flexShrink: 0, flexBasis: COL_GAP, color: dayBad ? t.danger : undefined }}
              />
              <Input
                value={yearText}
                onChangeText={(text) => setYearText(text.replace(/\D/g, '').slice(0, 4))}
                onFocus={() => setYearFocused(true)}
                onBlur={() => setYearFocused(false)}
                placeholder="Year"
                keyboardType="number-pad"
                maxLength={4}
                style={{ flexGrow: 4, flexShrink: 0, flexBasis: COL_GAP * 3, color: yearBad ? t.danger : undefined }}
              />
            </View>
          </Section>

          <Section>
            {(groups ?? []).length > 0 ? (
              <View style={[styles.wrap, { marginBottom: 12 }]}>
                {(groups ?? []).map((g) => (
                  <Chip
                    key={g.id}
                    label={g.name}
                    icon="tags"
                    selected={groupIds.includes(g.id)}
                    onPress={() => setGroupIds((ids) => (ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id]))}
                  />
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Input value={newGroup} onChangeText={setNewGroup} placeholder="New group" onSubmitEditing={addGroup} style={{ flex: 1 }} />
              <IconButton icon="plus" label="Add group" disabled={!newGroup.trim()} onPress={addGroup} />
            </View>
          </Section>

          <Section>
            <View style={{ gap: 8 }}>
              {showLocation ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <FieldName name="Location" icon="pin" width={nameWidth} onWidth={widen} />
                  <Pressable
                    onPress={() => setPickingCity(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Choose a city"
                    style={[styles.input, { flex: 1, paddingVertical: 0, backgroundColor: t.sunk, flexDirection: 'row', alignItems: 'center', gap: 8 }, cut(t)]}>
                    <Txt size={16} numberOfLines={1} style={{ flex: 1 }}>
                      {city ? `${city.name}, ${city.region}` : ''}
                    </Txt>
                    {/* Clearing sits inside the box, so the box keeps the same width as the others. */}
                    {city ? (
                      <Pressable onPress={() => setCity(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear location">
                        <Icon name="close" size={18} color={t.muted} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                </View>
              ) : null}
              {textFields.map((f) => (
                <Field key={f.id} name={f.label} icon={(f.prefabKey ? PREFAB_ICONS[f.prefabKey] : readIcon(f.icon)) ?? undefined} value={values[f.id] ?? ''} onChange={(text) => setValues((v) => ({ ...v, [f.id]: text }))} width={nameWidth} onWidth={widen} />
              ))}
              <Input
                value={notes}
                onChangeText={setNotes}
                placeholder="Notes"
                multiline
              />
            </View>
          </Section>

          <Section>
            <Line title="Loop" icon="clock">
              <Toggle value={clockOn} onChange={setClockOn} label="Keep a loop" />
            </Line>
            {clockOn ? (
              <>
                <Divider />
                <ClockConfig value={clock} onChange={setClock} />
              </>
            ) : null}
          </Section>

          {!isNew ? (
            <Button label="Delete person" icon="trash" kind="danger" onPress={remove} style={{ marginTop: 26 }} />
          ) : null}
        </ScrollView>
        <BottomBar>
          <Button label={isNew ? 'Add person' : dirty ? 'Save' : 'Saved'} icon="check" kind="primary" onPress={saveAndClose} style={{ flex: 1 }} />
        </BottomBar>
      </KeyboardAvoidingView>
      <CityPicker
        visible={pickingCity}
        onClose={() => setPickingCity(false)}
        onPick={(picked) => {
          setCity(picked);
          setPickingCity(false);
        }}
      />
      <Sheet visible={mixing !== null} onClose={closeMixing} title="Color">
        {mixing ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 2 }}>
              <Avatar photoUri={null} firstName={firstName} lastName={lastName} size={56} color={toHex(mixing)} seed={id} icon={avatarIcon} shaded />
              <View style={{ flex: 1 }}>
                <ColorModePicker value={colorMode} onChange={setColorMode} />
              </View>
            </View>
            <ColorEditor
              name="Initials"
              color={mixing}
              mode={colorMode}
              onChange={setMixing}
              onDone={(color) => {
                setMixing(color);
                setAvatarColor(toHex(color));
              }}
            />
          </View>
        ) : null}
      </Sheet>
      <IconPicker visible={pickingIcon} title="Icon" value={readIcon(avatarIcon)} onPick={setAvatarIcon} onClose={() => setPickingIcon(false)} />
    </Screen>
  );
}
