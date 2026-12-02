import React, { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'
import { formatDateTimeShort } from '../utils/fileActions.ts'

export function TopBar() {
  const { theme, companyCtx, activeCompanyId, effectiveRole, switchCompany, isOffline, retryConnection } =
    useApp()
  const [pickerOpen, setPickerOpen] = useState(false)

  const memberships = companyCtx?.memberships ?? []
  const activeCompany =
    memberships.find((m) => m.companyId === activeCompanyId) ?? memberships[0] ?? null
  const canSwitch = memberships.length > 1
  const elevatedUntil = activeCompany?.elevatedUntil ?? companyCtx?.elevatedUntil ?? null

  return (
    <View>
      <View
        style={[
          styles.bar,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.brandWrap}>
          <View style={styles.titleRow}>
            <Text style={[styles.brand, { color: theme.text }]}>SiDANDI</Text>
            <View style={[styles.mobilePill, { backgroundColor: theme.primary }]}>
              <Text style={[styles.mobilePillText, { color: theme.primaryText }]}>MOBILE</Text>
            </View>
          </View>
          <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={1}>
            Peran: {effectiveRole.toUpperCase()}
            {activeCompany ? ` · ${activeCompany.name}` : ''}
          </Text>
        </View>

        {activeCompany && (
          <TouchableOpacity
            disabled={!canSwitch}
            onPress={() => setPickerOpen(true)}
            style={[
              styles.companyBtn,
              { backgroundColor: theme.background, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.companyBtnText, { color: theme.text }]}>
              {activeCompany.code}
            </Text>
            {canSwitch && <Ionicons name="chevron-down" size={14} color={theme.textMuted} />}
          </TouchableOpacity>
        )}
      </View>

      {isOffline ? (
        <View style={[styles.offlineBar, { backgroundColor: theme.danger }]}>
          <Ionicons name="cloud-offline-outline" size={14} color={theme.primaryText} />
          <Text style={[styles.jitText, { color: theme.primaryText }]}>
            Koneksi terputus — periksa jaringan Anda
          </Text>
          <TouchableOpacity onPress={() => void retryConnection()} style={styles.retryBtn}>
            <Text style={[styles.retryText, { color: theme.primaryText }]}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {elevatedUntil ? (
        <View style={[styles.jitBar, { backgroundColor: theme.primary }]}>
          <Ionicons name="shield-checkmark-outline" size={14} color={theme.primaryText} />
          <Text style={[styles.jitText, { color: theme.primaryText }]}>
            Admin Sementara aktif s/d {formatDateTimeShort(elevatedUntil)}
          </Text>
        </View>
      ) : null}

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Pilih Perusahaan Aktif</Text>
            {memberships.map((m) => {
              const selected = m.companyId === activeCompanyId
              return (
                <TouchableOpacity
                  key={m.companyId}
                  onPress={() => {
                    setPickerOpen(false)
                    void switchCompany(m.companyId)
                  }}
                  style={[
                    styles.optionRow,
                    {
                      borderColor: selected ? theme.primary : theme.border,
                      backgroundColor: theme.background,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionTitle, { color: theme.text }]}>
                      {m.code} — {m.name}
                    </Text>
                    <Text style={[styles.optionSub, { color: theme.textMuted }]}>
                      Peran aktif: {m.effectiveRole.toUpperCase()}
                    </Text>
                  </View>
                  {selected && <Ionicons name="checkmark-circle" size={20} color={theme.primary} />}
                </TouchableOpacity>
              )
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  brandWrap: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { fontSize: 16, fontWeight: '700', letterSpacing: 0.4 },
  mobilePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  mobilePillText: { fontSize: 10, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
  companyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  companyBtnText: { fontSize: 12, fontWeight: '700' },
  jitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  offlineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  retryText: { fontSize: 11, fontWeight: '700' },
  jitText: { flex: 1, fontSize: 12, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
    padding: 18,
    gap: 10,
  },
  sheetTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  optionTitle: { fontSize: 14, fontWeight: '600' },
  optionSub: { fontSize: 12, marginTop: 2 },
})
