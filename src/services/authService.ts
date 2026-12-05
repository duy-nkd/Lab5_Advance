import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithCredential,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  onAuthStateChanged,
  type User,
} from '@react-native-firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from '@react-native-firebase/firestore';
import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config/firebaseConfig';
import { getDeviceFcmToken } from './notificationService';

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured) {
    return;
  }
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  googleConfigured = true;
}

export function subscribeAuthState(
  callback: (user: User | null) => void,
): () => void {
  const auth = getAuth();
  return onAuthStateChanged(auth, callback);
}

export async function syncUserProfileAndFcmToken(
  user: User,
  explicitToken?: string,
): Promise<void> {
  const db = getFirestore();
  const userRef = doc(db, 'users', user.uid);
  const fcmToken = explicitToken || (await getDeviceFcmToken());

  const payload: Record<string, unknown> = {
    email: user.email || '',
    displayName: user.displayName || null,
    photoURL: user.photoURL || null,
    updatedAt: serverTimestamp(),
  };

  if (fcmToken) {
    payload.fcmTokens = arrayUnion(fcmToken);
  }

  await setDoc(userRef, payload, { merge: true });
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<User> {
  const auth = getAuth();
  const credential = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );
  await syncUserProfileAndFcmToken(credential.user).catch(err =>
    console.warn('[Auth] Failed to sync profile after login:', err),
  );
  return credential.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<User> {
  const auth = getAuth();
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );

  if (displayName && displayName.trim().length > 0) {
    await updateProfile(credential.user, {
      displayName: displayName.trim(),
    });
  }

  await syncUserProfileAndFcmToken(credential.user).catch(err =>
    console.warn('[Auth] Failed to sync profile after register:', err),
  );
  return credential.user;
}

export async function signInWithGoogle(): Promise<User> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  const idToken = response.data?.idToken;
  if (!idToken) {
    throw new Error('Google Sign-In was cancelled or returned no ID token.');
  }

  const auth = getAuth();
  const googleCredential = GoogleAuthProvider.credential(idToken);
  const userCredential = await signInWithCredential(auth, googleCredential);

  await syncUserProfileAndFcmToken(userCredential.user).catch(err =>
    console.warn('[Auth] Failed to sync profile after Google login:', err),
  );
  return userCredential.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const auth = getAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  const auth = getAuth();
  const currentUser = auth.currentUser;

  if (currentUser) {
    try {
      const token = await getDeviceFcmToken();
      if (token) {
        const db = getFirestore();
        await updateDoc(doc(db, 'users', currentUser.uid), {
          fcmTokens: arrayRemove(token),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal during logout
    }
  }

  try {
    configureGoogleSignIn();
    await GoogleSignin.signOut();
  } catch {
    // Ignore if user didn't sign in with Google
  }

  await signOut(auth);
}

export function formatAuthError(error: unknown): string {
  const err = error as { code?: string; message?: string };
  switch (err?.code) {
    case 'auth/invalid-email':
      return 'Invalid email address format.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    case statusCodes.SIGN_IN_CANCELLED:
      return 'Google Sign-In was cancelled.';
    case statusCodes.IN_PROGRESS:
      return 'Google Sign-In is already in progress.';
    case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
      return 'Google Play Services are not available on this device.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}
