import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { NestWorld as W } from '@/constants/theme';
import { Icons, NestIcon, type SymbolName } from '@/components/ui/NestWorld';

// ─── Tab Icons ────────────────────────────────────────────────────────────────

function TabIcon({
  icon,
  focused,
}: {
  icon: SymbolName;
  focused: boolean;
}) {
  return (
    <View style={[styles.iconWrapper, focused && styles.iconWrapperFocused]}>
      <NestIcon name={icon} size={21} color={focused ? W.forest : W.faint} />
    </View>
  );
}

// ─── Navigator ────────────────────────────────────────────────────────────────

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: W.forest,
        tabBarInactiveTintColor: W.faint,
        tabBarStyle: {
          backgroundColor: W.surface,
          borderTopColor: W.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 10,
          shadowColor: '#0E3528',
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.08,
          shadowRadius: 10,
          height: Platform.OS === 'ios' ? 88 : 66,
          paddingBottom: Platform.OS === 'ios' ? 26 : 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: '800',
          letterSpacing: 0.1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <TabIcon icon={focused ? Icons.home : Icons.homeOutline} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="laundry"
        options={{
          title: 'Laundry',
          tabBarIcon: ({ focused }) => <TabIcon icon={Icons.washer} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="drying"
        options={{
          title: 'Drying',
          tabBarIcon: ({ focused }) => <TabIcon icon={Icons.wind} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <TabIcon icon={focused ? Icons.person : Icons.personOutline} focused={focused} />
          ),
        }}
      />

      {/* Hidden screens — accessible via router.push but not shown as tabs */}
      <Tabs.Screen name="session" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    width: 40,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  iconWrapperFocused: {
    backgroundColor: W.mintSoft,
  },
});
