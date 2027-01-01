import { Stack } from 'expo-router';

export default function UnprotectedLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
