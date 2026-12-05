import { PermissionsAndroid, Platform } from 'react-native';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
  AuthorizationStatus,
  Event,
  EventType,
  TimestampTrigger,
  TriggerType,
} from '@notifee/react-native';
import {
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  getInitialNotification,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import {
  getFirestore,
  doc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from '@react-native-firebase/firestore';
import {
  DEFAULT_SNOOZE_MINUTES,
  NOTIFICATION_ACTIONS,
  NOTIFICATION_CHANNELS,
} from '../config/firebaseConfig';
import type { ActiveReminderAlert } from '../types/note';

let channelsReady = false;

export async function ensureNotificationChannels(): Promise<void> {
  if (channelsReady) {
    return;
  }

  await notifee.createChannel({
    id: NOTIFICATION_CHANNELS.NOTES,
    name: 'New Notes',
    description: 'Notifications when new notes are created',
    importance: AndroidImportance.HIGH,
    vibration: true,
    sound: 'default',
    visibility: AndroidVisibility.PUBLIC,
  });

  await notifee.createChannel({
    id: NOTIFICATION_CHANNELS.REMINDERS,
    name: 'Note Reminders',
    description: 'Scheduled note reminders with Snooze and Dismiss actions',
    importance: AndroidImportance.HIGH,
    vibration: true,
    sound: 'default',
    visibility: AndroidVisibility.PUBLIC,
  });

  channelsReady = true;
}

export async function requestNotificationPermissions(): Promise<boolean> {
  await ensureNotificationChannels();

  if (Platform.OS === 'android' && Platform.Version >= 33) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      return false;
    }
  }

  const settings = await notifee.requestPermission();
  return (
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
  );
}

export async function getDeviceFcmToken(): Promise<string | null> {
  try {
    const messaging = getMessaging();
    const token = await getToken(messaging);
    return token || null;
  } catch (error) {
    console.warn('[FCM] Unable to fetch FCM token:', error);
    return null;
  }
}

export function subscribeTokenRefresh(
  onRefresh: (token: string) => void,
): () => void {
  const messaging = getMessaging();
  return onTokenRefresh(messaging, onRefresh);
}

export async function displayNewNoteNotification(
  noteId: string,
  title: string,
  content: string,
): Promise<void> {
  await ensureNotificationChannels();

  const body =
    content.trim().length > 0
      ? `"${title}" — ${content.trim().slice(0, 80)}`
      : `Note "${title}" was added to your account.`;

  await notifee.displayNotification({
    id: `new-note-${noteId}`,
    title: 'New Note Added',
    body,
    data: {
      type: 'new_note',
      noteId,
      title,
      body,
    },
    android: {
      channelId: NOTIFICATION_CHANNELS.NOTES,
      importance: AndroidImportance.HIGH,
      pressAction: { id: 'default' },
      smallIcon: 'ic_launcher',
    },
  });
}

export async function displayReminderNotification(params: {
  noteId: string;
  title: string;
  body: string;
}): Promise<void> {
  await ensureNotificationChannels();

  const { noteId, title, body } = params;

  await notifee.displayNotification({
    id: `reminder-${noteId}`,
    title: `Reminder: ${title}`,
    body: body || 'You have a scheduled note reminder.',
    data: {
      type: 'reminder',
      noteId,
      title,
      body: body || 'You have a scheduled note reminder.',
    },
    android: {
      channelId: NOTIFICATION_CHANNELS.REMINDERS,
      importance: AndroidImportance.HIGH,
      pressAction: { id: 'default' },
      smallIcon: 'ic_launcher',
      autoCancel: false,
      actions: [
        {
          title: `Snooze ${DEFAULT_SNOOZE_MINUTES}m`,
          pressAction: { id: NOTIFICATION_ACTIONS.SNOOZE },
        },
        {
          title: 'Dismiss',
          pressAction: { id: NOTIFICATION_ACTIONS.DISMISS },
        },
      ],
    },
  });
}

export async function scheduleLocalReminderTrigger(params: {
  noteId: string;
  title: string;
  content: string;
  reminderTime: Date;
}): Promise<void> {
  await ensureNotificationChannels();
  const { noteId, title, content, reminderTime } = params;

  await cancelLocalReminderTrigger(noteId);

  const fireTimestamp = reminderTime.getTime();
  if (fireTimestamp <= Date.now() + 1000) {
    return;
  }

  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: fireTimestamp,
    alarmManager: {
      allowWhileIdle: true,
    },
  };

  const body =
    content.trim().length > 0
      ? content.trim().slice(0, 120)
      : 'Tap to open your note.';

  try {
    await notifee.createTriggerNotification(
      {
        id: `reminder-${noteId}`,
        title: `Reminder: ${title}`,
        body,
        data: {
          type: 'reminder',
          noteId,
          title,
          body,
        },
        android: {
          channelId: NOTIFICATION_CHANNELS.REMINDERS,
          importance: AndroidImportance.HIGH,
          pressAction: { id: 'default' },
          smallIcon: 'ic_launcher',
          autoCancel: false,
          actions: [
            {
              title: `Snooze ${DEFAULT_SNOOZE_MINUTES}m`,
              pressAction: { id: NOTIFICATION_ACTIONS.SNOOZE },
            },
            {
              title: 'Dismiss',
              pressAction: { id: NOTIFICATION_ACTIONS.DISMISS },
            },
          ],
        },
      },
      trigger,
    );
  } catch (error) {
    console.warn('[Notifee] Could not schedule exact trigger:', error);
  }
}

