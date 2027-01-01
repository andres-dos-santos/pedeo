# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npm run dev
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Google sign-in on iOS and Android

The Google button sends the Google ID token to `POST /auth/google` on the Users API.
Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Web OAuth client ID used by `GOOGLE_CLIENT_ID` in `services/.env`.
For iOS, also set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` to the iOS OAuth client for `com.pedeo.mobile`.
For Android, register `com.pedeo.mobile` and the signing certificate's SHA-1 in the same Google Cloud project.

With Users running locally, the default URL is `http://127.0.0.1:8082` on the iOS simulator and `http://10.0.2.2:8082` on the Android emulator.
Set `EXPO_PUBLIC_USERS_API_URL` to a reachable API URL for physical devices and to an HTTPS URL for release builds.

Google sign-in requires a development build. Run `npx expo run:ios` or `npx expo run:android` to build and install it, then use `npm run dev` to start Metro.
The demo is available in Expo Go with `npm run dev -- --go`.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- Run `npm run lint` to lint the app or `npm run format` to format it with Biome.
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
