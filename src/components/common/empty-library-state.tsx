import { Image } from 'expo-image';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing, Typography } from '@/constants/config';

interface EmptyLibraryStateProps {
  title: string;
  message: string;
}

export function EmptyLibraryState({ title, message }: EmptyLibraryStateProps) {
  const { fontScale } = useWindowDimensions();

  return (
    <View style={styles.container}>
      <View style={styles.logoFrame}>
        <Image
          contentFit="contain"
          source={require('@/assets/images/melody-mark.png')}
          style={styles.logo}
        />
      </View>
      <Text style={[styles.title, { lineHeight: 26 * fontScale }]}>{title}</Text>
      <Text style={[styles.message, { lineHeight: 21 * fontScale }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxxl,
  },
  logoFrame: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.accentDeep,
    backgroundColor: Colors.surface,
  },
  logo: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
  },
  title: {
    ...Typography.title,
    fontSize: 18,
    color: Colors.text,
    textAlign: 'center',
  },
  message: {
    ...Typography.body,
    maxWidth: 280,
    marginTop: Spacing.sm,
    color: Colors.secondary,
    lineHeight: 21,
    textAlign: 'center',
  },
});
