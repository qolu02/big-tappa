import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { Button, Card, Section, Txt, useTheme } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';

/** Where the code is published. Opening it hands the address to the phone's browser; the app itself stays offline. */
const SOURCE = 'https://github.com/qolu02/big-tappa';

const CREDITS = [
  'Cities: GeoNames, CC BY 4.0',
  'Typefaces: Archivo and IBM Plex, SIL Open Font License',
  'Icons: Lucide, ISC License',
];

export default function AboutScreen() {
  const t = useTheme();
  return (
    <PrefScreen title="About">
      <Card>
        <Txt w="bold" size={20}>
          Big Tappa {Constants.expoConfig?.version ?? ''}
        </Txt>
        <Txt size={14.5} color={t.muted} style={{ marginTop: 6, lineHeight: 21 }}>
          Works offline. Big Tappa never connects to the internet.
        </Txt>
        <Txt size={14.5} color={t.muted} style={{ marginTop: 6 }}>
          MIT License
        </Txt>
      </Card>
      <Button label="Source code" icon="external" onPress={() => Linking.openURL(SOURCE)} style={{ marginTop: 14 }} />
      <Button label="Licenses" onPress={() => router.push('/prefs/licenses')} style={{ marginTop: 10 }} />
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
