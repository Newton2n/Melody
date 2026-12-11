import {
  ArrowDownAZ,
  ArrowDownZA,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  Shuffle,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/common/bottom-sheet';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import { SongSortOptions, type SongSortMode } from '@/utils/sort-songs';

export const SortIcons = {
  shuffle: Shuffle,
  nameAsc: ArrowDownAZ,
  nameDesc: ArrowDownZA,
  newest: CalendarArrowDown,
  oldest: CalendarArrowUp,
} as const;

interface SortSheetProps {
  hasMissingDateAdded: boolean;
  onClose: () => void;
  onSelect: (mode: SongSortMode) => void;
  sortMode: SongSortMode;
  visible: boolean;
}

export function SortSheet({
  hasMissingDateAdded,
  onClose,
  onSelect,
  sortMode,
  visible,
}: SortSheetProps) {
  return (
    <BottomSheet
      closeLabel="Close sort options"
      onClose={onClose}
      subtitle="Choose how your library is arranged"
      title="Sort library"
      visible={visible}>
      <View style={styles.options}>
        {SongSortOptions.map((option) => {
          const selected = sortMode === option.value;
          const Icon = SortIcons[option.value];

          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [
                styles.option,
                selected && styles.selectedOption,
                pressed && styles.pressed,
              ]}>
              <Icon
                color={selected ? Colors.accent : Colors.muted}
                size={19}
                strokeWidth={Layout.iconStroke}
              />
              <Text style={[styles.optionText, selected && styles.selectedOptionText]}>
                {option.label}
              </Text>
              <View style={[styles.radio, selected && styles.radioSelected]}>
                {selected ? <Check color={Colors.text} size={12} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {hasMissingDateAdded ? (
        <Text style={styles.note}>
          Some tracks have no DATE_ADDED timestamp from Android’s media library. They stay at the
          end in their original relative order.
        </Text>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: Spacing.xs,
  },
  option: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: Radius.md,
  },
  selectedOption: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSoft,
  },
  optionText: {
    ...Typography.body,
    flex: 1,
    color: Colors.secondary,
  },
  selectedOptionText: {
    color: Colors.text,
    fontWeight: '600',
  },
  radio: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.disabled,
    borderRadius: Radius.full,
  },
  radioSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent,
  },
  note: {
    ...Typography.caption,
    marginTop: Spacing.lg,
    color: Colors.muted,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.72,
  },
});
