import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../ui/Press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Halftone, Icon, type IconName, radius, useTheme, pop } from '../../ui/kit';

const TABS: Record<string, { title: string; icon: IconName }> = {
  index: { title: 'Loops', icon: 'loop' },
  people: { title: 'People', icon: 'people' },
  tasks: { title: 'Tasks', icon: 'tasks' },
  birthdays: { title: 'Birthdays', icon: 'calendar' },
  settings: { title: 'Settings', icon: 'settings' },
};

const TILE = { width: 48, height: 48 } as const;
const BAR = 66;
const tile = { position: 'absolute', width: TILE.width, height: TILE.height, borderRadius: radius.medium } as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/**
 * The band across the bottom: the same dark strip of paper as the header.
 * Icons only, in the accent color. The current tab's icon sits on a square tile of accent paper.
 */
function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  return (
    <View
      style={[
        { backgroundColor: t.deep, paddingBottom: insets.bottom },
        { boxShadow: [{ offsetX: 0, offsetY: -2, blurRadius: 6, spreadDistance: 0, color: t.shadow }] },
      ]}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, opacity: 0.19 }}>
        <Halftone width={Math.round(screen.width * 0.86)} height={insets.bottom + BAR} color={t.accentInk} corner="bottomLeft" />
      </View>
      <View style={{ flexDirection: 'row', height: BAR, alignItems: 'center' }}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = state.index === i;
          return (
            <Pressable
              key={route.key}
              quiet={on}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={tab.title}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{ flex: 1, height: BAR, alignItems: 'center', justifyContent: 'center' }}>
              {/* The raised tile is mounted fresh each time its tab is chosen: a shadow added to a view that is
                  already on screen is drawn square on Android. */}
              <View style={{ width: TILE.width, height: TILE.height + 2 }}>
                {on ? <View style={[tile, { top: 0, backgroundColor: t.accent }, pop(t)]} /> : null}
                <View style={[tile, { top: 0, alignItems: 'center', justifyContent: 'center' }]}>
                  <Icon name={tab.icon} size={28} color={on ? t.onAccent : t.accentInk} />
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="tasks" />
      <Tabs.Screen name="birthdays" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
