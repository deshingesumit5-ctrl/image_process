import React, { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/auth';
import { AuthStack, MainShell } from './src/navigation';
import { COLORS, FONT_FAMILY, RADII, SHADOWS } from './src/theme';

const RCD_LOGO = require('./assets/applogo.png');

const NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: COLORS.bg,
  },
};

function resolveLogoWebHref() {
  try {
    if (typeof RCD_LOGO === 'string') return RCD_LOGO;
    if (RCD_LOGO && typeof RCD_LOGO === 'object') {
      if (typeof RCD_LOGO.uri === 'string') return RCD_LOGO.uri;
      if (typeof RCD_LOGO.default === 'string') return RCD_LOGO.default;
    }
    const resolved = Image.resolveAssetSource?.(RCD_LOGO);
    if (resolved?.uri) return resolved.uri;
  } catch {}
  return '/favicon.png';
}

function WelcomeSplashScreen() {
  return (
    <View style={styles.splashRoot}>
      <View style={styles.splashCard}>
        <View style={styles.splashLogoWrap}>
          <Image
            source={RCD_LOGO}
            style={styles.splashLogo}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.splashBrand}>RCD GROUP</Text>
        <Text style={styles.splashWelcome}>
          Welcome to Image Processing System
        </Text>
        <Text style={styles.splashSub}>
          Catalog Management & Studio Background Processing
        </Text>
      </View>
    </View>
  );
}

function Root() {
  const { token, bootstrapping } = useAuth();
  const [showWelcome, setShowWelcome] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowWelcome(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  if (bootstrapping || showWelcome) {
    return <WelcomeSplashScreen />;
  }
  return token ? <MainShell /> : <AuthStack />;
}

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const logoHref = `${resolveLogoWebHref()}?v=rcd-logo`;
    document.title = 'RCD Group · Image Processing System';
    const existingIcons = document.querySelectorAll(
      'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]'
    );
    existingIcons.forEach((el) => el.parentNode?.removeChild(el));

    ['icon', 'shortcut icon', 'apple-touch-icon'].forEach((rel) => {
      const link = document.createElement('link');
      link.rel = rel;
      link.type = 'image/png';
      link.href = logoHref;
      document.head.appendChild(link);
    });
  }, []);

  return (
    <SafeAreaProvider style={{ backgroundColor: COLORS.bg }}>
      <AuthProvider>
        <NavigationContainer theme={NAV_THEME}>
          <StatusBar style="dark" />
          <Root />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashRoot: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 38,
    paddingHorizontal: 28,
    alignItems: 'center',
    ...SHADOWS.floating,
  },
  splashLogoWrap: {
    width: 128,
    height: 128,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    marginBottom: 18,
    ...SHADOWS.soft,
  },
  splashLogo: {
    width: 104,
    height: 104,
  },
  splashBrand: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryText,
    letterSpacing: 1.4,
    marginBottom: 8,
    fontFamily: FONT_FAMILY,
  },
  splashWelcome: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.textDark,
    textAlign: 'center',
    lineHeight: 28,
    fontFamily: FONT_FAMILY,
  },
  splashSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
    fontFamily: FONT_FAMILY,
  },
});
