import { View } from 'react-native';
import { requestAlerts } from '../alerts/sync';
import type { ClockMode } from '../domain/clock';
import type { DurationUnit } from '../domain/days';
import { Divider, Label, Line, Segmented, Stepper } from './kit';
import { dialog } from './dialog';
import { Leads } from './LeadPicker';

/** The parts of a clock the user chooses. Where the clock is in its cycle is kept elsewhere. */
export interface ClockChoices {
  amount: number;
  unit: DurationUnit;
  mode: ClockMode;
  /** False: follow the default alert from Settings. */
  alertCustom: boolean;
  /** With alertCustom: days before the period ends to alert. Empty: no alerts for this check. */
  alertLeads: number[];
}

export const DEFAULT_CLOCK_CHOICES: ClockChoices = {
  amount: 2,
  unit: 'weeks',
  mode: 'stayGray',
  alertCustom: false,
  alertLeads: [],
};

/** The controls for a clock's choices. Used on the person screen and on the clock's own screen. */
export function ClockConfig(props: { value: ClockChoices; onChange: (value: ClockChoices) => void }) {
  const v = props.value;
  const set = (patch: Partial<ClockChoices>) => props.onChange({ ...v, ...patch });

  /** "Default" follows Settings; a check's own alerts start as one, on the day. */
  const setOwn = async (own: boolean) => {
    if (own && !(await requestAlerts())) {
      dialog('Notifications are off', 'Allow notifications for Big Tappa in your phone settings to get alerts.');
      return;
    }
    set({ alertCustom: own, alertLeads: own && v.alertLeads.length === 0 ? [0] : v.alertLeads });
  };
  const own = v.alertCustom;

  return (
    <View style={{ gap: 12 }}>
      <View>
        <Label first>Period</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Stepper value={v.amount} min={1} max={99} onChange={(amount) => set({ amount })} width={44} label="How many" />
        <View style={{ flex: 1 }}>
          <Segmented<DurationUnit>
            value={v.unit}
            onChange={(unit) => set({ unit })}
            options={[
              { value: 'days', label: v.amount === 1 ? 'Day' : 'Days' },
              { value: 'weeks', label: v.amount === 1 ? 'Week' : 'Weeks' },
              { value: 'months', label: v.amount === 1 ? 'Month' : 'Months' },
            ]}
          />
        </View>
      </View>
      </View>

      <View>
        <Label first>On done</Label>
        <Segmented<ClockMode>
          value={v.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'stayGray', label: 'Wait for period' },
            { value: 'instantReset', label: 'Restart period' },
          ]}
        />
      </View>

      <Divider />

      <Line title="Alert">
        <View style={{ width: 196 }}>
          <Segmented<'default' | 'own'>
            value={own ? 'own' : 'default'}
            onChange={(which) => setOwn(which === 'own')}
            options={[
              { value: 'default', label: 'Default' },
              { value: 'own', label: 'Custom' },
            ]}
          />
        </View>
      </Line>
      {own ? (
        <Leads value={v.alertLeads} onChange={(alertLeads) => set({ alertLeads })} />
      ) : null}
    </View>
  );
}
