import React, { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { displayRoleName } from '../lib/roleLabels';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { getNavSections, MY_DATA_TITLE, type NavSection } from '../config/navConfig';
import { iconForSection } from '../config/moduleIcons';
import { navigateRoot } from './navigationRef';
import { isRegisteredMobileScreen } from './registeredScreens';
import { getRoleFlags } from '../utils/roles';
import { confirmLogout } from '../utils/confirmLogout';

type IonName = React.ComponentProps<typeof Ionicons>['name'];

/** Menu sections for this login (web sidebar order), plus Reports and Settings as on the old tabs. */
export function menuSections(user: any): NavSection[] {
  const flags = getRoleFlags(user);
  const sections = getNavSections(user);
  const has = (screen: string) => sections.some((s) => s.items.some((i) => i.screen === screen));
  const out = [...sections];
  // Leads Reports were a bottom tab for sales roles.
  if (!flags.isManager && !flags.isTrainer && !flags.isPartner && !has('ReportsLeads')) {
    const at = out.findIndex((s) => s.title === MY_DATA_TITLE || s.title === 'Settings');
    const reports: NavSection = { title: 'Reports', items: [{ label: 'Leads Report', screen: 'ReportsLeads' }] };
    if (at >= 0) out.splice(at, 0, reports);
    else out.push(reports);
  }
  if (!out.some((s) => s.title === 'Settings')) {
    const items = [{ label: 'Change Password', screen: 'SettingsPassword' }];
    if (flags.isAdmin) {
      items.push(
        { label: 'SMS Settings', screen: 'SettingsSMS' },
        { label: 'DB Backup', screen: 'SettingsBackup' },
        { label: 'Expense Policy', screen: 'SettingsExpenses' },
      );
    }
    out.push({ title: 'Settings', items });
  }
  return out;
}

const WIDTH = Math.min(320, Math.round(Dimensions.get('window').width * 0.84));

/** Side menu (drawer) like the web sidebar: each module expands to its options. */
export default function SideMenu({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const x = useRef(new Animated.Value(-WIDTH)).current;
  const [mounted, setMounted] = useState(visible);
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const sections = menuSections(user);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    } else {
      Animated.timing(x, { toValue: -WIDTH, duration: 180, useNativeDriver: true }).start(() => setMounted(false));
    }
  }, [visible, x]);

  const go = (screen: string, params?: object, label?: string) => {
    onClose();
    // Let the drawer close before the next screen slides in.
    setTimeout(() => {
      if (screen === 'WebFeatureStub' || !isRegisteredMobileScreen(screen)) {
        navigateRoot('WebFeatureStub', {
          title: (params as { title?: string } | undefined)?.title || label || screen,
          webPath: (params as { webPath?: string } | undefined)?.webPath,
        });
        return;
      }
      navigateRoot(screen, params);
    }, 120);
  };

  const initial = (user?.name || 'U').trim().charAt(0).toUpperCase();

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
        <Animated.View style={[styles.panel, { width: WIDTH, transform: [{ translateX: x }], paddingTop: insets.top }]}>
          <View style={styles.brand}>
            <Image source={require('../../assets/logo-login.png')} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="Viswam EduTech" />
            <Text style={styles.brandName}>Viswam EduTech</Text>
          </View>
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{user?.name || 'User'}</Text>
              {user?.role ? <Text style={styles.role} numberOfLines={1}>{displayRoleName(user.role)}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Close menu">
              <Ionicons name="close" size={24} color="#14532D" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
            <TouchableOpacity style={styles.section} onPress={() => go('MainTabs')}>
              <Ionicons name="home-outline" size={20} color="#C2410C" />
              <Text style={styles.sectionText}>Dashboard</Text>
            </TouchableOpacity>
            {sections.map((s) => {
              const single = s.items.length === 1;
              const open = openTitle === s.title;
              return (
                <View key={s.title}>
                  <TouchableOpacity
                    style={[styles.section, open && styles.sectionOn]}
                    onPress={() =>
                      single
                        ? go(s.items[0].screen, s.items[0].params, s.items[0].label)
                        : setOpenTitle(open ? null : s.title)
                    }
                  >
                    <Ionicons name={iconForSection(s.title) as IonName} size={20} color={open ? '#FFFFFF' : '#C2410C'} />
                    <Text style={[styles.sectionText, open && styles.sectionTextOn]}>{single ? s.items[0].label : s.title}</Text>
                    {single ? null : <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={open ? '#FFFFFF' : '#166534'} />}
                  </TouchableOpacity>
                  {open && !single
                    ? s.items.map((item, i) => (
                        <TouchableOpacity
                          key={`${item.screen}-${i}`}
                          style={styles.item}
                          onPress={() => go(item.screen, item.params, item.label)}
                        >
                          <Text style={styles.itemText}>{item.label}</Text>
                        </TouchableOpacity>
                      ))
                    : null}
                </View>
              );
            })}
            <TouchableOpacity style={[styles.section, styles.logout]} onPress={() => { onClose(); confirmLogout(logout); }}>
              <Ionicons name="log-out-outline" size={20} color="#B91C1C" />
              <Text style={[styles.sectionText, { color: '#B91C1C' }]}>Sign out</Text>
            </TouchableOpacity>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.45)' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#DCFCE7',
    borderRightWidth: 1,
    borderRightColor: '#86EFAC',
    shadowColor: '#0F172A',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 16,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#86EFAC',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  brandLogo: { width: 36, height: 36 },
  brandName: { fontSize: 16, fontWeight: '800', color: '#14532D' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#F97316', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  name: { fontSize: 16, fontWeight: '700', color: '#14532D' },
  role: { fontSize: 12, color: '#166534', marginTop: 2 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 },
  sectionOn: { backgroundColor: '#F97316' },
  sectionText: { flex: 1, fontSize: 15, fontWeight: '600', color: '#14532D' },
  sectionTextOn: { color: '#FFFFFF' },
  item: { paddingLeft: 48, paddingRight: 16, minHeight: 42, justifyContent: 'center', backgroundColor: '#FFEDD5' },
  itemText: { fontSize: 14, color: '#9A3412' },
  logout: { marginTop: 8, borderTopWidth: 1, borderTopColor: '#86EFAC' },
});
