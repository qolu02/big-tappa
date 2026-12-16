import Constants from 'expo-constants';
import { Card, Section, Txt, useTheme } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';

const CREDITS = [
  'Cities: GeoNames, CC BY 4.0',
  'Jewish holidays: Hebcal',
  'US holidays: date-holidays',
  'Typeface: Archivo, SIL Open Font License',
  'Icons: Lucide, ISC License',
];

export default function AboutScreen() {
  const t = useTheme();
  return (
    <PrefScreen title="About">
      <Card>
        <Txt w="bold" size={20}>
          Habbit {Constants.expoConfig?.version ?? ''}
        </Txt>
        <Txt size={14.5} color={t.muted} style={{ marginTop: 6, lineHeight: 21 }}>
          Works offline. Habbit never connects to the internet.
        </Txt>
      </Card>
      <Section>
        {CREDITS.map((line) => (
          <Txt key={line} size={13.5} color={t.muted} style={{ lineHeight: 22 }}>
            {line}
          </Txt>
        ))}
      </Section>
    </PrefScreen>
  );
}
