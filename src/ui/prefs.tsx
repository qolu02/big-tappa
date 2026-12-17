import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Header, IconButton, Input, Screen, Txt, useTheme } from './kit';

/** The frame every settings page shares: a header with a way back, and a scrolling body. */
export function PrefScreen(props: { title: string; children: ReactNode }) {
  return (
    <Screen>
      <Header title={props.title} onBack={() => router.back()} />
      {/* The page gives way to the keyboard, so a box being typed in is never underneath it. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 44 }} keyboardShouldPersistTaps="handled">
          {props.children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** A named thing in a list that can be renamed in place or deleted. */
export function EditableRow(props: { value: string; count?: number; lead?: ReactNode; onRename: (name: string) => void; onDelete: () => void }) {
  const t = useTheme();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(props.value);
  useEffect(() => setText(props.value), [props.value]);

  const commit = () => {
    const name = text.trim();
    if (name && name !== props.value) props.onRename(name);
    else setText(props.value);
    setEditing(false);
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 }}>
      {!editing ? props.lead : null}
      {editing ? (
        <Input value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} autoFocus style={{ flex: 1 }} />
      ) : (
        <Txt w="medium" size={15.5} style={{ flex: 1 }} numberOfLines={1}>
          {props.value}
        </Txt>
      )}
      {!editing && props.count !== undefined ? (
        <Txt w="medium" size={14} color={t.muted}>
          {props.count}
        </Txt>
      ) : null}
      {editing ? (
        <IconButton icon="check" label="Done" size={36} onPress={commit} />
      ) : (
        <>
          <IconButton icon="pencil" label={`Rename ${props.value}`} size={36} onPress={() => setEditing(true)} />
          <IconButton icon="trash" label={`Delete ${props.value}`} kind="danger" size={36} onPress={props.onDelete} />
        </>
      )}
    </View>
  );
}
