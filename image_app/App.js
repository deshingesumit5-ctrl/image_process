import React, { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/auth';
import { AuthStack, MainShell } from './src/navigation';
import { COLORS, FONT_FAMILY } from './src/theme';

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
  const { width, height } = useWindowDimensions();
  const isLaptop = width >= 768;
  const logoSize = isLaptop
    ? Math.min(280, Math.round(Math.min(width, height) * 0.36))
    : Math.min(220, Math.round(width * 0.52));

  const webBgGradient =
    Platform.OS === 'web'
      ? {
          backgroundImage:
            'linear-gradient(160deg, #FFFFFF 0%, #EEF7F0 52%, #E2F2E6 100%)',
        }
      : null;

  return (
    <View style={[styles.splashRoot, webBgGradient, { width, height }]}>
      <View style={styles.splashCenterContent}>
        <Image
          source={RCD_LOGO}
          style={{
            width: logoSize,
            height: logoSize,
            marginBottom: isLaptop ? 28 : 22,
          }}
          resizeMode="contain"
        />
        <Text
          style={[
            styles.splashBrand,
            { fontSize: isLaptop ? 16 : 14, marginBottom: isLaptop ? 12 : 8 },
          ]}
        >
          RCD GROUP
        </Text>
        <Text
          style={[
            styles.splashWelcome,
            {
              fontSize: isLaptop ? 36 : 26,
              lineHeight: isLaptop ? 46 : 34,
            },
          ]}
        >
          Welcome to Image Processing System
        </Text>
        <Text
          style={[
            styles.splashSub,
            { fontSize: isLaptop ? 16 : 14, marginTop: isLaptop ? 12 : 8 },
          ]}
        >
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
    <SafeAreaProvider style={{ backgroundColor: '#FFFFFF' }}>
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
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  splashCenterContent: {
    width: '100%',
    maxWidth: 960,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashBrand: {
    fontWeight: '800',
    color: COLORS.primaryText,
    letterSpacing: 2,
    textAlign: 'center',
    fontFamily: FONT_FAMILY,
  },
  splashWelcome: {
    fontWeight: '800',
    color: COLORS.textDark,
    textAlign: 'center',
    fontFamily: FONT_FAMILY,
  },
  splashSub: {
    color: COLORS.textMuted,
    textAlign: 'center',
    fontFamily: FONT_FAMILY,
  },
});
