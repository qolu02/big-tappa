import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { fullName, getSettings, listPeople } from '../../db/repo';
import { useQuery } from '../../db/store';
import { ageOn, birthdayInYear, nextBirthday } from '../../domain/birthdays';
import { type Day, addDays, daysInMonth, diffDays, makeDay, parts, startOf, toDay } from '../../domain/days';
import { listHolidays } from '../../domain/holidays';
import { useTheme } from '../../ui/kit';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const BIRTHDAY_COLOR = '#e0795b';
const HOLIDAY_COLOR = '#5b8def';

interface Entry {
  key: string;
  day: Day;
  kind: 'birthday' | 'holiday';
  title: string;
  detail: string;
  personId?: string;
}

const prettyDay = (day: Day) => {
  const p = parts(day);
  return `${MONTH_NAMES[p.month - 1].slice(0, 3)} ${p.day}`;
};

const away = (today: Day, day: Day) => {
  const n = diffDays(today, day);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
};

export default function BirthdaysScreen() {
  const t = useTheme();
  const people = useQuery(listPeople);
  const settings = useQuery(getSettings);
  const today = toDay(new Date());
  const [view, setView] = useState(() => ({ year: parts(today).year, month: parts(today).month }));
  const [selected, setSelected] = useState<Day>(today);

  const sets = settings?.holidaySets;
  const jewish = sets?.jewish ?? false;
  const us = sets?.us ?? false;

  /** Everything falling in the month on screen, by day. */
  const monthEntries = useMemo(() => {
    const map = new Map<Day, Entry[]>();
    const put = (e: Entry) => map.set(e.day, [...(map.get(e.day) ?? []), e]);
    const first = makeDay(view.year, view.month, 1);
    const last = makeDay(view.year, view.month, daysInMonth(view.year, view.month));

    for (const p of people ?? []) {
      if (!p.birthday) continue;
      const day = birthdayInYear(p.birthday, view.year);
      if (day < first || day > last) continue;
      const age = ageOn(p.birthday, day);
      put({
        key: `b-${p.id}`,
        day,
        kind: 'birthday',
        title: fullName(p),
        detail: age !== null && age > 0 ? `Birthday · turning ${age}` : 'Birthday',
        personId: p.id,
      });
    }
    for (const h of listHolidays({ jewish, us }, first, last).days) {
      put({
        key: `h-${h.name}-${h.day}`,
        day: h.day,
        kind: 'holiday',
        title: h.name,
        detail: h.beginsAtSundown ? 'Begins at sundown' : 'Holiday',
      });
    }
    return map;
  }, [people, jewish, us, view]);

  /** The next few birthdays and holidays from today. */
  const upcoming = useMemo(() => {
    const until = addDays(today, 120);
    const list: Entry[] = [];
    for (const p of people ?? []) {
      if (!p.birthday) continue;
      const day = nextBirthday(p.birthday, today);
      if (day > until) continue;
      const age = ageOn(p.birthday, day);
      list.push({
        key: `b-${p.id}`,
        day,
        kind: 'birthday',
        title: fullName(p),
        detail: age !== null && age > 0 ? `Turning ${age}` : 'Birthday',
        personId: p.id,
      });
    }
    for (const h of listHolidays({ jewish, us }, today, until).starts) {
      list.push({
        key: `h-${h.name}-${h.day}`,
        day: h.day,
        kind: 'holiday',
        title: h.name,
        detail: h.beginsAtSundown ? 'Begins at sundown' : 'Holiday',
      });
    }
    return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(0, 12);
  }, [people, jewish, us, today]);

  const shift = (by: number) => {
    const zero = view.month - 1 + by;
    setView({ year: view.year + Math.floor(zero / 12), month: (((zero % 12) + 12) % 12) + 1 });
  };

  const offset = startOf(makeDay(view.year, view.month, 1)).getDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth(view.year, view.month) }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const row = (e: Entry, showDay: boolean) => (
    <Pressable
      key={e.key}
      disabled={!e.personId}
      onPress={() => e.personId && router.push(`/person/${e.personId}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      <Ionicons
        name={e.kind === 'birthday' ? 'gift-outline' : 'star-outline'}
        size={20}
        color={e.kind === 'birthday' ? BIRTHDAY_COLOR : HOLIDAY_COLOR}
      />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 16 }}>{e.title}</Text>
        <Text style={{ color: t.muted, fontSize: 13, marginTop: 1 }}>{e.detail}</Text>
      </View>
      {showDay ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: t.text, fontSize: 14 }}>{prettyDay(e.day)}</Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>{away(today, e.day)}</Text>
        </View>
      ) : null}
    </Pressable>
  );

  const selectedEntries = monthEntries.get(selected) ?? [];

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 30 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
        <Pressable onPress={() => shift(-1)} hitSlop={12}>
          <Ionicons name="chevron-back" size={24} color={t.text} />
        </Pressable>
        <Pressable
          onPress={() => {
            setView({ year: parts(today).year, month: parts(today).month });
            setSelected(today);
          }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>
            {MONTH_NAMES[view.month - 1]} {view.year}
          </Text>
        </Pressable>
        <Pressable onPress={() => shift(1)} hitSlop={12}>
          <Ionicons name="chevron-forward" size={24} color={t.text} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: t.muted, fontSize: 12, paddingVertical: 4 }}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((n, i) => {
          if (n === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 50 }} />;
          const day = makeDay(view.year, view.month, n);
          const entries = monthEntries.get(day) ?? [];
          const isSelected = day === selected;
          return (
            <Pressable
              key={i}
              onPress={() => setSelected(day)}
              style={{ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center' }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSelected ? t.accent : 'transparent',
                  borderWidth: day === today && !isSelected ? 1 : 0,
                  borderColor: t.accent,
                }}>
                <Text style={{ color: isSelected ? '#fff' : t.text, fontSize: 15 }}>{n}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 1 }}>
                {entries.some((e) => e.kind === 'birthday') ? (
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: BIRTHDAY_COLOR }} />
                ) : null}
                {entries.some((e) => e.kind === 'holiday') ? (
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: HOLIDAY_COLOR }} />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', marginTop: 14 }}>{prettyDay(selected)}</Text>
      {selectedEntries.length === 0 ? (
        <Text style={{ color: t.muted, paddingVertical: 8 }}>Nothing on this day.</Text>
      ) : (
        selectedEntries.map((e) => row(e, false))
      )}

      <Text style={{ color: t.text, fontSize: 16, fontWeight: '700', marginTop: 18 }}>Coming up</Text>
      {upcoming.length === 0 ? (
        <Text style={{ color: t.muted, paddingVertical: 8 }}>
          Nothing in the next few months. Add birthdays in the People tab.
        </Text>
      ) : (
        upcoming.map((e) => row(e, true))
      )}
    </ScrollView>
  );
}
