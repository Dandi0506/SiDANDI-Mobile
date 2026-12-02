import React from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'

export interface SortOption<T extends string> {
  value: T
  label: string
}

interface SortBarProps<T extends string> {
  options: readonly SortOption<T>[]
  value: T
  onChange: (next: T) => void
}

export function SortBar<T extends string>({ options, value, onChange }: SortBarProps<T>) {
  const { theme } = useApp()

  return (
    <View style={styles.row}>
      <View style={styles.labelWrap}>
        <Ionicons name="swap-vertical-outline" size={14} color={theme.textMuted} />
        <Text style={[styles.label, { color: theme.textMuted }]}>Urutkan:</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {options.map((opt) => {
          const active = opt.value === value
          return (
            <TouchableOpacity
              key={opt.value}
              onPress={() => onChange(opt.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primarySoft : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? theme.primary : theme.textMuted }]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  chips: {
    gap: 6,
    paddingVertical: 1,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
})
