import React, { useEffect, useRef } from 'react'
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import { useApp } from '../context/AppContext.tsx'

interface SkeletonBoxProps {
  width?: DimensionValue
  height: number
  borderRadius?: number
  style?: StyleProp<ViewStyle>
}

export function SkeletonBox({ width = '100%', height, borderRadius = 8, style }: SkeletonBoxProps) {
  const { theme } = useApp()
  const opacity = useRef(new Animated.Value(0.4)).current

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.88,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.38,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    )
    anim.start()
    return () => anim.stop()
  }, [opacity])

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.surfaceAlt,
          opacity,
        },
        style,
      ]}
    />
  )
}

export function AppBootSkeleton() {
  const { theme } = useApp()

  return (
    <View style={[styles.bootRoot, { backgroundColor: theme.background }]}>
      <View style={[styles.bootTopBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={{ gap: 6 }}>
          <SkeletonBox width={116} height={18} borderRadius={6} />
          <SkeletonBox width={160} height={12} borderRadius={5} />
        </View>
        <SkeletonBox width={64} height={30} borderRadius={8} />
      </View>

      <View style={styles.bootContent}>
        <BerandaSkeleton />
      </View>

      <View style={[styles.bootBottomBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
        {[0, 1, 2, 3, 4].map((idx) => (
          <View key={idx} style={styles.bootTab}>
            <SkeletonBox width={22} height={22} borderRadius={6} />
            <SkeletonBox width={40} height={10} borderRadius={4} />
          </View>
        ))}
      </View>
    </View>
  )
}

export function BerandaSkeleton() {
  const { theme } = useApp()

  return (
    <View style={styles.stack}>
      <View style={styles.kpiGrid}>
        {[0, 1].map((idx) => (
          <View
            key={idx}
            style={[styles.kpiCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <SkeletonBox width="62%" height={12} borderRadius={5} />
            <SkeletonBox width={48} height={26} borderRadius={7} style={{ marginTop: 8 }} />
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <SkeletonBox width={140} height={15} borderRadius={6} />
          <SkeletonBox width={68} height={13} borderRadius={5} />
        </View>
        <SkeletonBox width="96%" height={12} borderRadius={5} />
        <SkeletonBox width="72%" height={12} borderRadius={5} />
      </View>

      <View style={styles.rowBetween}>
        <SkeletonBox width={155} height={15} borderRadius={6} />
        <SkeletonBox width={66} height={13} borderRadius={5} />
      </View>

      <CardListSkeleton count={4} variant="arsip" />
    </View>
  )
}

export function CardListSkeleton({
  count = 4,
  variant = 'arsip',
}: {
  count?: number
  variant?: 'arsip' | 'approval' | 'pegawai' | 'proyek'
}) {
  const { theme } = useApp()

  return (
    <View style={styles.stack}>
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[styles.rowCard, { borderBottomColor: theme.border }]}
        >
          <View style={styles.rowBetween}>
            <SkeletonBox width="66%" height={14} borderRadius={5} />
            <SkeletonBox width={58} height={18} borderRadius={5} />
          </View>

          <SkeletonBox width="80%" height={11} borderRadius={4} />

          {variant === 'arsip' && (
            <View style={styles.rowBetween}>
              <SkeletonBox width={115} height={11} borderRadius={4} />
              <SkeletonBox width={74} height={11} borderRadius={4} />
            </View>
          )}

          {variant === 'approval' && (
            <View style={styles.btnRow}>
              <SkeletonBox width="48%" height={32} borderRadius={7} />
              <SkeletonBox width="48%" height={32} borderRadius={7} />
            </View>
          )}

          {variant === 'proyek' && (
            <View style={styles.rowBetween}>
              <SkeletonBox width="84%" height={5} borderRadius={3} />
              <SkeletonBox width={30} height={11} borderRadius={4} />
            </View>
          )}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  bootRoot: { flex: 1 },
  bootTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  bootContent: { flex: 1, padding: 16 },
  bootBottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 10,
  },
  bootTab: { flex: 1, alignItems: 'center', gap: 5 },
  stack: { gap: 4 },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  card: { padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  rowCard: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  btnRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 4 },
})
