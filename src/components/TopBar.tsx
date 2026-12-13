import React, { useState } from 'react'
import { Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'
import { formatDateTimeShort } from '../utils/fileActions.ts'

const LOGO_SIDANDI = require('../../assets/logo-sidandi.png')

export function TopBar() {
  const {
    theme,
    companyCtx,
    activeCompanyId,
    effectiveRole,
    switchCompany,
    isOffline,
    serviceUnavailable,
    retryConnection,
  } = useApp()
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
        <View style={styles.brandGroup}>
          <View style={[styles.logoWrap, { borderColor: theme.border }]}>
            <Image source={LOGO_SIDANDI} style={styles.logoImg} resizeMode="contain" />
          </View>
          <View style={styles.brandWrap}>
            <View style={styles.titleRow}>
              <Text style={[styles.brand, { color: theme.text }]}>SiDANDI</Text>
              <View style={[styles.mobilePill, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                <Text style={[styles.mobilePillText, { color: theme.primary }]}>MONITOR</Text>
              </View>
            </View>
            <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={1}>
              {effectiveRole.toUpperCase()}
              {activeCompany ? ` · ${activeCompany.name}` : ''}
            </Text>
          </View>
        </View>

        {activeCompany && (
          <TouchableOpacity
            disabled={!canSwitch}
            onPress={() => setPickerOpen(true)}
            style={[
              styles.companyBtn,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.companyBtnText, { color: theme.text }]}>
              {activeCompany.code}
            </Text>
            {canSwitch && <Ionicons name="chevron-down" size={13} color={theme.textMuted} />}
          </TouchableOpacity>
        )}
      </View>

      {isOffline || serviceUnavailable ? (
        <View style={[styles.offlineBar, { backgroundColor: isOffline ? theme.danger : theme.warning }]}>
          <Ionicons
            name={isOffline ? 'cloud-offline-outline' : 'warning-outline'}
            size={14}
            color={theme.primaryText}
          />
          <Text style={[styles.jitText, { color: theme.primaryText }]}>
            {isOffline
              ? 'Koneksi terputus — periksa jaringan Anda'
              : 'Server sedang dalam pemeliharaan / memulai ulang (HTTP 503)'}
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
            <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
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
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  logoWrap: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#FFFFFF',
    padding: 3,
    overflow: 'hidden',
  },
  logoImg: { width: '100%', height: '100%' },
  brandWrap: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brand: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  mobilePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mobilePillText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
  sub: { fontSize: 11.5, marginTop: 1, opacity: 0.85 },
  companyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  companyBtnText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  jitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  offlineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  retryBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  retryText: { fontSize: 11, fontWeight: '700' },
  jitText: { flex: 1, fontSize: 11.5, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
    gap: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 6,
  },
  sheetTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  optionTitle: { fontSize: 13.5, fontWeight: '600' },
  optionSub: { fontSize: 11.5, marginTop: 2 },
})
