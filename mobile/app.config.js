module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!iosClientId) return config;

  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(iosClientId)) {
    throw new Error(
      'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be an iOS OAuth client ID.',
    );
  }

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      [
        'react-native-nitro-google-signin',
        { iosUrlScheme: iosClientId.split('.').reverse().join('.') },
      ],
    ],
  };
};
