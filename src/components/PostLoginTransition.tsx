import React, { useEffect, useRef } from 'react'
import { Animated, BackHandler, Easing, Image, StyleSheet, Text, View } from 'react-native'
import type { UserRole } from '../index.ts'
import type { ThemePalette } from '../theme/colors.ts'
import { SkeletonBox } from './Skeleton.tsx'

const LOGO_SIDANDI = require('../../assets/logo-sidandi.png')

interface PostLoginTransitionProps {
  role: UserRole
  companyName?: string | null
  isReady: boolean
  theme: ThemePalette
  onComplete: () => void
  minDurationMs?: number
  maxWaitMs?: number
}

export function PostLoginTransition({
  role,
  companyName,
  isReady,
  theme,
  onComplete,
  minDurationMs = 750,
  maxWaitMs = 2400,
}: PostLoginTransitionProps) {
  const doneRef = useRef(false)
  const exitingRef = useRef(false)
  const minElapsedRef = useRef(false)
  const readyRef = useRef(isReady)
  readyRef.current = isReady

  const overlayOpacity = useRef(new Animated.Value(1)).current
  const headerOpacity = useRef(new Animated.Value(0)).current
  const headerTranslateY = useRef(new Animated.Value(12)).current
  const bodyOpacity = useRef(new Animated.Value(0)).current
  const spinValue = useRef(new Animated.Value(0)).current

  const triggerExit = useRef(() => {
    if (exitingRef.current || doneRef.current) return
    exitingRef.current = true
    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 260,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start(() => {
      if (doneRef.current) return
      doneRef.current = true
      onComplete()
    })
  })

  // Update closure ref agar selalu memakai onComplete terbaru
  useEffect(() => {
    triggerExit.current = () => {
      if (exitingRef.current || doneRef.current) return
      exitingRef.current = true
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        if (doneRef.current) return
        doneRef.current = true
        onComplete()
      })
    }
  }, [onComplete, overlayOpacity])

  // Cegah tombol Back Android kembali ke halaman sebelumnya selama transisi aktif
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
    return () => sub.remove()
  }, [])

  // Animasi masuk header (fade-in + slide-up 300ms ease-out) & spinner loop
  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(headerTranslateY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bodyOpacity, {
        toValue: 1,
        duration: 340,
        delay: 80,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start()

    const spinAnim = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    )
    spinAnim.start()

    const minTimer = setTimeout(() => {
      minElapsedRef.current = true
      if (readyRef.current) {
        triggerExit.current()
      }
    }, minDurationMs)

    const maxTimer = setTimeout(() => {
      triggerExit.current()
    }, Math.max(minDurationMs + 200, maxWaitMs))

    return () => {
      spinAnim.stop()
      clearTimeout(minTimer)
      clearTimeout(maxTimer)
    }
  }, [bodyOpacity, headerOpacity, headerTranslateY, maxWaitMs, minDurationMs, spinValue])

  // Selesaikan transisi segera setelah data awal siap dan durasi minimum terpenuhi
  useEffect(() => {
    if (isReady && minElapsedRef.current) {
      triggerExit.current()
    }
  }, [isReady])

  const spinRotate = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  })

  const roleText = role.toUpperCase()
  const companyText = companyName?.trim() || 'Ruang Kerja SiDANDI'

  return (
    <Animated.View
      style={[
        styles.overlay,
        { backgroundColor: theme.background, opacity: overlayOpacity },
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel="Menyiapkan ruang kerja SiDANDI"
    >
      {/* 1. Header Identitas (Tengah Atas) */}
      <Animated.View
        style={[
          styles.header,
          {
            opacity: headerOpacity,
            transform: [{ translateY: headerTranslateY }],
          },
        ]}
      >
        <View style={[styles.logoBox, { borderColor: theme.border }]}>
          <Image source={LOGO_SIDANDI} style={styles.logoImg} resizeMode="contain" />
        </View>
        <View style={styles.brandRow}>
          <Text style={[styles.brandText, { color: theme.text }]}>SiDANDI</Text>
          <View style={[styles.mobileBadge, { backgroundColor: theme.primary }]}>
            <Text style={[styles.mobileBadgeText, { color: theme.primaryText }]}>MONITOR</Text>
          </View>
        </View>
        <Text style={[styles.subIdentity, { color: theme.textMuted }]} numberOfLines={1}>
          {roleText} · {companyText}
        </Text>
      </Animated.View>

      {/* 2. Indikator Proses (Tengah) */}
      <Animated.View style={[styles.centerBlock, { opacity: bodyOpacity }]}>
        <View style={styles.spinnerWrap}>
          <View style={[styles.spinnerTrack, { borderColor: theme.border }]} />
          <Animated.View
            style={[
              styles.spinnerArc,
              {
                borderTopColor: theme.primary,
                borderRightColor: theme.primarySoft,
                transform: [{ rotate: spinRotate }],
              },
            ]}
          />
        </View>
        <Text style={[styles.statusText, { color: theme.text }]}>
          Menyiapkan ruang kerja Anda...
        </Text>

        {/* 3. Skeleton Preview Card (Meniru struktur Beranda) */}
        <View style={styles.skeletonStack}>
          <View style={styles.kpiRow}>
            {[0, 1].map((idx) => (
              <View
                key={idx}
                style={[
                  styles.kpiCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <SkeletonBox width="58%" height={10} borderRadius={4} />
                <SkeletonBox width="42%" height={22} borderRadius={6} />
              </View>
            ))}
          </View>

          {[0, 1].map((idx) => (
            <View
              key={idx}
              style={[
                styles.previewCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.previewCardTop}>
                <SkeletonBox width={idx === 0 ? '64%' : '56%'} height={13} borderRadius={5} />
                <SkeletonBox width={46} height={18} borderRadius={5} />
              </View>
              <SkeletonBox width={idx === 0 ? '48%' : '42%'} height={10} borderRadius={4} />
            </View>
          ))}
        </View>
      </Animated.View>

      {/* 4. Teks Footer */}
      <Animated.View style={[styles.footer, { opacity: bodyOpacity }]}>
        <Text style={[styles.footerText, { color: theme.textMuted }]}>
          Memuat data... mohon tunggu sebentar.
        </Text>
      </Animated.View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 52,
    paddingBottom: 28,
  },
  header: {
    alignItems: 'center',
    gap: 6,
  },
  logoBox: {
    width: 58,
    height: 58,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#FFFFFF',
    padding: 3,
    overflow: 'hidden',
    marginBottom: 4,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandText: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  mobileBadge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  mobileBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  subIdentity: {
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 14,
  },
  spinnerWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerTrack: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
  },
  spinnerArc: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  statusText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.1,
    marginBottom: 8,
  },
  skeletonStack: {
    width: '100%',
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  previewCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 9,
  },
  previewCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 12,
  },
  footerText: {
    fontSize: 12,
    opacity: 0.8,
  },
})
