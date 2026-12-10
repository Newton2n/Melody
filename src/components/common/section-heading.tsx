import { StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';

interface SectionHeadingProps {
  title: string;
  detail?: string;
}

export function SectionHeading({ title, detail }: SectionHeadingProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: Colors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  detail: {
    color: Colors.muted,
    fontSize: 13,
  },
});
