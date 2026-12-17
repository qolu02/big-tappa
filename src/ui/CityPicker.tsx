import { useMemo, useState } from 'react';
import { FlatList, Modal, View } from 'react-native';
import { Pressable } from './Press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { City } from '../db/repo';
import { Grain, Header, Icon, Input, Txt, useTheme } from './kit';

type CityRow = [name: string, region: string, lat: number, lon: number];

let cache: CityRow[] | null = null;
/** The bundled city list (GeoNames), loaded the first time the picker opens. Largest cities first. */
function cities(): CityRow[] {
  if (!cache) cache = require('../../assets/data/cities.json') as CityRow[];
  return cache;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function search(query: string, list: CityRow[], limit = 40): CityRow[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const starts: CityRow[] = [];
  const contains: CityRow[] = [];
  for (const c of list) {
    const name = fold(c[0]);
    if (name.startsWith(q)) starts.push(c);
    else if (contains.length < limit && name.includes(q)) contains.push(c);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/** Search-as-you-type city chooser. Works with no network: the list ships inside the app. */
export function CityPicker(props: { visible: boolean; onClose: () => void; onPick: (city: City) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const results = useMemo(() => (props.visible ? search(query, cities()) : []), [query, props.visible]);

  return (
    <Modal visible={props.visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Header title="City" onBack={props.onClose} />
        <View style={{ padding: 14 }}>
          <Input value={query} onChangeText={setQuery} placeholder="Search" autoFocus />
        </View>
        <FlatList
          data={results}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(c) => `${c[0]}|${c[1]}|${c[2]}|${c[3]}`}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 20 }}
          ListEmptyComponent={
            <Txt color={t.muted} style={{ marginTop: 12 }}>
              {query.trim().length < 2 ? '' : 'No city found.'}
            </Txt>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                props.onPick({ name: item[0], region: item[1], lat: item[2], lon: item[3] });
                setQuery('');
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
              <Icon name="pin" size={17} color={t.accent} />
              <Txt w="medium" size={16}>
                {item[0]} <Txt color={t.muted}>{item[1]}</Txt>
              </Txt>
            </Pressable>
          )}
        />
        <Grain />
      </View>
    </Modal>
  );
}
