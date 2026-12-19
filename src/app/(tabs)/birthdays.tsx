import type { Href } from 'expo-router';
import { open } from '../../ui/nav';
import { memo, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Pressable } from '../../ui/Press';
import { useSQLiteContext } from 'expo-sqlite';
import { fullName, listPeople } from '../../db/repo';
import { useQuery } from '../../db/store';
import { saveSetting, useSettings } from '../../ui/useSettings';
import { ageOn, birthdayInYear, nextBirthday } from '../../domain/birthdays';
import { type Day, addDays, daysInMonth, diffDays, makeDay, parts, startOf, toDay } from '../../domain/days';
import { listHolidays } from '../../domain/holidays';
import { type Occasion, placeOccasions, progressOf } from '../../domain/occasions';
import { listOccasions } from '../../db/occasions';
import { Button, Card, FILTER, FilterBar, Header, Icon, IconButton, Screen, Txt, cut, pop, radius, useTheme } from '../../ui/kit';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Entry {
  key: string;
  day: Day;
  kind: 'birthday' | 'holiday';
  title: string;
  detail: string;
  personId?: string;
  /** A holiday as a whole, by its name and start day: what an occasion belongs to. */
  holiday?: { name: string; day: Day };
}

const away = (today: Day, day: Day) => {
  const n = diffDays(today, day);
  // A holiday of several days that has begun.
  if (n < 0) return 'Now';
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
};

/** A date as a small tear-off stub: month on top, day number below. */
function Stub(props: { day: Day; kind: Entry['kind'] }) {
  const t = useTheme();
  const p = parts(props.day);
  const birthday = props.kind === 'birthday';
  const ink = birthday ? t.onAccent : t.ink;
  return (
    <View
      style={[
        { width: 50, height: 58, paddingTop: 3, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
        birthday ? [{ backgroundColor: t.accent }, pop(t)] : [{ backgroundColor: t.sunk }, cut(t)],
      ]}>
      <Txt w="semibold" size={10.5} color={birthday ? ink : t.counter} style={{ letterSpacing: 0.8 }}>
        {MONTH_NAMES[p.month - 1].slice(0, 3).toUpperCase()}
      </Txt>
      <Txt w="bold" size={21} color={ink} style={{ marginTop: -1 }}>
        {p.day}
      </Txt>
    </View>
  );
}

/** One row of the upcoming list, ready to draw. */
interface Row {
  key: string;
  day: Day;
  kind: Entry['kind'];
  title: string;
  detail: string;
  /** How far off it is; empty for a row with no day to count to. */
  side: string;
  soon: boolean;
  /** Where a press goes; null for a row that does nothing. */
  to: Href | null;
}

/**
 * The next few birthdays and holidays, with the occasions under way. They stay as drawn while the month is
 * turned or a day is chosen: only a change to the list itself redraws them.
 */
const Upcoming = memo(function Upcoming(props: { rows: Row[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10, marginTop: 20 }}>
      {props.rows.map((r) => (
        <Pressable
          key={r.key}
          disabled={!r.to}
          onPress={() => r.to && open(r.to)}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.large, padding: 8, paddingRight: 14, backgroundColor: t.raised }, pop(t)]}>
          <Stub day={r.day} kind={r.kind} />
          <View style={{ flex: 1 }}>
            <Txt w="semibold" size={16} numberOfLines={1}>
              {r.title}
            </Txt>
            <Txt size={13} color={t.muted} style={{ marginTop: 2 }}>
              {r.detail}
            </Txt>
          </View>
          {r.side ? (
            <Txt w="medium" size={13} color={r.soon ? t.ink : t.muted}>
              {r.side}
            </Txt>
          ) : null}
        </Pressable>
      ))}
      <Button label="Start an occasion" icon="plus" onPress={() => open('/occasion/new')} />
    </View>
  );
});

/** How many birthdays and holidays the upcoming list shows. */
const UPCOMING = 12;
/** The longest holiday, eve included: how far back to look for one still under way. */
const LONGEST_HOLIDAY = 9;

const CELL = 48;

