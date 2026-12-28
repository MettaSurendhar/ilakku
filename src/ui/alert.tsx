import React, { useEffect, useState } from 'react';
import { type AlertButton, Modal, Platform, Pressable, Alert as PhoneAlert, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, H2, useColors } from './kit';

interface Message {
  title: string;
  text?: string;
  buttons: AlertButton[];
}

// Messages waiting to be shown on the web, oldest first.
let queue: Message[] = [];
let changed: () => void = () => undefined;

/**
 * Use this instead of React Native's Alert, which does nothing in a browser.
 * Phones show their own dialog; the web version shows AlertHost's.
 */
export const Alert = {
  alert(title: string, text?: string, buttons?: AlertButton[]): void {
    if (Platform.OS !== 'web') return PhoneAlert.alert(title, text, buttons);
    queue = [...queue, { title, text, buttons: buttons?.length ? buttons : [{ text: 'OK' }] }];
    changed();
  },
};

const KIND = { cancel: 'secondary', destructive: 'danger', default: 'primary' } as const;

/** Draws the web version's messages. Placed once, in the root layout. */
export function AlertHost() {
  const c = useColors();
  const [message, setMessage] = useState<Message | undefined>(queue[0]);
  useEffect(() => {
    changed = () => setMessage(queue[0]);
    changed();
    return () => {
      changed = () => undefined;
    };
  }, []);
  if (!message) return null;

  const close = (b?: AlertButton) => {
    queue = queue.slice(1);
    setMessage(queue[0]);
    b?.onPress?.();
  };
  // Escape or a tap outside means Cancel. A message with a choice but no Cancel has to be answered.
  const cancel = message.buttons.find((b) => b.style === 'cancel') ?? (message.buttons.length === 1 ? message.buttons[0] : undefined);
  const dismiss = () => cancel && close(cancel);
  const sideBySide = message.buttons.length === 2;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} aria-hidden tabIndex={-1} />
        <View role="alertdialog" aria-label={message.title} style={[styles.card, { backgroundColor: c.card, borderRadius: c.radius + 4 }, c.dark && { borderWidth: 1, borderColor: c.border }]}>
          <H2>{message.title}</H2>
          {!!message.text && (
            <ScrollView style={styles.text}>
              <Body muted>{message.text}</Body>
            </ScrollView>
          )}
          <View style={[styles.buttons, sideBySide && styles.row]}>
            {message.buttons.map((b, i) => (
              <Button key={i} title={b.text ?? 'OK'} kind={KIND[b.style ?? 'default']} onPress={() => close(b)} style={sideBySide ? styles.half : undefined} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, padding: 20, gap: 12 },
  text: { flexGrow: 0, maxHeight: 300 },
  buttons: { gap: 10, marginTop: 4 },
  row: { flexDirection: 'row' },
  half: { flex: 1 },
});
