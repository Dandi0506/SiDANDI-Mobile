import React from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { AppProvider, useApp } from './src/context/AppContext.tsx'
import { TopBar } from './src/components/TopBar.tsx'
import { BottomTabBar } from './src/components/BottomTabBar.tsx'
import { AppBootSkeleton } from './src/components/Skeleton.tsx'
import { PostLoginTransition } from './src/components/PostLoginTransition.tsx'
import { LoginScreen } from './src/screens/LoginScreen.tsx'
import { Setup2faScreen } from './src/screens/Setup2faScreen.tsx'
import { BerandaScreen } from './src/screens/BerandaScreen.tsx'
import { ArsipScreen } from './src/screens/ArsipScreen.tsx'
import { ApprovalScreen } from './src/screens/ApprovalScreen.tsx'
import { DirektoriScreen } from './src/screens/DirektoriScreen.tsx'
import { ProfilScreen } from './src/screens/ProfilScreen.tsx'

function RootNavigator() {
  const {
    booting,
    session,
    isTwoFaSetupLocked,
    effectiveRole,
    companyCtx,
    isOffline,
    showPostLogin,
    finishPostLogin,
    theme,
    themeMode,
    activeTab,
  } = useApp()

  if (booting) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.surface }]} edges={['top', 'bottom']}>
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
        <AppBootSkeleton />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.surface }]} edges={['top', 'bottom']}>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
      {!session ? (
        <LoginScreen />
      ) : isTwoFaSetupLocked ? (
        <Setup2faScreen />
      ) : (
        <View style={[styles.main, { backgroundColor: theme.background }]}>
          <TopBar />
          <View style={styles.screenWrap}>
            {activeTab === 'beranda' && <BerandaScreen />}
            {activeTab === 'arsip' && <ArsipScreen />}
            {activeTab === 'approval' && <ApprovalScreen />}
            {activeTab === 'direktori' && <DirektoriScreen />}
            {activeTab === 'profil' && <ProfilScreen />}
          </View>
          <BottomTabBar />
          {showPostLogin && (
            <PostLoginTransition
              role={effectiveRole}
              companyName={companyCtx?.activeCompanyName}
              isReady={Boolean(companyCtx) || isOffline}
              theme={theme}
              minDurationMs={750}
              onComplete={finishPostLogin}
            />
          )}
        </View>
      )}
    </SafeAreaView>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  main: { flex: 1 },
  screenWrap: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
