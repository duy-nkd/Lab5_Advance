# Taking-Note — Lab 5 & 6 (CSW 434: Advanced Mobile Programming)

React Native application with **Firebase Authentication** (Email/Password & Google Sign-In), **user-specific Cloud Firestore notes**, **Firebase Cloud Messaging (FCM)** + **Notifee** notifications, and **Firebase Cloud Functions** for scheduled note reminders.

## Features Implemented

1. **Firebase Authentication (`src/screens/LoginScreen.tsx`, `src/screens/RegisterScreen.tsx`, `src/services/authService.ts`)**
   - Email/Password Sign In, Registration, Forgot Password email reset, and Logout.
   - Google Sign-In configured with Android SHA-1/SHA-256 and Web Client ID on Firebase project `test-cb582`.
   - Automatic auth-state routing: shows Login/Register when logged out and Home when logged in.

2. **User-Specific Notes CRUD (`src/screens/HomeScreen.tsx`, `src/screens/NoteDetailScreen.tsx`, `src/services/noteService.ts`)**
   - Every note stores `userId`, `title`, `content`, `reminderTime`, `reminderSent`, `reminderStatus`, `createdAt`, and `updatedAt` in Firestore `notes/{noteId}`.
   - Firestore queries strictly filter by `where('userId', '==', currentUser.uid)`, backed by owner-only Security Rules (`firestore.rules`).
   - Full CRUD: Create, view, search, filter, edit, and delete notes.

3. **Reminder Scheduling & Upcoming Reminders UI**
   - Date & Time picker plus quick-schedule presets (`+1 min`, `+2 min`, `+5 min`, `+15 min`, `+1 hour`) in Note Details.
   - Edit or remove reminders at any time.
   - **Upcoming Reminders** carousel on the Home screen with live countdown badges and quick **Snooze +5m** / **Dismiss** actions.

4. **Notifications (FCM + Notifee) & Firebase Cloud Functions (`functions/index.js`)**
   - Notification on new note creation (`onNoteCreated` Cloud Function + local Notifee deduplicated notification).
   - Scheduled reminder checker (`checkDueReminders` Cloud Function running every 1 minute via `onSchedule`) sending user-specific FCM notifications + local Notifee timestamp trigger companion.
   - Foreground, background, and quit-state notification handling with **Snooze** and **Dismiss** actions directly from the notification shade or the in-app reminder alert modal.

## Running on Android Studio Pixel Emulator (`Pixel_9`)

1. Start the `Pixel_9` emulator in **Android Studio → Device Manager** (or run `emulator -avd Pixel_9`).
2. From this folder (`Lab5_Mobile`), run:
   ```bash
   npm run android
   ```
   (If Metro does not start automatically, run `npm start` in a second terminal and `adb reverse tcp:8081 tcp:8081`.)

## Firebase Configuration (`test-cb582`)

- **Android config**: `android/app/google-services.json` (package `com.takingnoteapp`, debug SHA-1 & SHA-256 registered).
- **Firestore Rules & Indexes**: Deployed from `firestore.rules` and `firestore.indexes.json`.
- **Cloud Functions (`functions/index.js`)**:
  - Local testing: `npx -y firebase-tools@latest emulators:start --only functions`
  - Production deploy (requires Firebase Blaze plan): `npx -y firebase-tools@latest deploy --only functions --project test-cb582`
