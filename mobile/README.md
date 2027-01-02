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
For iOS, also set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` to the iOS OAuth client for `com.pedeo`.
For Android, register `com.pedeo` and the signing certificate's SHA-1 in the same Google Cloud project.

With Users running locally, the default URL is `http://127.0.0.1:8082` on the iOS simulator and `http://10.0.2.2:8082` on the Android emulator.
Set `EXPO_PUBLIC_USERS_API_URL` to a reachable API URL for physical devices and to an HTTPS URL for release builds.

Google sign-in requires a development build. Run `npx expo run:ios` or `npx expo run:android` to build and install it, then use `npm run dev` to start Metro.
For email login, run Users, its outbox worker, Messages and its delivery worker with the settings in [the services guide](../services/README.md). Set `MESSAGES_HTTP_PORT=18081` in `services/.env` if Metro is using port 8081. Enter an email address and tap the arrow at the right of the field. Typing or pasting the six-digit code signs you in automatically. The code expires after five minutes. Choose **Reenviar código** to request a new one from the verification screen.

## Delivery orders

The cart saves edits in MMKV. Checkout saves each restaurant order before posting it to Orders. Open the cart to retry after a connection failure or an app restart. Each attempt uses the original items, address, delivery fee and idempotency key. A receipt with HTTP 201 (creation) or HTTP 200 (idempotent replay) removes that order from local storage.

Orders uses port 8080 on the local simulator or emulator. Set `EXPO_PUBLIC_ORDERS_API_URL` for a physical device or an HTTPS release endpoint. The native client needs a rebuild after installing MMKV.

The home screen lists stores from `GET /stores`. In development, `EXPO_PUBLIC_STORE_API_PORT` defaults to 8083. Match it to the port published by Store in Docker Compose. Use `EXPO_PUBLIC_STORE_API_URL` for a physical device or an HTTPS release endpoint.

## Push notifications

The native Home screen requests notification permission after sign-in. It registers the device with `PUT /devices` for either decision and refreshes the registration when the Firebase token or system permission changes. The registration records a null token when permission is denied or a token is pending.

EAS Build reads the Firebase client files for `com.pedeo` from two project environment variables of type `file`. Android uses `GOOGLE_SERVICES_JSON` and iOS uses `GOOGLE_SERVICE_INFO_PLIST`.

For local native builds, place the Firebase client files at `mobile/google-services.json` and `mobile/GoogleService-Info.plist`. Git ignores both files. Run `npx expo prebuild` from `mobile` to copy them into the native projects, then rebuild the development client.

Enable Push Notifications for the Apple App ID and configure the APNs authentication key in Firebase Cloud Messaging to receive notifications on iOS.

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
