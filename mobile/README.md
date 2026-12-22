# WarmMesh Volunteer

The Android app for delivery volunteers: apply, claim a delivery, collect it, report problems, report arrival, and show the code that the shelter scans. It uses the
same API, database and Cognito user pool as the website. React Native, Expo SDK 58, TypeScript and Expo Router.

Only the shelter completes a delivery. The app shows the code, and afterwards what the server recorded; nothing in it can mark a delivery as delivered.

> Tested on one Android 12 phone with a development build and the local API, from claim to the verified receipt. Not yet run against
> Cognito, with push notifications, or as a release build. See [What was tested](#what-was-tested).

## Run it on a phone, against the local API

You need Node.js 22.12 or 24, JDK 21, and the Android SDK, which comes with [Android Studio](https://developer.android.com/studio).
Set `ANDROID_HOME` to the SDK's folder. Expo Go is not enough, because push notifications need a build of the app itself.

1. On the phone, turn on Developer options and USB debugging. Connect it and accept the prompt. It must be listed as `device` by:

   ```powershell
   adb devices
   ```

2. Start the local API, as described in [the main README](../README.md#run-it-locally).

3. Let the phone reach your computer. "localhost" on a phone is the phone itself, and the local API accepts connections only from
   this computer, so forward both ports over USB. Repeat this after reconnecting the phone.

   ```powershell
   adb reverse tcp:3001 tcp:3001
   ```
   ```powershell
   adb reverse tcp:8081 tcp:8081
   ```

4. In `mobile`, install the packages and create `.env.local`:

   ```powershell
   npm install
   ```
   ```powershell
   Copy-Item .env.example .env.local
   ```

   Set these two values in it, and leave the Cognito ones empty:

   ```
   EXPO_PUBLIC_API_URL=http://localhost:3001
   EXPO_PUBLIC_AUTH_MODE=local
   ```

5. Build, install and start the app:

   ```powershell
   npm run android
   ```

   Afterwards, `npm start` is enough unless packages or `app.json` change.

Use a volunteer from the [local seed data](../backend/src/test/resources/local). Find its generated password in the local API data directory under `seed-passwords.local.json`. Keep this file private. Or create an account in the app and approve it in the portal, under
Dispatch Management, Volunteers.

An emulator should work the same way, `adb reverse` included.

**If it does not install**, some phones (realme, Xiaomi and others) also need "Install via USB" in Developer options.

**If the build fails on Windows**

- `Filename longer than 260 characters`: the native libraries' intermediate files lie too deep. Keep the project in a short folder such as `C:\wm`,
  or add a script to `init.d` in your Gradle home that sets a short `externalNativeBuild.cmake.buildStagingDirectory` for each native module.
- `clang++` runs out of memory: build for the phone only, with fewer processes. In `mobile/android`:

  ```powershell
  ./gradlew :app:assembleDebug --max-workers=2 -PreactNativeArchitectures=arm64-v8a
  ```

  Then install `app/build/outputs/apk/debug/app-debug.apk` with `adb install -r`.

**Use Cognito instead.** Set `EXPO_PUBLIC_AUTH_MODE=cognito`, and fill in the outputs `ApiUrl`, `UserPoolId` and `MobileUserPoolClientId` of the
deployed stack. The app's client has no secret. Everything in an `EXPO_PUBLIC_` variable can be read out of the app.

## Build an APK to hand out

An installed build needs a deployed API with an `https` address. Local sign-in is not part of it.

**With EAS**, Expo's build service. It needs an Expo account, and builds beyond its free allowance cost money.

1. Connect the project once:

   ```powershell
   npx eas-cli login
   ```
   ```powershell
   npx eas-cli init
   ```

   This adds a project ID to `app.json`, under `expo.extra.eas.projectId`. If it only prints the ID, add it there yourself.

2. Create the variables for the `preview` environment. Do this for `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_COGNITO_USER_POOL_ID`,
   `EXPO_PUBLIC_COGNITO_CLIENT_ID`, and `EXPO_PUBLIC_AUTH_MODE` (with the value `cognito`):

   ```powershell
   npx eas-cli env:create --environment preview --visibility plaintext --name EXPO_PUBLIC_API_URL --value https://your-api-address
   ```

3. Build. The link at the end downloads the APK.

   ```powershell
   npx eas-cli build --platform android --profile preview
   ```

| Profile | Result |
| --- | --- |
| `development` | APK with developer tools, which loads the code from your computer |
| `preview` | APK that installs directly on a phone |
| `production` | App bundle for Google Play. Nothing uploads it |

**On your own computer**, with the Android SDK and the deployed addresses in `.env.local`:

```powershell
npx expo prebuild --platform android
```
```powershell
cd android; ./gradlew assembleRelease
```

The APK is in `android/app/build/outputs/apk/release`. It is signed with a debug key: fine for testing, not for publishing. `android/` is generated
and not kept with the code.

## Push notifications

Without this setup the app works, and checks for changes every 15 to 30 seconds while it is open.

1. In the [Firebase console](https://console.firebase.google.com), create a project and add an Android app with the package name
   `com.warmmesh.volunteer`. Only its messaging is used, to reach Android; no data is stored there.
2. Download `google-services.json` into `mobile/`. It is not kept with the code. For EAS, upload it as a file variable:

   ```powershell
   npx eas-cli env:create --environment preview --visibility secret --type file --name GOOGLE_SERVICES_JSON --value ./google-services.json
   ```

3. In Firebase, under Project settings, Service accounts, create a private key. Upload it with the command below, under Google Service Account,
   for Push Notifications (FCM V1). Keep it out of this folder: it is a secret.

   ```powershell
   npx eas-cli credentials --platform android
   ```

4. Build again. The project also needs its EAS project ID, from the first step of the APK instructions.

The backend sends notifications from a Lambda function that reads the audit table's stream, so only after a change is stored. They contain no names,
addresses or phone numbers, and opening one only shows the delivery. The local API sends none.

## Check it

```powershell
npm run typecheck
```
```powershell
npm run lint
```
```powershell
npm test
```

`scripts/check.ps1` runs these too. After a change to `contracts/openapi.yaml`, run `npm run gen:types` here and in `web`; it uses the portal's copy of the generator.

## How it is put together

| Folder | Responsibility |
| --- | --- |
| `app` | One file per screen. `_layout.tsx` decides which are reachable: signed out, applicant, or approved volunteer |
| `src/features` | Queries and rules of sign-in, deliveries, reallocation, volunteers and notifications |
| `src/services` | The API client, Cognito and local sign-in, token storage, and the offline copy |
| `src/components`, `src/theme` | Shared parts, and the website's colours and typeface |
| `src/types/api.gen.ts` | Generated from the contract |

- **The server decides.** A claim, arrival, cancellation or accepted plan shows as done only once the server has said so. After a lost
  answer, trying again repeats the same `Idempotency-Key`, so it is recorded once. The app never works out stock.
- **One owner of navigation.** `DeliveryStage` opens the screen for the delivery's status, whoever changed it. Screens do not move on by themselves.
- **Offline.** The volunteer's open deliveries stay readable, because they hold the address and number needed on the way. Nothing can be changed, and no
  action is queued for later. Signing out deletes the copy.
- **Location.** Read once when the volunteer asks for distances or adds it to a problem report. Never in the background. Distances are
  straight lines; Google Maps gives the route.
- **Tokens** are kept in the phone's secure storage.
- **The QR code** comes from the server when its screen opens, and again only when the volunteer asks, because each code makes the one before it useless. It is
  kept in memory while the screen is open, and nowhere else. The countdown measures time since the code arrived, so a wrong date on the phone does not matter,
  and the server decides anyway. `react-native-qrcode-svg` draws it black on white with a margin and no logo. The app needs no camera permission.
- **Success is never assumed.** The code's screen asks for the delivery every 5 seconds. Success appears once the server says `DELIVERED`, so never without a connection.

## Limits

- After arriving, a volunteer cannot claim another delivery until the shelter has verified this one.
- A receipt can be read in the app, but not saved as a file.
- Vehicle type and capacity can be changed only by a coordinator once the application is approved.
- Two people need to sign in on two phones to see a claim refused; the server decides who was first.

## What was tested

**On a phone** (realme RMX2156, Android 12, development build, local API with demo data). The administrator's and the second volunteer's steps were sent
to the API by a script:

- Sign-in with its errors, staying signed in after the app was closed, and sign-out.
- A claim refused because another volunteer was first; a successful claim; confirmed pickup; a problem report; accepting a plan that splits the load over two
  shelters; both arrivals, up to awaiting verification. Stock and request figures were correct after each step.
- Cancelling before pickup, being unavailable, opening Google Maps and the phone app, the back button, and the location prompt.
- Verification: the code on the screen, read back from a screenshot and accepted by the server; a new code, which made the old one useless; the message after the
  shelter counted less, and a new code after the recount; the result, receipt, totals and history. Cut off from the server while the shelter confirmed, the app did not
  claim success, and showed it 4 seconds after the connection was back. The shelter's and administrator's steps were sent by a script.
- A lost answer to a claim and to an arrival: shown as not confirmed, and recorded once. The stored delivery after a restart without a connection.

**Verification, against the local API and DynamoDB Local:** 40 of 100 blankets from claim to receipt, and 30 of which 28 arrived, from the shelter's report over the
administrator's decision to the receipt. The shelter and the administrator used the website in a browser; a script made the volunteer's calls. Stock, request, on-site
supplies and receipts were correct after each step. Used, replaced and expired codes, another shelter, and confirmation by a volunteer or an administrator were refused.
The scanner read the server's code from a picture fed in as a camera stream.

**In a browser, against the local API:** sign-up and application, approval in the portal, and declining a plan.

**Not tested:** scanning a phone's screen with a real camera, other phones and Android versions, refusing the location permission, sending a position with a report, large text and screen readers on a phone,
Cognito, push notifications, release and EAS builds, and the deployed API.
