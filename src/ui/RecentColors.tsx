import { View } from 'react-native';
import { RECENT_COLORS } from '../domain/theme';
import { Pressable } from './Press';
import { cut, useTheme } from './kit';
import { useSettings } from './useSettings';

/**
 * A row of the colors lately given to people and tasks, newest first, under the theme's own tones in the
 * person and task forms. A place not yet used is an empty well, and pressing one opens the color picker.
 * Each place keeps room for the outline of the chosen color, so choosing one moves nothing.
 */
export function RecentColors(props: { value: string | null; onPick: (hex: string) => void; onEmpty: () => void }) {
  const t = useTheme();
  const recent = useSettings()?.recentColors ?? [];
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginTop: 2, marginLeft: -4 }}>
      {Array.from({ length: RECENT_COLORS }, (_, at) => {
        const hex: string | undefined = recent[at];
        const on = !!hex && props.value?.toLowerCase() === hex;
        return (
          <Pressable
            key={`${at}-${hex ?? 'empty'}`}
            quiet={on}
            onPress={() => (hex ? props.onPick(hex) : props.onEmpty())}
            accessibilityRole="button"
            accessibilityLabel={hex ? `Recent color ${hex}` : 'Pick any color'}
            accessibilityState={{ selected: on }}
            hitSlop={4}
            style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', borderColor: on ? t.ink : 'transparent' }}>
            <View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: hex ?? t.sunk }, hex ? null : cut(t)]} />
          </Pressable>
        );
      })}
    </View>
  );
}
