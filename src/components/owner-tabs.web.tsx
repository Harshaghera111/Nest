import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet, Text } from 'react-native';

import { MaxContentWidth, Spacing, NestWorld as W } from '@/constants/theme';
import { Icons, NestIcon, type SymbolName } from '@/components/ui/NestWorld';

const TAB_ICONS: Record<string, SymbolName> = {
  Console: Icons.grid,
  Residents: Icons.people,
  Machines: Icons.washer,
  Profile: Icons.personOutline,
};

export default function OwnerTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="console" href={'/owner' as any} asChild>
            <TabButton>Console</TabButton>
          </TabTrigger>
          <TabTrigger name="residents" href={'/owner/residents' as any} asChild>
            <TabButton>Residents</TabButton>
          </TabTrigger>
          <TabTrigger name="machines" href={'/owner/machines' as any} asChild>
            <TabButton>Machines</TabButton>
          </TabTrigger>
          <TabTrigger name="profile" href={'/owner/profile' as any} asChild>
            <TabButton>Profile</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ref: _ref, ...props }: TabTriggerSlotProps) {
  const label = typeof children === 'string' ? children : '';
  const icon = TAB_ICONS[label] ?? Icons.grid;
  return (
    <Pressable {...props} style={({ pressed }) => [pressed && styles.pressed]}>
      <View style={[styles.tabButtonView, isFocused && styles.tabButtonViewFocused]}>
        <NestIcon name={icon} size={16} color={isFocused ? W.forest : W.muted} />
        <Text style={[styles.tabLabel, isFocused && styles.tabLabelFocused]}>{children}</Text>
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <View style={styles.innerContainer}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandText}>🌿 Nest · Owner</Text>
        </View>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: W.border,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 8,
  },
  brandBadge: {
    marginRight: 'auto',
    backgroundColor: W.forest,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  brandText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.75 },
  tabButtonView: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  tabButtonViewFocused: { backgroundColor: W.mintSoft },
  tabLabel: { fontSize: 13, fontWeight: '700', color: W.muted },
  tabLabelFocused: { color: W.forest, fontWeight: '800' },
});
