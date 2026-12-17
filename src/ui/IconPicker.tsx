import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Pressable } from './Press';
import { ICON_GROUPS, type IconName } from './icons';
import { Icon, Sheet, Txt, cut, pop, radius, useTheme } from './kit';

const TILE = 46;

/** A sheet of icons to choose one from. Tapping the chosen one again clears it. */
export function IconPicker(props: {
  visible: boolean;
  title: string;
  value: IconName | null;
  onPick: (icon: IconName | null) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const screen = useWindowDimensions();
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title={props.title}>
      <ScrollView style={{ maxHeight: screen.height * 0.5 }} contentContainerStyle={{ paddingBottom: 8 }}>
        {ICON_GROUPS.map((group, g) => (
          <View key={group.title}>
            <Txt w="semibold" size={12.5} color={t.muted} style={{ marginTop: g ? 16 : 0, marginBottom: 8 }}>
              {group.title}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {group.icons.map((name) => {
          const on = name === props.value;
          return (
            <Pressable
              // Remounted when chosen: a shadow swapped on a view already on screen is drawn square on Android.
              key={on ? `${name}-on` : name}
              onPress={() => {
                props.onPick(on ? null : name);
                props.onClose();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={name}
              style={[
                { width: TILE, height: TILE, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
                on ? [{ backgroundColor: t.accent }, pop(t)] : [{ backgroundColor: t.sunk }, cut(t)],
              ]}>
              <Icon name={name} size={22} color={on ? t.onAccent : t.ink} />
            </Pressable>
          );
        })}
            </View>
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}
