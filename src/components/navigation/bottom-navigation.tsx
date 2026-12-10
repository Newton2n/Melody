import { router, usePathname } from 'expo-router';
import { Disc3, Library } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/colors';
import { Layout, Typography } from '@/constants/config';
import { usePlaybackLibrary } from '@/hooks/usePlayback';

type NavigationHref = '/' | '/player';

const navigationItems = [
  { href: '/', icon: Library, label: 'Library' },
  { href: '/player', icon: Disc3, label: 'Now Playing' },
] as const;

export function BottomNavigation() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { currentSong } = usePlaybackLibrary();
  const navigationLock = useRef(false);

  useEffect(() => {
    navigationLock.current = false;
  }, [pathname]);

  const navigate = (href: NavigationHref) => {
    if (pathname === href || navigationLock.current) {
      return;
    }
    navigationLock.current = true;

    if (href === '/') {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
      return;
    }

    router.navigate('/player');
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.container, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.items}>
        {navigationItems.map((item) => {
          const active = pathname === item.href;
          const unavailable = item.href === '/player' && !currentSong;
          const Icon = item.icon;

          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ disabled: unavailable && !active, selected: active }}
              disabled={unavailable && !active}
              key={item.href}
              onPress={() => navigate(item.href)}
              style={({ pressed }) => [
                styles.item,
                unavailable && !active && styles.unavailable,
                pressed && styles.pressed,
              ]}>
              <Icon
                color={active ? Colors.accent : Colors.muted}
                size={22}
                strokeWidth={Layout.iconStroke}
              />
              <Text style={[styles.label, active && styles.activeLabel]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
  },
  items: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    flexDirection: 'row',
    paddingTop: 6,
  },
  item: {
    flex: 1,
    minHeight: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    ...Typography.micro,
    letterSpacing: 0.2,
    color: Colors.muted,
  },
  activeLabel: {
    color: Colors.accent,
  },
  unavailable: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.65,
  },
});
