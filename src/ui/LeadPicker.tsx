import { useState } from 'react';
import { View } from 'react-native';
import { LEAD_DAYS, type LeadUnit, leadLabel } from '../domain/text';
import { Chip, IconButton, Input, Segmented, styles, useTheme } from './kit';

export const MAX_LEAD = 365;

/** The days a typed amount and unit come to, or null when that is not a usable lead time. */
export function readLead(text: string, unit: LeadUnit): number | null {
  if (!/^\d{1,3}$/.test(text)) return null;
  const days = Number(text) * LEAD_DAYS[unit];
  return days <= MAX_LEAD ? days : null;
}

/** How long before: a number box and a choice of days, weeks or months. A number that cannot be used is red. */
export function LeadFields(props: { text: string; unit: LeadUnit; onText: (text: string) => void; onUnit: (unit: LeadUnit) => void; onBlur?: () => void; onSubmit?: () => void }) {
  const t = useTheme();
  const bad = props.text !== '' && readLead(props.text, props.unit) === null;
  const one = props.text === '1';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
      <Input
        value={props.text}
        onChangeText={(text) => props.onText(text.replace(/\D/g, '').slice(0, 3))}
        onBlur={props.onBlur}
        onSubmitEditing={props.onSubmit}
        keyboardType="number-pad"
        maxLength={3}
        selectTextOnFocus
        accessibilityLabel="How many"
        style={{ width: 62, textAlign: 'center', color: bad ? t.danger : undefined }}
      />
      <View style={{ flex: 1 }}>
        <Segmented<LeadUnit>
          value={props.unit}
          onChange={props.onUnit}
          options={[
            { value: 'days', label: one ? 'Day' : 'Days' },
            { value: 'weeks', label: one ? 'Week' : 'Weeks' },
            { value: 'months', label: one ? 'Month' : 'Months' },
          ]}
        />
      </View>
    </View>
  );
}

const USUAL = [0, 1, 7];

/**
 * When to alert, as chips: the usual choices plus any others that have been
 * added. Another is added with the number box and unit choice at the end.
 */
export function Leads(props: { value: number[]; onChange: (value: number[]) => void }) {
  const [text, setText] = useState('');
  const [unit, setUnit] = useState<LeadUnit>('days');
  const all = [...new Set([...USUAL, ...props.value])].sort((a, b) => a - b);
  const toggle = (days: number) =>
    props.onChange(props.value.includes(days) ? props.value.filter((d) => d !== days) : [...props.value, days].sort((a, b) => a - b));
  const days = readLead(text, unit);
  const usable = days !== null && !props.value.includes(days);
  const add = () => {
    if (!usable) return;
    setText('');
    props.onChange([...props.value, days].sort((a, b) => a - b));
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.wrap}>
        {all.map((d) => (
          <Chip key={d} label={leadLabel(d)} selected={props.value.includes(d)} onPress={() => toggle(d)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <LeadFields text={text} unit={unit} onText={setText} onUnit={setUnit} onSubmit={add} />
        <IconButton icon="plus" label="Add this alert" disabled={!usable} onPress={add} />
      </View>
    </View>
  );
}
