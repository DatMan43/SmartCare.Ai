# SmartCare AI mobile app

This Expo app has native React Native screens for patient, doctor, and administrator accounts. Patient tools include care search, symptom check-ins and history, appointments, AI chat, health articles, direct messaging with text, voice notes, photos, videos, and audio/video calls, plus profile editing. Doctor tools include patient appointment decisions, availability management, direct messages/calls, and profile editing. Administrators have the live dashboard counts and user-account management. It connects to the same Django API and database as the website, so accounts, profile data, appointments, messages, articles, and check-ins are shared rather than separately stored in the app. It does not display the website inside a WebView. The phone and development computer must be on the same trusted Wi-Fi network for local testing.

## Push notifications

The iOS and Android apps can register this device for Expo Push Service notifications. Enable or disable notifications in **Profile** after signing in. Alerts are sent for new direct messages, appointment requests, and appointment status changes. Notification text is intentionally generic and never includes message content, symptoms, or appointment reasons. Tapping a message alert opens Messages; tapping an appointment alert opens Visits. Signing out unregisters the current device token.

Remote delivery requires valid platform push credentials configured for the linked Expo project: an APNs key for iOS and FCM v1 credentials for Android. Configure them with `npx eas-cli@latest credentials` (Apple push credentials require an Apple Developer account). For local iOS Simulator push testing, iOS 16 or later is supported; build the simulator-specific development client with:

```sh
cd mobile
npx eas-cli@latest build --profile development-simulator --platform ios
```

Install that build, start the development server with `npx expo start --dev-client --lan`, sign in, and enable notifications in **Profile**. To verify the token and delivery independently of SmartCare events, use Expo's push notification tool at https://expo.dev/notifications with the device's Expo push token. Treat the token as private; do not post it in issues or logs. For Android, use an Android device or emulator with Google Play services and configure FCM v1 credentials first. A locally compiled simulator build may not have the provisioning needed for remote push; rebuild after configuring credentials. The website does not currently send browser push notifications; its in-page screen-reader announcements are separate.

## Live voice calls

The Messages tab uses a mobile chat/inbox interface and shared Django messaging API. Patient and assigned doctor can exchange text, voice notes, photos, and videos. It can place or receive audio and video calls between a patient and their assigned active, verified doctor. Both people need to be signed in, have the same conversation, and keep SmartCare open to receive an incoming call. Incoming calls play the bundled SmartCare tone and vibration until answered or declined. For a simple local presentation, set `SMARTCARE_LOCAL_CALLS=True` in `backend/.env`, keep both devices on the same trusted Wi-Fi network, and run the backend on `0.0.0.0:8000`. Local mode uses direct WebRTC candidates and needs no paid TURN service. Configure `TURN_SERVER_URLS` and `TURN_SHARED_SECRET` only when calls must work across restrictive or remote networks.

Live calling uses native WebRTC and is **not supported in Expo Go**. Expo Go can be used to preview the other screens, but call controls need a custom SmartCare development build. After adding or changing the WebRTC package/plugin, build and install the app again:

```sh
cd mobile
npx expo run:ios
# or
npx expo run:android
```

For a device-installable Android APK, use the EAS `preview` build instructions below. Rebuild the app after native dependency or config-plugin changes; restarting `npm start` alone cannot add native WebRTC to an already-installed app.

To rebuild an installable app with EAS:

```sh
cd mobile
npx eas-cli@latest build --profile development --platform android
# For an iPhone development install:
npx eas-cli@latest build --profile development --platform ios
```

## Install the Android app (APK)

An Android phone installs an `.apk` file; it does not install the iOS/Xcode project. This project has an EAS `preview` profile that builds an installable APK. The app still needs a reachable public SmartCare website and API; the development URL on your computer will not work away from the same Wi-Fi.

1. Deploy the frontend and backend to public HTTPS addresses first. Do not use `localhost` or a private Wi-Fi address for a phone app you want to use anywhere.
2. Install the EAS command-line tool through `npx`, sign in to your Expo account, and link this project:

```sh
npx eas-cli@latest login
npx eas-cli@latest build:configure
```

3. Set the deployed backend API URL as the preview build environment variable (include `/api`):

```sh
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://YOUR-PUBLIC-SMARTCARE-API/api --environment preview --visibility plaintext
```

4. From the project root, build the APK:

```sh
cd mobile
npx eas-cli@latest build --platform android --profile preview
```

On the first build, follow EAS prompts to generate Android signing credentials. When the cloud build completes, open the build link on the Android phone, download the `.apk`, and tap it to install. Android may ask you to allow installation from that browser; only install APKs from a source you trust.

For Google Play, use the `production` profile instead. It produces an `.aab` (Android App Bundle), which is intended for Play Store submission rather than direct phone installation.

This repository does not yet have the public domain or EAS account configuration, so I cannot generate a usable downloadable APK until those are provided/configured. Expo documents the APK build profile and direct-device installation flow [here](https://docs.expo.dev/build-reference/apk/).

## Requirements

- Node.js 22.13 or newer for Expo SDK 58 (or Node.js 24.3 or newer)
- Python and the backend dependencies
- A custom Expo development/preview build installed on the phone/tablet for native voice calls (Expo Go cannot load WebRTC)
- Computer and device connected to the same Wi-Fi (guest-network isolation may prevent access)

## Start from Terminal

Open two terminal windows in the project root `SmartCare.Ai`.

### Terminal 1: Django backend

```sh
cd backend
```

Activate the existing virtual environment, or create one and install requirements if this is the first run:

```sh
source .venv/bin/activate
```

Create/update `backend/.env` with the usual backend settings and include:

```env
DEBUG=True
SMARTCARE_ALLOW_LAN=True
```

Then start the API on all network interfaces:

```sh
python manage.py runserver 0.0.0.0:8000
```

`SMARTCARE_ALLOW_LAN=True` is intentionally development-only and only takes effect when `DEBUG=True`. Use it only on a trusted network and with demo data. Never use it in production.

### Terminal 2: Expo development server

```sh
cd mobile
npm install
npm start
```

`npm start` starts Expo in LAN mode for the installed SmartCare development build. Use this for native voice/video calls. To preview the rest of the app in Expo Go, run `npx expo start --go --lan` instead; calls will not work in Expo Go. The phone and computer must be on the same Wi-Fi network.

## Troubleshooting

- Confirm Django and Expo are running and the phone and computer are on the same Wi-Fi.
- If the QR code cannot connect, disable VPNs, check that the network allows devices to communicate, and allow Node/Python through the computer firewall. You can try `npx expo start --tunnel` if Expo tunnel access is available; the Django API still needs to be reachable over the network.
- If sign-in cannot reach the API, verify `SMARTCARE_ALLOW_LAN=True` is in `backend/.env`, restart Django, and confirm `DEBUG=True`.
- If Django rejects the phone's request, verify `SMARTCARE_ALLOW_LAN=True` is in `backend/.env`, restart Django, and confirm `DEBUG=True`.
- The app currently uses HTTP for local development. Do not send real patient information over an untrusted network.

## Checks

```sh
npx tsc --noEmit
npx expo-doctor
npm audit
```
