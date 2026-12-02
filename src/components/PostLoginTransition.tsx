import React, { useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import type { StoredSession } from '../storage/secureStorage.ts'
import type { ThemePalette } from '../theme/colors.ts'

interface PostLoginTransitionProps {
  session: StoredSession
  theme: ThemePalette
  onComplete: () => void
  durationMs?: number
}

const STAGES = [
  'Memverifikasi sesi…',
  'Menyiapkan ruang kerja…',
  'Selesai',
] as const

function getRoleLabel(role: string): string {
  const r = role.toLowerCase()
  if (r === 'dev') return 'Developer'
  if (r === 'admin') return 'Administrator'
  return 'Operator'
}

export function PostLoginTransition({
  session,
  theme,
  onComplete,
  durationMs = 3500,
}: PostLoginTransitionProps) {
  const doneRef = useRef(false)
  const [stageIdx, setStageIdx] = useState(0)
  const progressAnim = useRef(new Animated.Value(0)).current
  const opacityAnim = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const safeDuration = Math.max(1200, durationMs)
    const exitLeadMs = 320

    Animated.timing(opacityAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start()

    Animated.timing(progressAnim, {
      toValue: 1,
      duration: Math.max(800, safeDuration - exitLeadMs),
      easing: Easing.bezier(0.25, 0.8, 0.25, 1),
      useNativeDriver: false,
    }).start()

    const t1 = setTimeout(() => setStageIdx(1), Math.round(safeDuration * 0.38))
    const t2 = setTimeout(() => setStageIdx(2), Math.round(safeDuration * 0.82))
    const tExit = setTimeout(() => {
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: exitLeadMs,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }).start()
    }, safeDuration - exitLeadMs)
    const tDone = setTimeout(() => {
      if (doneRef.current) return
      doneRef.current = true
      onComplete()
    }, safeDuration)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(tExit)
      clearTimeout(tDone)
    }
  }, [durationMs, onComplete, opacityAnim, progressAnim])

  const displayName = session.namaLengkap?.trim() || session.username
  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  })

  return (
    <Animated.View
      style={[
        styles.overlay,
        { backgroundColor: theme.background, opacity: opacityAnim },
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel="Memuat ruang kerja SiDANDI"
    >
      <View style={styles.panel}>
        <View style={styles.brandRow}>
          <Text style={[styles.wordmark, { color: theme.text }]}>SiDANDI</Text>
          <Text style={[styles.subbrand, { color: theme.textMuted }]}>
            Sistem Administrasi Dokumen
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <Text style={[styles.heading, { color: theme.text }]} numberOfLines={2}>
          Selamat datang, {displayName}
        </Text>
        <Text style={[styles.roleLine, { color: theme.textMuted }]}>
          {getRoleLabel(session.role)}
        </Text>

        <View style={styles.progressWrap}>
          <View style={[styles.track, { backgroundColor: theme.border }]}>
            <Animated.View
              style={[
                styles.fill,
                { backgroundColor: theme.primary, width: progressWidth },
              ]}
            />
          </View>
          <Text style={[styles.status, { color: theme.textMuted }]}>
            {STAGES[stageIdx]}
          </Text>
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  panel: {
    width: '100%',
    maxWidth: 360,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  wordmark: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  subbrand: {
    fontSize: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    marginTop: 14,
    marginBottom: 22,
  },
  heading: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  roleLine: {
    fontSize: 13,
    marginTop: 6,
    marginBottom: 24,
  },
  progressWrap: {
    gap: 8,
  },
  track: {
    width: '100%',
    height: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  status: {
    fontSize: 12,
  },
})
