import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  useColorScheme,
  type ViewStyle,
} from 'react-native';

export interface Theme {
  bg: string;
  card: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  danger: string;
  track: string;
}

const light: Theme = {
  bg: '#f6f6f4',
  card: '#ffffff',
  text: '#1c1c1e',
  muted: '#6b6f76',
  border: '#dcdcd8',
  accent: '#2f6f5e',
  danger: '#c0392b',
  track: '#e4e4e0',
};

const dark: Theme = {
  bg: '#121314',
  card: '#1d1f21',
  text: '#f2f2f2',
  muted: '#9a9fa6',
  border: '#33363a',
  accent: '#5fb39b',
  danger: '#e5695b',
  track: '#2c2f33',
};

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Button(props: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  kind?: 'primary' | 'plain' | 'danger';
  style?: ViewStyle;
}) {
  const t = useTheme();
  const kind = props.kind ?? 'plain';
  const color = kind === 'primary' ? '#ffffff' : kind === 'danger' ? t.danger : t.accent;
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: kind === 'primary' ? t.accent : t.card, borderColor: t.border, opacity: pressed ? 0.7 : 1 },
        props.style,
      ]}>
      {props.icon ? <Ionicons name={props.icon} size={18} color={color} /> : null}
      <Text style={{ color, fontWeight: '600', fontSize: 15 }}>{props.label}</Text>
    </Pressable>
  );
}

export function Chip(props: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      style={[
        styles.chip,
        { borderColor: props.selected ? t.accent : t.border, backgroundColor: props.selected ? t.accent : t.card },
      ]}>
      {props.icon ? <Ionicons name={props.icon} size={14} color={props.selected ? '#fff' : t.muted} /> : null}
      <Text style={{ color: props.selected ? '#fff' : t.text, fontSize: 13 }}>{props.label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>(props: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.wrap}>
      {props.options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === props.value} onPress={() => props.onChange(o.value)} />
      ))}
    </View>
  );
}

export function Label(props: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 13, marginBottom: 6, marginTop: 16 }}>{props.children}</Text>;
}

export function Section(props: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={{ color: t.text, fontSize: 17, fontWeight: '700', marginBottom: 8 }}>{props.title}</Text>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>{props.children}</View>
    </View>
  );
}

export function Input(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.muted}
      {...props}
      style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }, props.style]}
    />
  );
}

export function Note(props: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18, marginTop: 6 }}>{props.children}</Text>;
}

const AVATAR_COLORS = ['#5b8def', '#e0795b', '#59a985', '#b274c9', '#d4a03c', '#4fa3b8'];

/** A person's photo as a circle, or their initials on a color when there is no photo. */
export function Avatar(props: { photoUri: string | null; firstName: string; lastName: string; size: number }) {
  const { size } = props;
  if (props.photoUri) {
    return <Image source={{ uri: props.photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  const initials = `${props.firstName.charAt(0)}${props.lastName.charAt(0)}`.toUpperCase();
  let hash = 0;
  for (const ch of props.firstName + props.lastName) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: AVATAR_COLORS[hash % AVATAR_COLORS.length],
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ color: '#fff', fontSize: size * 0.36, fontWeight: '700' }}>{initials}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
