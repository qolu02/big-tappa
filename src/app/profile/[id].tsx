import { router, useLocalSearchParams } from 'expo-router';
import { back, open } from '../../ui/nav';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Pressable } from '../../ui/Press';
import { deleteClock, fullName, getClock, getFieldValues, getPerson, listFields, listGroups, saveClock } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { ageOn, nextBirthday } from '../../domain/birthdays';
import { dueDay, fractionRemaining, nextStart, stateOf, timeLabel } from '../../domain/clock';
import { parts, toDay } from '../../domain/days';
import { ordinal } from '../../domain/text';
import { type ClockChoices, ClockConfig } from '../../ui/ClockConfig';
import { ClockRing } from '../../ui/ClockRing';
import { canStillUndo, useCheckTap } from '../../ui/useCheckTap';
import { dialog } from '../../ui/dialog';
import { type IconName, PREFAB_ICONS, readIcon } from '../../ui/icons';
import { Avatar, Button, Card, Divider, Header, Icon, IconButton, Screen, Txt, cut, radius, useTheme } from '../../ui/kit';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UNITS = { days: 'day', weeks: 'week', months: 'month' } as const;

/** One thing known about the person: an icon, what it is, and what was written. */
function Fact(props: { icon?: IconName; name: string; children: string }) {
  const t = useTheme();
  // Nothing written, nothing shown.
  if (!props.children.trim()) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 9 }}>
      <View style={{ width: 20, alignItems: 'center', paddingTop: 2 }}>{props.icon ? <Icon name={props.icon} size={16} color={t.accentInk} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Txt w="semibold" size={12.5} color={t.muted}>
          {props.name}
        </Txt>
        <Txt size={15.5}>{props.children.trim()}</Txt>
      </View>
    </View>
  );
}

/**
 * A person, to read: the same things as the form, none of them editable here.
 * Their check, when they have one, sits on top: tap the ring to check, and the
 * gear opens its settings. Without one, their picture sits there. The pencil
 * under that card opens the form.
 */
export default function Profile() {
  const t = useTheme();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useQuery((d) => getPerson(d, id), [id]);
  const stored = useQuery((d) => getClock(d, id), [id]);
  const values = useQuery((d) => getFieldValues(d, id), [id]);
  const fields = useQuery(listFields);
  const groups = useQuery(listGroups);
  const [settingUp, setSettingUp] = useState(false);
  const { tap, isHeld, current, undoLast } = useCheckTap();
  const now = new Date();

  // Deleted from the form: there is nothing left to show here.
  useEffect(() => {
    if (person === null) router.back();
  }, [person]);

  if (!person || stored === undefined) return <Screen>{null}</Screen>;
  const row = stored ? current(stored) : stored;

  const save = async (c: ClockChoices) => {
    // From the loop as stored, not as shown: a restart still being held is not saved by a change of settings,
    // so it can still be undone.
    if (!stored) return;
    await saveClock(
      db,
      id,
      {
        ...stored.clock,
        duration: { amount: c.amount, unit: c.unit },
        mode: c.mode,
        // A check that restarts at once has no resting state to be in.
        satisfiedOn: c.mode === 'instantReset' ? null : stored.clock.satisfiedOn,
      },
      c,
    );
    changed();
  };

  const remove = () =>
    dialog('Remove this loop?', `${fullName(person)} stays in People.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteClock(db, id);
          setSettingUp(false);
          changed();
        },
      },
    ]);

  const state = row ? stateOf(row.clock, now) : null;
  const facts = (fields ?? []).filter((f) => f.enabled && f.prefabKey !== 'location');
  const showLocation = (fields ?? []).some((f) => f.enabled && f.prefabKey === 'location');
  const mine = (groups ?? []).filter((g) => person.groupIds.includes(g.id));
  const b = person.birthday;
  const turning = b ? ageOn(b, nextBirthday(b, toDay(now))) : null;

  let headline = '';
  let detail = '';
  if (row && state) {
    const { amount, unit } = row.clock.duration;
    const every = amount === 1 ? `Every ${UNITS[unit]}` : `Every ${amount} ${UNITS[unit]}s`;
    // Counting: the last day of the period. Done: the day the next one starts.
    const end = parts(state === 'satisfied' ? nextStart(row.clock) : dueDay(row.clock));
    const date = `${MONTHS[end.month - 1]} ${end.day}`;
    const label = timeLabel(row.clock, now);
    headline = state === 'satisfied' ? 'Done' : state === 'overdue' ? `${label.replace('+', '')} past` : `${label} left`;
    detail = state === 'satisfied' ? `${every} · restarts ${date}` : state === 'overdue' ? every : `${every} · until ${date}`;
  }

  return (
    <Screen>
      <Header
        title={fullName(person)}
        onBack={() => back()}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
        {row && state ? (
          <Card style={{ paddingVertical: 20 }}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Pressable
                onPress={() => tap(row)}
                accessibilityRole="button"
                accessibilityLabel="Check">
                <ClockRing
                  size={148}
                  state={state}
                  fraction={fractionRemaining(row.clock, now)}
                  photoUri={row.photoUri}
                  firstName={row.firstName}
                  lastName={row.lastName}
                  color={row.avatarColor}
                  icon={row.avatarIcon}
                  seed={id}
                  hold={isHeld(id)}
                />
              </Pressable>
              <Txt w="bold" size={22} color={state === 'overdue' ? t.danger : t.ink} style={{ marginTop: 8 }}>
                {headline}
              </Txt>
              <Txt size={14} color={t.muted}>
                {detail}
              </Txt>
              {/* The last restart can still be taken back here for a minute. */}
              {canStillUndo(row, Date.now()) && !isHeld(id) ? <Button label="Undo" icon="undo" onPress={() => undoLast(row)} style={{ marginTop: 10 }} /> : null}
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
                <Button label="Remove loop" icon="trash" kind="danger" onPress={remove} />
              </View>
            ) : null}
          </Card>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
            <Avatar photoUri={person.photoUri} firstName={person.firstName} lastName={person.lastName} size={96} color={person.avatarColor} icon={person.avatarIcon} seed={id} shaded />
          </Card>
        )}

        {mine.length > 0 ? (
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {mine.map((g) => (
                <View key={g.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.small, backgroundColor: t.sunk }, cut(t)]}>
                  <Icon name="tags" size={14} color={t.muted} />
                  <Txt w="medium" size={13} color={t.muted}>
                    {g.name}
                  </Txt>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        <Card style={{ minHeight: 54, paddingVertical: 9, paddingRight: 46 }}>
          <View style={{ position: 'absolute', top: 8, right: 8 }}>
            <IconButton icon="pencil" label="Edit" size={38} onPress={() => open(`/person/${id}`)} />
          </View>
          <Fact icon="cake" name="Birthday">
            {b ? `${MONTHS[b.month - 1]} ${ordinal(b.day)}${b.year ? `, ${b.year}` : ''}${turning !== null && turning > 0 ? ` · turning ${turning}` : ''}` : ''}
          </Fact>
          {showLocation ? (
            <Fact icon="pin" name="Location">
              {person.city ? `${person.city.name}, ${person.city.region}` : ''}
            </Fact>
          ) : null}
          {facts.map((f) => (
            <Fact key={f.id} icon={(f.prefabKey ? PREFAB_ICONS[f.prefabKey] : readIcon(f.icon)) ?? undefined} name={f.label}>
              {values?.[f.id] ?? ''}
            </Fact>
          ))}
          <Fact name="Notes">{person.notes}</Fact>
        </Card>
      </ScrollView>
    </Screen>
  );
}
