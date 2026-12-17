import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { Pressable } from '../../ui/Press';
import data from '../../../assets/data/licenses.json';
import { Header, Screen, Txt, useTheme } from '../../ui/kit';

type Library = { name: string; license: string; text: number | null };

const LIBRARIES = data.packages as Library[];
const TEXTS = data.texts as string[];

/** Every library inside the app with its license. Made by scripts/build-licenses.mjs. */
export default function LicensesScreen() {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen>
      <Header title="Licenses" onBack={() => router.back()} />
      <FlatList
        data={LIBRARIES}
        extraData={open}
        keyExtractor={(library) => library.name}
        initialNumToRender={24}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 44 }}
        renderItem={({ item }) => {
          const shown = open === item.name && item.text !== null;
          return (
            <Pressable
              onPress={() => setOpen(open === item.name ? null : item.name)}
              disabled={item.text === null}
              accessibilityRole="button"
              accessibilityState={{ expanded: shown }}
              style={{ paddingVertical: 9 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                <Txt w="medium" size={14.5} style={{ flex: 1 }} numberOfLines={1}>
                  {item.name}
                </Txt>
                <Txt size={13} color={t.muted}>
                  {item.license}
                </Txt>
              </View>
              {shown ? (
                <Txt size={12.5} color={t.muted} style={{ marginTop: 8, lineHeight: 18 }}>
                  {TEXTS[item.text as number]}
                </Txt>
              ) : null}
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
