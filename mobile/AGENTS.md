Expo/React Native app (iOS + Android).

Expo APIs change per SDK. For an API not already used here, an upgrade or an API error: npx @expo/agent-cli docs:search <query>. Otherwise follow existing code.
Expo Router only. Routes in src/app/; other code outside it.
Install: npx @expo/agent-cli install <pkg> (no npm/yarn/pnpm/bun add), then npx @expo/agent-cli status to check Expo Go support.
Never hand-create or edit generated ios//android/; use app.json and config plugins.
Prefer Expo modules over third-party ones.
Before finishing code changes: npx @expo/agent-cli typecheck and npm run lint.
Simulator, smoke or screenshots: only if asked or native behavior changed.
EAS (build, submit, update): npx eas-cli@latest <command>.
Use bunx instead of npx if bun.lock exists.
Load skills only when the task needs them. Before touching Google Sign-In, read node_modules/react-native-nitro-google-signin/skills/react-native-nitro-google-signin/SKILL.md.