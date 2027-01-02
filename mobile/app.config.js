const { Colors } = require('./src/constants/colors.ts');

module.exports = ({ config }) => {
  const nativeConfig = {
    ...config,
    ios: {
      ...config.ios,
      googleServicesFile:
        process.env.GOOGLE_SERVICE_INFO_PLIST || './GoogleService-Info.plist',
    },
    android: {
      ...config.android,
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './google-services.json',
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: Colors.light.brand,
      },
    },
    plugins: [
      ...(config.plugins ?? []),
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 76,
          backgroundColor: Colors.light.brand,
          dark: { backgroundColor: Colors.dark.background },
        },
      ],
    ],
  };
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!iosClientId) return nativeConfig;

  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(iosClientId)) {
    throw new Error(
      'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be an iOS OAuth client ID.',
    );
  }

  return {
    ...nativeConfig,
    plugins: [
      ...nativeConfig.plugins,
      [
        'react-native-nitro-google-signin',
        { iosUrlScheme: iosClientId.split('.').reverse().join('.') },
      ],
    ],
  };
};
