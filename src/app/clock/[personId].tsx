import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { requestAlerts } from '../../alerts/sync';
import { type ClockRow, deleteClock, fullName, getClock, saveClock } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { type Clock, type ClockMode, canUndo, dueDay, fractionRemaining, stateOf, timeLabel, undo } from '../../domain/clock';
import type { DurationUnit } from '../../domain/days';
import { ClockRing } from '../../ui/ClockRing';
import { Button, Input, Label, Note, Section, Segmented, styles, useTheme } from '../../ui/kit';

const STATE_TEXT = { counting: 'Counting down', satisfied: 'Checked in', overdue: 'Overdue' } as const;

export default function ClockDetail() {
  const t = useTheme();
  const db = useSQLiteContext();
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const row = useQuery((d) => getClock(d, personId), [personId]);
  const [amountText, setAmountText] = useState('');
  const [leadText, setLeadText] = useState('');
  const now = new Date();

  useEffect(() => {
    if (row) {
      setAmountText(String(row.clock.duration.amount));
      setLeadText(String(row.alertLeadDays));
    }
  }, [row?.clock.duration.amount, row?.alertLeadDays]); // eslint-disable-line react-hooks/exhaustive-deps

  if (row === undefined) return null;
  if (row === null) {
    return (
      <View style={{ padding: 20 }}>
        <Text style={{ color: t.muted }}>This person has no clock.</Text>
      </View>
    );
  }

  const save = async (clock: Clock, alert: Pick<ClockRow, 'alertEnabled' | 'alertLeadDays'> = row) => {
    await saveClock(db, personId, clock, alert);
    changed();
  };

  const setAmount = (text: string) => {
    setAmountText(text);
    const amount = parseInt(text, 10);
    if (amount > 0 && amount <= 999) save({ ...row.clock, duration: { ...row.clock.duration, amount } });
  };

  const setLead = (text: string) => {
    setLeadText(text);
    const days = parseInt(text, 10);
    if (days >= 0 && days <= 365) save(row.clock, { alertEnabled: row.alertEnabled, alertLeadDays: days });
  };

  const setAlert = async (on: boolean) => {
    if (on && !(await requestAlerts())) {
      Alert.alert('Notifications are off', 'Allow notifications for Habbit in your phone settings to get alerts.');
      return;
    }
    save(row.clock, { alertEnabled: on, alertLeadDays: row.alertLeadDays });
  };

  const remove = () =>
    Alert.alert('Remove this clock?', `${fullName(row)} stays in People.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteClock(db, personId);
          changed();
          router.back();
        },
      },
    ]);

  const state = stateOf(row.clock, now);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: fullName(row) }} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <ClockRing
          size={150}
          state={state}
          fraction={fractionRemaining(row.clock, now)}
          photoUri={row.photoUri}
          firstName={row.firstName}
          lastName={row.lastName}
        />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>
          {STATE_TEXT[state]} · {timeLabel(row.clock, now)}
        </Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>Due {dueDay(row.clock)}</Text>
      </View>

      <Section title="Check in every">
        <View style={[styles.row, { justifyContent: 'flex-start' }]}>
          <Input
            value={amountText}
            onChangeText={setAmount}
            keyboardType="number-pad"
            maxLength={3}
            style={{ width: 70, textAlign: 'center' }}
          />
          <Segmented<DurationUnit>
            value={row.clock.duration.unit}
            onChange={(unit) => save({ ...row.clock, duration: { ...row.clock.duration, unit } })}
            options={[
              { value: 'days', label: 'Days' },
              { value: 'weeks', label: 'Weeks' },
              { value: 'months', label: 'Months' },
            ]}
          />
        </View>
      </Section>

      <Section title="After I check in">
        <Segmented<ClockMode>
          value={row.clock.mode}
          onChange={(mode) => save({ ...row.clock, mode, satisfiedOn: mode === 'instantReset' ? null : row.clock.satisfiedOn })}
          options={[
            { value: 'stayGray', label: 'Stay gray until the cycle ends' },
            { value: 'instantReset', label: 'Restart right away' },
          ]}
        />
        <Note>
          {row.clock.mode === 'stayGray'
            ? 'The clock turns gray and moves to the bottom of the list, then starts again when this cycle ends.'
            : 'The clock starts a fresh countdown the moment you tap it.'}
        </Note>
      </Section>

      <Section title="Alert">
        <View style={styles.row}>
          <Text style={{ color: t.text, fontSize: 15, flex: 1 }}>Remind me when this clock is due</Text>
          <Switch value={row.alertEnabled} onValueChange={setAlert} />
        </View>
        {row.alertEnabled ? (
          <>
            <Label>Days before the due day (0 means on the day)</Label>
            <Input
              value={leadText}
              onChangeText={setLead}
              keyboardType="number-pad"
              maxLength={3}
              style={{ width: 70, textAlign: 'center' }}
            />
          </>
        ) : null}
      </Section>

      <View style={{ gap: 10, marginTop: 26 }}>
        {canUndo(row.clock) ? (
          <Button label="Undo last check-in" icon="arrow-undo" onPress={() => save(undo(row.clock))} />
        ) : null}
        <Button label="Open person" icon="person-outline" onPress={() => router.push(`/person/${personId}`)} />
        <Button label="Remove clock" icon="trash-outline" kind="danger" onPress={remove} />
      </View>
    </ScrollView>
  );
}
