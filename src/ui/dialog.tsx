import { useEffect, useState } from 'react';
import { Alert, Modal, View } from 'react-native';
import { Pressable } from './Press';
import { Button, Grain, Txt, pop, radius, useTheme } from './kit';

export interface DialogButton {
  text: string;
  /** `cancel` is the way out, `destructive` deletes or discards, anything else is the main action. */
  style?: 'cancel' | 'destructive' | 'default';
  onPress?: () => void;
}

interface Spec {
  title: string;
  message?: string;
  buttons: DialogButton[];
}

let present: ((spec: Spec) => void) | null = null;

/**
 * Ask or tell the user something in a box drawn in the app's own style. Takes
 * the same arguments as React Native's `Alert.alert`, which it stands in for.
 */
export function dialog(title: string, message?: string, buttons?: DialogButton[]) {
  const spec = { title, message, buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }] };
  if (present) present(spec);
  else Alert.alert(title, message, spec.buttons);
}

/** Draws whatever `dialog` asks for. Mounted once, at the root of the app. */
export function DialogHost() {
  const t = useTheme();
  const [spec, setSpec] = useState<Spec | null>(null);
  useEffect(() => {
    present = setSpec;
    return () => {
      present = null;
    };
  }, []);

  const choose = (button?: DialogButton) => {
    setSpec(null);
    button?.onPress?.();
  };
  // Backing out, or tapping outside, is the same as the cancel button when there is one.
  const dismiss = () => choose(spec?.buttons.find((b) => b.style === 'cancel'));
  const stacked = (spec?.buttons.length ?? 0) > 2;

  return (
    <Modal visible={spec !== null} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <Pressable onPress={dismiss} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 28 }}>
        {spec ? (
          // A press on the box itself must not count as a press outside it.
          <Pressable
            quiet
            onPress={() => {}}
            style={[{ borderRadius: radius.large, backgroundColor: t.raised, padding: 20, overflow: 'hidden' }, pop(t, 'high')]}>
            <Grain />
            <Txt w="bold" size={19}>
              {spec.title}
            </Txt>
            {spec.message ? (
              <Txt size={15} color={t.muted} style={{ marginTop: 8, lineHeight: 21 }}>
                {spec.message}
              </Txt>
            ) : null}
            <View style={{ flexDirection: stacked ? 'column-reverse' : 'row', gap: 10, marginTop: 20 }}>
              {spec.buttons.map((b) => (
                <Button
                  key={b.text}
                  label={b.text}
                  kind={b.style === 'destructive' ? 'danger' : b.style === 'cancel' ? 'plain' : 'primary'}
                  onPress={() => choose(b)}
                  style={stacked ? undefined : { flex: 1 }}
                />
              ))}
            </View>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
