import React, { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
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
  const [open, setOpen] = useState(false)
  const activeOption = options.find((opt) => opt.value === value) ?? options[0]

  return (
    <>
      <View style={styles.row}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Urutkan: ${activeOption?.label ?? ''}`}
          style={[
            styles.trigger,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          <Ionicons name="swap-vertical-outline" size={14} color={theme.primary} />
          <Text style={[styles.triggerPrefix, { color: theme.textMuted }]}>Urutkan:</Text>
          <Text style={[styles.triggerValue, { color: theme.text }]} numberOfLines={1}>
            {activeOption?.label ?? ''}
          </Text>
          <Ionicons name="chevron-down" size={14} color={theme.textMuted} />
        </TouchableOpacity>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.sheet,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Urutkan Berdasarkan</Text>

            <View style={styles.optionList}>
              {options.map((opt, idx) => {
                const active = opt.value === value
                return (
                  <TouchableOpacity
                    key={opt.value}
                    activeOpacity={0.75}
                    onPress={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                    style={[
                      styles.optionRow,
                      idx < options.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: theme.border,
                      },
                      active && { backgroundColor: theme.primarySoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        { color: active ? theme.primary : theme.text },
                        active && styles.optionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {active && <Ionicons name="checkmark" size={18} color={theme.primary} />}
                  </TouchableOpacity>
                )
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  triggerPrefix: {
    fontSize: 12,
    fontWeight: '500',
  },
  triggerValue: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  optionList: {
    borderRadius: 10,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  optionText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  optionTextActive: {
    fontWeight: '700',
  },
})
