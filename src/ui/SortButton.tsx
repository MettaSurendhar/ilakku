import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, ListRow, makeStyles, RowGroup, Text, useColors } from './kit';

/** A small "Sort" control that opens a list of orders. */
export function SortButton<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value)?.label ?? '';
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Sort: ${current}`} hitSlop={4} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}>
        <Icon name="swap-vertical" size={16} color={colors.primary} />
        <Text style={styles.text}>{current}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <View style={[styles.sheet, { paddingBottom: Math.max(bottom, 16) }]}>
            <Text style={styles.title} accessibilityRole="header">
              Sort by
            </Text>
            <RowGroup>
              {options.map((o) => (
                <ListRow
                  key={o.id}
                  title={o.label}
                  tone={o.id === value ? 'primary' : 'neutral'}
                  right={o.id === value ? <Icon name="checkmark" size={20} color={colors.primary} label="Selected" /> : <></>}
                  onPress={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                />
              ))}
            </RowGroup>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  text: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.bg, padding: 16, gap: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
}));
