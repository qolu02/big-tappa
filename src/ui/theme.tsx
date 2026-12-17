import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_400Regular_Italic } from '@expo-google-fonts/ibm-plex-sans/400Regular_Italic';
import { useFonts } from 'expo-font';
import { useSQLiteContext } from 'expo-sqlite';
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { getSettings, setSetting } from '../db/repo';
import { changed, useQuery } from '../db/store';
import { DEFAULT_THEME, type Palette, type ThemeChoice, derive, toHex } from '../domain/theme';

/** The app's typeface, Archivo, by weight. The font files ship inside the app. */
export const font = {
  /** Plain running text and typed text: a quieter, more upright sans than the one used for everything with weight. */
  regular: 'IBMPlexSans_400Regular',
  italic: 'IBMPlexSans_400Regular_Italic',
  /** For values that are read digit by digit, such as a color code. */
  mono: 'IBMPlexMono_500Medium',
  /** Hint text in an empty box: the text face, slanted. */
  hint: 'IBMPlexSans_400Regular_Italic',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
} as const;

interface ThemeControl {
  choice: ThemeChoice;
  /** Show a theme straight away without storing it, e.g. while a dial is being dragged. */
  preview: (choice: ThemeChoice) => void;
  /** Show a theme and store it. */
  commit: (choice: ThemeChoice) => void;
}

const PaletteContext = createContext<Palette>(derive(DEFAULT_THEME));
const ControlContext = createContext<ThemeControl>({ choice: DEFAULT_THEME, preview: () => {}, commit: () => {} });

export const useTheme = () => useContext(PaletteContext);
export const useThemeControl = () => useContext(ControlContext);

/** Loads the fonts and the stored theme, then provides both to the app. */
export function ThemeProvider(props: { children: ReactNode }) {
  const db = useSQLiteContext();
  const settings = useQuery(getSettings);
  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_400Regular_Italic,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    IBMPlexMono_500Medium,
  });
  const [live, setLive] = useState<ThemeChoice | null>(null);

  // Once the stored theme changes (a commit landing, or a backup being restored), it is the truth again.
  const storedKey = JSON.stringify(settings?.theme);
  useEffect(() => setLive(null), [storedKey]);

  // The same stored theme is the same object from one read of the settings to the next, so the palette, and
  // with it every screen that draws from it, is only remade when a color really changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stored = useMemo(() => settings?.theme, [storedKey]);
  const choice = live ?? stored ?? DEFAULT_THEME;
  const palette = useMemo(() => derive(choice), [choice]);

  const commit = useCallback(
    (next: ThemeChoice) => {
      setLive(next);
      setSetting(db, 'theme', next).then(changed);
    },
    [db],
  );
  const control = useMemo(() => ({ choice, preview: setLive, commit }), [choice, commit]);

  if (!settings || !fontsLoaded) {
    // Hold a plain sheet of the default ground until the real theme is known.
    return <View style={{ flex: 1, backgroundColor: toHex(DEFAULT_THEME.ground) }} />;
  }
  return (
    <ControlContext.Provider value={control}>
      <PaletteContext.Provider value={palette}>{props.children}</PaletteContext.Provider>
    </ControlContext.Provider>
  );
}
