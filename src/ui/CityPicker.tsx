import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import type { City } from '../db/repo';
import { Button, Input, useTheme } from './kit';

type CityRow = [name: string, region: string, lat: number, lon: number];

let cache: CityRow[] | null = null;
/** The bundled city list (GeoNames), loaded the first time the picker opens. Largest cities first. */
function cities(): CityRow[] {
  if (!cache) cache = require('../../assets/data/cities.json') as CityRow[];
  return cache;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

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
  const [query, setQuery] = useState('');
  const results = useMemo(() => (props.visible ? search(query, cities()) : []), [query, props.visible]);

  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg, padding: 16, paddingTop: 48 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Input value={query} onChangeText={setQuery} placeholder="Type a city" autoFocus style={{ flex: 1 }} />
          <Button label="Cancel" onPress={props.onClose} />
        </View>
        <FlatList
          data={results}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(c) => `${c[0]}|${c[1]}|${c[2]}|${c[3]}`}
          ListEmptyComponent={
            <Text style={{ color: t.muted, marginTop: 24 }}>
              {query.trim().length < 2 ? 'Type at least two letters.' : 'No city found.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                props.onPick({ name: item[0], region: item[1], lat: item[2], lon: item[3] });
                setQuery('');
              }}
              style={{ paddingVertical: 12 }}>
              <Text style={{ color: t.text, fontSize: 16 }}>
                {item[0]} <Text style={{ color: t.muted }}>{item[1]}</Text>
              </Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}
