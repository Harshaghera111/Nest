import { Tabs } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { NestColors } from '@/constants/theme';

// ─── Tab Icons (emoji-based, no custom image required) ────────────────────────

function TabIcon({
  emoji,
  focused,
}: {
  emoji: string;
  focused: boolean;
}) {
  return (
    <View style={[styles.iconWrapper, focused && styles.iconWrapperFocused]}>
      <Text style={styles.tabEmoji}>{emoji}</Text>
    </View>
  );
}

// ─── Navigator ────────────────────────────────────────────────────────────────

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: NestColors.forestGreen,
        tabBarInactiveTintColor: NestColors.sageGreen,
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: NestColors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          height: Platform.OS === 'ios' ? 88 : 64,
          paddingBottom: Platform.OS === 'ios' ? 28 : 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏠" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="laundry"
        options={{
          title: 'Laundry',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🫧" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="drying"
        options={{
          title: 'Drying',
          tabBarIcon: ({ focused }) => <TabIcon emoji="💨" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => <TabIcon emoji="👤" focused={focused} />,
        }}
      />

      {/* Hidden screens — accessible via router.push but not shown as tabs */}
      <Tabs.Screen
        name="session"
        options={{ href: null }}
      />
      <Tabs.Screen
        name="explore"
        options={{ href: null }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  iconWrapperFocused: {
    backgroundColor: NestColors.forestGreen + '15',
  },
  tabEmoji: {
    fontSize: 18,
  },
});
