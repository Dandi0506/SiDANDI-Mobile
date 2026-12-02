import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp, type MainTab } from '../context/AppContext.tsx'

const TABS: Array<{
  id: MainTab
  label: string
  icon: keyof typeof Ionicons.glyphMap
  activeIcon: keyof typeof Ionicons.glyphMap
}> = [
  { id: 'beranda', label: 'Beranda', icon: 'home-outline', activeIcon: 'home' },
  { id: 'arsip', label: 'Arsip', icon: 'folder-open-outline', activeIcon: 'folder-open' },
  { id: 'approval', label: 'Persetujuan', icon: 'checkmark-done-outline', activeIcon: 'checkmark-done' },
  { id: 'direktori', label: 'Direktori', icon: 'people-outline', activeIcon: 'people' },
  { id: 'profil', label: 'Profil', icon: 'person-circle-outline', activeIcon: 'person-circle' },
]

export function BottomTabBar() {
  const { theme, session, activeTab, setActiveTab, pendingApprovalCount } = useApp()

  return (
    <View style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
      {TABS.map((tab) => {
        const active = activeTab === tab.id
        const color = active ? theme.primary : theme.textMuted
        return (
          <TouchableOpacity
            key={tab.id}
            style={styles.tab}
            onPress={() => setActiveTab(tab.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <View
              style={[
                styles.activeIndicator,
                { backgroundColor: active ? theme.primary : 'transparent' },
              ]}
            />
            <View style={styles.iconWrap}>
              <Ionicons name={active ? tab.activeIcon : tab.icon} size={20} color={color} />
              {tab.id === 'approval' && pendingApprovalCount > 0 && (
                <View style={[styles.badge, { backgroundColor: theme.danger }]}>
                  <Text style={[styles.badgeText, { color: theme.primaryText }]}>
                    {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                  </Text>
                </View>
              )}
              {tab.id === 'profil' && session?.requires2faSetup && (
                <View style={[styles.redDot, { backgroundColor: theme.danger }]} />
              )}
            </View>
            <Text style={[styles.label, { color, fontWeight: active ? '600' : '500' }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    gap: 3,
  },
  activeIndicator: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 2,
    borderRadius: 1,
  },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 9.5, fontWeight: '700' },
  redDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: { fontSize: 10.5, letterSpacing: 0.1 },
})
