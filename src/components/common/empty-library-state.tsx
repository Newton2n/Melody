import { Music2 } from 'lucide-react-native';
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
      <View style={styles.iconWrap}>
        <Music2 color={Colors.accent} size={28} />
      </View>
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
  iconWrap: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
    borderRadius: 20,
    backgroundColor: Colors.surfaceRaised,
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
