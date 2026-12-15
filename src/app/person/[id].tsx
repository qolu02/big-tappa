import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { keepPhoto, removePhoto } from '../../db/photos';
import {
  type City,
  createGroup,
  deletePerson,
  getFieldValues,
  getPerson,
  listFields,
  listGroups,
  newId,
  savePerson,
  saveClock,
} from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { daysInMonth, toDay } from '../../domain/days';
import { CityPicker } from '../../ui/CityPicker';
import { Avatar, Button, Chip, Input, Label, Note, styles, useTheme } from '../../ui/kit';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function PersonScreen() {
  const t = useTheme();
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id: string }>();
  const isNew = params.id === 'new';
  const [id] = useState(() => (isNew ? newId() : params.id));

  const fields = useQuery(listFields);
  const groups = useQuery(listGroups);

  const [loaded, setLoaded] = useState(isNew);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [dayText, setDayText] = useState('');
  const [yearText, setYearText] = useState('');
  const [notes, setNotes] = useState('');
  const [city, setCity] = useState<City | null>(null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [hasClock, setHasClock] = useState(false);
  const [newGroup, setNewGroup] = useState('');
  const [pickingCity, setPickingCity] = useState(false);

  useEffect(() => {
    if (isNew) return;
    let live = true;
    (async () => {
      const person = await getPerson(db, id);
      const fieldValues = await getFieldValues(db, id);
      if (!live || !person) return;
      setFirstName(person.firstName);
      setLastName(person.lastName);
      setPhotoUri(person.photoUri);
      setSavedPhotoUri(person.photoUri);
      setMonth(person.birthday?.month ?? null);
      setDayText(person.birthday ? String(person.birthday.day) : '');
      setYearText(person.birthday?.year ? String(person.birthday.year) : '');
      setNotes(person.notes);
      setCity(person.city);
      setGroupIds(person.groupIds);
      setValues(fieldValues);
      setHasClock(person.hasClock);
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

  /** Save the form. Returns false (after telling the user why) when something is invalid. */
  const save = async (): Promise<boolean> => {
    if (!firstName.trim()) {
      Alert.alert('First name needed', 'Give this person a first name.');
      return false;
    }
    let birthday = null;
    if (month !== null || dayText.trim() !== '') {
      const day = parseInt(dayText, 10);
      const year = yearText.trim() === '' ? null : parseInt(yearText, 10);
      // 2024 is a leap year, so 29 February is accepted when the year is unknown.
      if (month === null || !(day >= 1 && day <= daysInMonth(year ?? 2024, month))) {
        Alert.alert('Check the birthday', 'Pick a month and enter a day that exists in it.');
        return false;
      }
      if (year !== null && !(year >= 1900 && year <= new Date().getFullYear())) {
        Alert.alert('Check the birth year', 'Enter a four-digit year, or leave it empty.');
        return false;
      }
      birthday = { month, day, year };
    }
    await savePerson(
      db,
      {
        id,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        photoUri,
        birthday,
        notes,
        city,
        groupIds,
      },
      values,
    );
    if (savedPhotoUri && savedPhotoUri !== photoUri) removePhoto(savedPhotoUri);
    setSavedPhotoUri(photoUri);
    changed();
    return true;
  };

  const saveAndClose = async () => {
    if (await save()) router.back();
  };

  const openClock = async () => {
    if (!(await save())) return;
    if (!hasClock) {
      await saveClock(
        db,
        id,
        { duration: { amount: 3, unit: 'weeks' }, mode: 'stayGray', cycleStart: toDay(new Date()), satisfiedOn: null, previous: null },
        { alertEnabled: false, alertLeadDays: 0 },
      );
      setHasClock(true);
      changed();
    }
    router.push(`/clock/${id}`);
  };

  const remove = () =>
    Alert.alert('Delete this person?', 'Their notes, photo and clock are deleted too. This cannot be undone.', [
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

  if (!loaded) return null;

  const enabled = (fields ?? []).filter((f) => f.enabled);
  const showLocation = enabled.some((f) => f.prefabKey === 'location');
  const textFields = enabled.filter((f) => f.prefabKey !== 'location');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: isNew ? 'New person' : 'Person',
          headerRight: () => (
            <Pressable onPress={saveAndClose} hitSlop={10}>
              <Text style={{ color: t.accent, fontSize: 16, fontWeight: '700' }}>Save</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Pressable onPress={pickPhoto}>
            <Avatar photoUri={photoUri} firstName={firstName || '?'} lastName={lastName} size={110} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={photoUri ? 'Change photo' : 'Add photo'} icon="image-outline" onPress={pickPhoto} />
            {photoUri ? <Button label="Remove" kind="danger" onPress={clearPhoto} /> : null}
          </View>
        </View>

        <Label>First name</Label>
        <Input value={firstName} onChangeText={setFirstName} autoCapitalize="words" />
        <Label>Last name (optional)</Label>
        <Input value={lastName} onChangeText={setLastName} autoCapitalize="words" />

        <Label>Birthday (the year is optional)</Label>
        <View style={styles.wrap}>
          {MONTHS.map((name, i) => (
            <Chip key={name} label={name} selected={month === i + 1} onPress={() => setMonth(month === i + 1 ? null : i + 1)} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Input value={dayText} onChangeText={setDayText} placeholder="Day" keyboardType="number-pad" maxLength={2} style={{ width: 80 }} />
          <Input value={yearText} onChangeText={setYearText} placeholder="Year" keyboardType="number-pad" maxLength={4} style={{ width: 100 }} />
        </View>

        <Label>Groups</Label>
        <View style={styles.wrap}>
          {(groups ?? []).map((g) => (
            <Chip
              key={g.id}
              label={g.name}
              selected={groupIds.includes(g.id)}
              onPress={() => setGroupIds((ids) => (ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id]))}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Input value={newGroup} onChangeText={setNewGroup} placeholder="New group, e.g. High school" onSubmitEditing={addGroup} style={{ flex: 1 }} />
          <Button label="Add" onPress={addGroup} />
        </View>

        {showLocation ? (
          <>
            <Label>Location</Label>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Button
                label={city ? `${city.name}, ${city.region}` : 'Choose a city'}
                icon="location-outline"
                onPress={() => setPickingCity(true)}
                style={{ flex: 1 }}
              />
              {city ? <Button label="Clear" kind="danger" onPress={() => setCity(null)} /> : null}
            </View>
          </>
        ) : null}

        {textFields.map((f) => (
          <View key={f.id}>
            <Label>{f.label}</Label>
            <Input value={values[f.id] ?? ''} onChangeText={(text) => setValues((v) => ({ ...v, [f.id]: text }))} />
          </View>
        ))}
        {enabled.length === 0 ? <Note>Turn on more fields, such as School or Work, in Settings.</Note> : null}

        <Label>Notes</Label>
        <Input value={notes} onChangeText={setNotes} multiline style={{ minHeight: 140, textAlignVertical: 'top' }} />

        <View style={{ gap: 10, marginTop: 26 }}>
          <Button label={hasClock ? 'Clock settings' : 'Start a clock'} icon="time-outline" onPress={openClock} />
          <Button label="Save" kind="primary" onPress={saveAndClose} />
          {!isNew ? <Button label="Delete person" icon="trash-outline" kind="danger" onPress={remove} /> : null}
        </View>
      </ScrollView>
      <CityPicker
        visible={pickingCity}
        onClose={() => setPickingCity(false)}
        onPick={(picked) => {
          setCity(picked);
          setPickingCity(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}
