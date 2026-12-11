import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/colors';
import { AppConfig, Layout, Radius, Spacing, Typography } from '@/constants/config';

interface BottomSheetProps {
  children: ReactNode;
  closeLabel?: string;
  maxHeight?: DimensionValue;
  onClose: () => void;
  subtitle?: string;
  title: string;
  visible: boolean;
}

export function BottomSheet({
  children,
  closeLabel = 'Close',
  maxHeight,
  onClose,
  subtitle,
  title,
  visible,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel={closeLabel}
          accessibilityRole="button"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            maxHeight ? { maxHeight } : null,
            { paddingBottom: Math.max(insets.bottom, Spacing.xl) },
          ]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View style={styles.headingText}>
              <Text style={[styles.title, { lineHeight: 26 * fontScale }]}>{title}</Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { lineHeight: 16 * fontScale }]}>{subtitle}</Text>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel={closeLabel}
              accessibilityRole="button"
              hitSlop={8}
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <X color={Colors.secondary} size={18} strokeWidth={Layout.iconStroke} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Colors.overlay,
  },
  sheet: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  grabber: {
    width: 36,
    height: 4,
    alignSelf: 'center',
    marginBottom: Spacing.lg,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  headingText: {
    flex: 1,
    gap: Spacing.xs,
  },
  title: {
    ...Typography.title,
    color: Colors.text,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.muted,
  },
  closeButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceRaised,
  },
  pressed: {
    opacity: 0.7,
  },
});