export default function BirthdaysScreen() {
  const t = useTheme();
  const people = useQuery(listPeople);
  const occasions = useQuery(listOccasions);
  const settings = useSettings();
  const today = toDay(new Date());
  const [view, setView] = useState(() => ({ year: parts(today).year, month: parts(today).month }));
  const [selected, setSelected] = useState<Day>(today);

  const sets = settings?.holidaySets;
  const jewish = sets?.jewish ?? false;
  const us = sets?.us ?? false;
  const db = useSQLiteContext();
  const showBirthdays = settings?.calendar.birthdays ?? true;
  const showHolidays = settings?.calendar.holidays ?? true;
  const setShown = (patch: Partial<{ birthdays: boolean; holidays: boolean }>) =>
    void saveSetting(db, 'calendar', { birthdays: showBirthdays, holidays: showHolidays, ...patch });

  /** Everything falling in the month on screen, by day. */
  const monthEntries = useMemo(() => {
    const map = new Map<Day, Entry[]>();
    const put = (e: Entry) => map.set(e.day, [...(map.get(e.day) ?? []), e]);
    const first = makeDay(view.year, view.month, 1);
    const last = makeDay(view.year, view.month, daysInMonth(view.year, view.month));

    for (const p of showBirthdays ? (people ?? []) : []) {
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
    for (const h of (showHolidays ? listHolidays({ jewish, us }, first, last).days : [])) {
      put({
        key: `h-${h.name}-${h.day}`,
        day: h.day,
        kind: 'holiday',
        title: h.name,
        detail: h.beginsAtSundown ? 'Begins at sundown' : 'Holiday',
      });
    }
    return map;
  }, [people, jewish, us, view, showBirthdays, showHolidays]);

  /** The next few birthdays and holidays from today. */
  const upcoming = useMemo(() => {
    const until = addDays(today, 120);
    const list: Entry[] = [];
    for (const p of showBirthdays ? (people ?? []) : []) {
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
    // A holiday of several days keeps its place until its last day, so its occasion can be started on any of them.
    for (const h of (showHolidays ? listHolidays({ jewish, us }, addDays(today, -LONGEST_HOLIDAY), until).starts : [])) {
      if (h.lastDay < today) continue;
      list.push({
        key: `h-${h.name}-${h.day}`,
        day: h.day,
        kind: 'holiday',
        title: h.name,
        detail: h.day < today ? 'Holiday' : h.beginsAtSundown ? 'Begins at sundown' : 'Holiday',
        holiday: { name: h.name, day: h.day },
      });
    }
    return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }, [people, jewish, us, today, showBirthdays, showHolidays]);

  /** The upcoming list as drawn: occasions under way ride on their holiday, or get a row of their own. */
  const rows = useMemo(() => {
    const placed = placeOccasions(upcoming, occasions ?? [], UPCOMING);
    const own = (o: Occasion, key: string): Row => {
      const day = o.holidayDay ?? o.startedDay;
      return {
        key,
        day,
        kind: 'holiday',
        title: o.holidayName ?? 'Occasion',
        detail: progressOf(o).label,
        side: o.holidayDay && day >= today ? away(today, day) : '',
        soon: true,
        to: `/occasion/${o.id}`,
      };
    };
    return [
      ...placed.pinned.map((o) => own(o, `o-${o.id}`)),
      ...placed.rows.map(({ entry: e, occasion }): Row => ({
        key: e.key,
        day: e.day,
        kind: e.kind,
        title: e.title,
        detail: occasion ? progressOf(occasion).label : e.detail,
        side: away(today, e.day),
        soon: diffDays(today, e.day) <= 7,
        to: e.personId
          ? `/profile/${e.personId}`
          : occasion
            ? `/occasion/${occasion.id}`
            : e.holiday
              ? { pathname: '/occasion/new', params: { holiday: e.holiday.name, day: e.holiday.day } }
              : null,
      })),
      ...placed.loose.map((o) => own(o, `o-${o.id}`)),
    ];
  }, [upcoming, occasions, today]);

  const shift = (by: number) => {
    const zero = view.month - 1 + by;
    setView({ year: view.year + Math.floor(zero / 12), month: (((zero % 12) + 12) % 12) + 1 });
  };

  const goToday = () => {
    setView({ year: parts(today).year, month: parts(today).month });
    setSelected(today);
  };

  // Always six weeks, starting on the Sunday on or before the 1st, so the page below never shifts and the
  // grid is always full: the days that spill in from the months either side are shown faintly.
  const first = makeDay(view.year, view.month, 1);
  const gridStart = addDays(first, -startOf(first).getDay());
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)));

  const selectedEntries = monthEntries.get(selected) ?? [];
  const selectedParts = parts(selected);
  const onThisMonth = view.year === parts(today).year && view.month === parts(today).month;

  return (
    <Screen>
      <Header
        title="Birthdays"
        right={
          !onThisMonth || selected !== today ? (
            <Pressable onPress={goToday} hitSlop={8} style={[{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.medium, backgroundColor: t.raised }, pop(t)]}>
              <Txt w="semibold" size={13.5}>
                Today
              </Txt>
            </Pressable>
          ) : null
        }
      />
      <FilterBar>
        <IconButton icon="cake" label="Birthdays" size={FILTER} on={showBirthdays} onPress={() => setShown({ birthdays: !showBirthdays })} />
        <IconButton icon="holiday" label="Holidays" size={FILTER} on={showHolidays} onPress={() => setShown({ holidays: !showHolidays })} />
      </FilterBar>
      <ScrollView contentContainerStyle={{ padding: 14, paddingTop: 10, paddingBottom: 30 }}>
        <Card pad={12}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <IconButton icon="back" label="Previous month" size={36} onPress={() => shift(-1)} />
            <Txt w="bold" size={19}>
              {MONTH_NAMES[view.month - 1]} <Txt w="medium" size={19} color={t.muted}>{view.year}</Txt>
            </Txt>
            <IconButton icon="forward" label="Next month" size={36} onPress={() => shift(1)} />
          </View>

          <View style={{ flexDirection: 'row' }}>
            {WEEKDAYS.map((d, i) => (
              <Txt key={i} w="semibold" size={11.5} color={t.muted} style={{ flex: 1, textAlign: 'center', paddingVertical: 6 }}>
                {d}
              </Txt>
            ))}
          </View>
          {/* The month is a well cut into the card, ruled into weeks. The chosen day is a raised accent tile,
              today is outlined, and anything on a day shows as a short dash under its number. */}
          <View style={[{ borderRadius: radius.medium, backgroundColor: t.sunk, paddingHorizontal: 4, overflow: 'hidden' }, cut(t)]}>
            {weeks.map((week, w) => (
              <View key={week[0]} style={{ flexDirection: 'row', borderTopWidth: w ? 1 : 0, borderTopColor: t.faint }}>
                {week.map((day) => {
                  const n = parts(day).day;
                  if (parts(day).month !== view.month) {
                    return (
                      <View key={day} style={{ flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt w="medium" size={14} color={t.faint}>
                          {n}
                        </Txt>
                      </View>
                    );
                  }
                  const entries = monthEntries.get(day) ?? [];
                  const birthday = entries.some((e) => e.kind === 'birthday');
                  const holiday = entries.some((e) => e.kind === 'holiday');
                  const isSelected = day === selected;
                  const isToday = day === today;
                  return (
                    <Pressable
                      // Remounted when chosen: adding a shadow to a view that had none is drawn square on Android.
                      key={isSelected ? `${day}-on` : day}
                      quiet={isSelected}
                      onPress={() => setSelected(day)}
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${MONTH_NAMES[view.month - 1]} ${n}${entries.length ? `, ${entries.map((e) => e.title).join(', ')}` : ''}`}
                      style={{ flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center' }}>
                      <View
                        style={[
                          { width: 40, height: 40, borderRadius: radius.small, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
                          isToday && { borderColor: t.accent },
                          isSelected && [{ backgroundColor: t.accent, borderColor: t.accent }, pop(t)],
                        ]}>
                        <Txt w={isToday || isSelected ? 'bold' : 'medium'} size={14.5} color={isSelected ? t.onAccent : t.ink} style={{ marginBottom: birthday || holiday ? 5 : 0 }}>
                          {n}
                        </Txt>
                        <View style={{ position: 'absolute', bottom: 4, flexDirection: 'row', gap: 3 }}>
                          {birthday ? <View style={{ width: holiday ? 9 : 13, height: 3, borderRadius: 1.5, backgroundColor: isSelected ? t.onAccent : t.accent }} /> : null}
                          {holiday ? <View style={{ width: birthday ? 9 : 13, height: 3, borderRadius: 1.5, backgroundColor: t.counter }} /> : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Txt w="bold" size={16}>
            {WEEKDAY_NAMES[startOf(selected).getDay()]}, {MONTH_NAMES[selectedParts.month - 1]} {selectedParts.day}
          </Txt>
          {selectedEntries.map((e) => (
              <Pressable
                key={e.key}
                disabled={!e.personId}
                onPress={() => e.personId && open(`/profile/${e.personId}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <Icon name={e.kind === 'birthday' ? 'cake' : 'holiday'} size={18} color={e.kind === 'birthday' ? t.accent : t.counter} />
                <View style={{ flex: 1 }}>
                  <Txt w="medium" size={15.5}>
                    {e.title}
                  </Txt>
                  <Txt size={13} color={t.muted}>
                    {e.detail}
                  </Txt>
                </View>
                {e.personId ? <Icon name="forward" size={18} color={t.muted} /> : null}
              </Pressable>
          ))}
        </Card>

        <Upcoming rows={rows} />
      </ScrollView>
    </Screen>
  );
}
