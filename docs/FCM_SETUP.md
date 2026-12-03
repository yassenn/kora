# Push notifications (Firebase Cloud Messaging)

The code still uses FCM: the backend sends through the FCM HTTP v1 API (`backend/core/NotificationManager.php`) and the app uses `@react-native-firebase/app` and `@react-native-firebase/messaging`.

## 1. Firebase Console
1. Create a project (or reuse one) at https://console.firebase.google.com/.
2. Add an Android app with package name **`com.android.kora`** (the `applicationId` in `mobile/android/app/build.gradle`).
3. Add an iOS app. The Xcode project currently uses the template bundle ID `org.reactjs.native.example.$(PRODUCT_NAME:rfc1034identifier)` (`mobile/ios/mobile.xcodeproj/project.pbxproj`), so set a real bundle ID in Xcode first. TODO: confirm the intended iOS bundle ID.

## 2. Mobile config files (git-ignored, never commit)
- Android: download `google-services.json` to `mobile/android/app/google-services.json`.
- iOS: download `GoogleService-Info.plist` to `mobile/ios/mobile/GoogleService-Info.plist`.

## 3. Backend
1. Firebase Console, Project Settings, Service accounts, "Generate new private key".
2. Save the file as `backend/config/firebase_credentials.json` (git-ignored via `.gitignore`).
3. Add to `backend/.env`:
```env
FIREBASE_PROJECT_ID=<FIREBASE_PROJECT_ID>
FIREBASE_SERVICE_ACCOUNT_JSON=config/firebase_credentials.json
```
The path is relative to `backend/`; `config/firebase_credentials.json` is the default if the variable is unset. Make sure the web server cannot serve this file.

## 4. Build the app
```bash
cd mobile && npm install
cd ios && pod install      # macOS only
cd .. && npm run android   # or: npm run ios
```

## How it works
1. After login the app asks for notification permission and fetches an FCM token.
2. It sends the token with `POST /api/v1/users.php` `{type: "update_fcm_token", fcm_token}` (`updateFcmToken` in `mobile/src/services/api.js`), stored on the user (`models/User.php`).
3. `Notification::addNotification` (`models/Notification.php`) and invitations (`models/Invitation.php`) call `NotificationManager::sendPushNotification`.
4. Game events go through `Notifier::send` (`core/Notifier.php`), which de-duplicates with the `push_log` table (created by `2026_11_roadmap.sql`). The cron job uses it for 2-hour reminders.

## Testing
Create a notification for a user who has a stored token and has the app in the background, by calling `Notification::addNotification` from a PHP shell that has loaded `backend/core/initialize.php`. Check `error_log` output for "FCM Error" lines.

TODO: confirm that the `users.fcm_token` column exists in your database. No file in `backend/database/` creates it (see DEPLOY.md).
