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
  const { theme, activeTab, setActiveTab, pendingApprovalCount } = useApp()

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
            <View style={styles.iconWrap}>
              <Ionicons name={active ? tab.activeIcon : tab.icon} size={21} color={color} />
              {tab.id === 'approval' && pendingApprovalCount > 0 && (
                <View style={[styles.badge, { backgroundColor: theme.danger }]}>
                  <Text style={[styles.badgeText, { color: theme.primaryText }]}>
                    {pendingApprovalCount > 99 ? '99+' : pendingApprovalCount}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.label, { color, fontWeight: active ? '700' : '500' }]}>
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
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -11,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },
  label: { fontSize: 11 },
})
