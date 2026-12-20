import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'WallWishes',
  slug: 'wallwishes',
  scheme: 'wallwishes',
  version: '0.6.7',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'dev.jczr.wallwishes',
    supportsTablet: true,
    infoPlist: {
      NSCameraUsageDescription:
        'WallWishes uses the camera to scan organizer QR codes and capture event logos or wall backgrounds.',
      NSPhotoLibraryUsageDescription:
        'WallWishes accesses your photo library to upload event logos and showcase wall backgrounds.',
      NSAppTransportSecurity: {
        NSAllowsLocalNetworking: true,
      },
    },
  },
  android: {
    package: 'dev.jczr.wallwishes',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundImage: './assets/adaptive-background.png',
      backgroundColor: '#6944DC',
    },
    permissions: ['CAMERA'],
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-camera',
    'expo-font',
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
        },
      },
    ],
  ],
};

export default config;