export async function cancelLocalReminderTrigger(
  noteId: string,
): Promise<void> {
  try {
    await notifee.cancelNotification(`reminder-${noteId}`);
    await notifee.cancelTriggerNotification(`reminder-${noteId}`);
  } catch {
    // Ignore if trigger does not exist
  }
}

async function applySnoozeInFirestore(
  noteId: string,
  title: string,
  body: string,
  minutes: number = DEFAULT_SNOOZE_MINUTES,
): Promise<void> {
  const snoozedDate = new Date(Date.now() + minutes * 60 * 1000);
  const db = getFirestore();
  await updateDoc(doc(db, 'notes', noteId), {
    reminderTime: Timestamp.fromDate(snoozedDate),
    reminderSent: false,
    reminderStatus: 'snoozed',
    updatedAt: serverTimestamp(),
  });
  await scheduleLocalReminderTrigger({
    noteId,
    title,
    content: body,
    reminderTime: snoozedDate,
  });
}

async function applyDismissInFirestore(noteId: string): Promise<void> {
  const db = getFirestore();
  await updateDoc(doc(db, 'notes', noteId), {
    reminderSent: true,
    reminderStatus: 'dismissed',
    updatedAt: serverTimestamp(),
  });
  await cancelLocalReminderTrigger(noteId);
}

export async function handleNotifeeEvent(
  event: Event,
  callbacks?: {
    onReminderDelivered?: (alert: ActiveReminderAlert) => void;
    onOpenNote?: (noteId: string) => void;
  },
): Promise<void> {
  const { type, detail } = event;
  const data = (detail.notification?.data ?? {}) as Record<string, string>;
  const noteId = data.noteId;
  const title = data.title || detail.notification?.title || 'Note Reminder';
  const body = data.body || detail.notification?.body || '';

  if (type === EventType.DELIVERED && data.type === 'reminder' && noteId) {
    callbacks?.onReminderDelivered?.({ noteId, title, body });
    return;
  }

  if (type === EventType.PRESS && noteId) {
    callbacks?.onOpenNote?.(noteId);
    return;
  }

  if (type === EventType.ACTION_PRESS && noteId) {
    const actionId = detail.pressAction?.id;
    if (actionId === NOTIFICATION_ACTIONS.SNOOZE) {
      await notifee.cancelNotification(
        detail.notification?.id || `reminder-${noteId}`,
      );
      try {
        await applySnoozeInFirestore(noteId, title, body);
      } catch (err) {
        console.warn('[Reminder] Snooze update failed:', err);
      }
    } else if (actionId === NOTIFICATION_ACTIONS.DISMISS) {
      await notifee.cancelNotification(
        detail.notification?.id || `reminder-${noteId}`,
      );
      try {
        await applyDismissInFirestore(noteId);
      } catch (err) {
        console.warn('[Reminder] Dismiss update failed:', err);
      }
    }
  }
}

export async function handleIncomingRemoteMessage(
  remoteMessage: RemoteMessage,
  onForegroundReminder?: (alert: ActiveReminderAlert) => void,
): Promise<void> {
  const data = (remoteMessage.data ?? {}) as Record<string, string>;
  const msgType = data.type || 'reminder';
  const noteId = data.noteId || remoteMessage.messageId || String(Date.now());
  const title =
    data.title ||
    remoteMessage.notification?.title ||
    'Taking-Note Notification';
  const body =
    data.body ||
    remoteMessage.notification?.body ||
    'Open Taking-Note to view details.';

  if (msgType === 'new_note') {
    await displayNewNoteNotification(noteId, title, body);
    return;
  }

  await displayReminderNotification({ noteId, title, body });
  onForegroundReminder?.({ noteId, title, body });
}

export function registerBackgroundNotificationHandlers(): void {
  const messaging = getMessaging();

  setBackgroundMessageHandler(messaging, async remoteMessage => {
    await handleIncomingRemoteMessage(remoteMessage);
  });

  notifee.onBackgroundEvent(async event => {
    await handleNotifeeEvent(event);
  });
}

export function subscribeForegroundNotifications(callbacks: {
  onReminderDelivered: (alert: ActiveReminderAlert) => void;
  onOpenNote: (noteId: string) => void;
}): () => void {
  const messaging = getMessaging();

  const unsubFcm = onMessage(messaging, async remoteMessage => {
    await handleIncomingRemoteMessage(
      remoteMessage,
      callbacks.onReminderDelivered,
    );
  });

  const unsubOpened = onNotificationOpenedApp(messaging, remoteMessage => {
    const noteId = remoteMessage.data?.noteId;
    if (typeof noteId === 'string') {
      callbacks.onOpenNote(noteId);
    }
  });

  getInitialNotification(messaging)
    .then(remoteMessage => {
      const noteId = remoteMessage?.data?.noteId;
      if (typeof noteId === 'string') {
        callbacks.onOpenNote(noteId);
      }
    })
    .catch(() => {});

  const unsubNotifee = notifee.onForegroundEvent(event => {
    handleNotifeeEvent(event, callbacks).catch(err =>
      console.warn('[Notifee] Foreground event error:', err),
    );
  });

  return () => {
    unsubFcm();
    unsubOpened();
    unsubNotifee();
  };
}

