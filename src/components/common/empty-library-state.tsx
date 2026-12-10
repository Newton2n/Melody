import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/config';

interface EmptyLibraryStateProps {
  title: string;
  message: string;
}

export function EmptyLibraryState({ title, message }: EmptyLibraryStateProps) {
  return (
    <View style={styles.container}>
      <Image
        contentFit="contain"
        source={require('@/assets/images/melody-icon.png')}
        style={styles.logo}
      />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxxl,
  },
  logo: {
    width: 64,
    height: 64,
    marginBottom: Spacing.lg,
    borderRadius: 14,
  },
  title: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  message: {
    maxWidth: 260,
    color: Colors.secondary,
    fontSize: 14,
    lineHeight: 21,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },
});
