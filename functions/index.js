const { onSchedule } = require('firebase-functions/v2/scheduler');
const {
  onDocumentCreated,
  onDocumentUpdated,
} = require('firebase-functions/v2/firestore');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();

const db = admin.firestore();
const messaging = admin.messaging();

/**
 * Helper to fetch a user's registered FCM tokens and prune invalid ones after send.
 */
async function sendToUserTokens(userId, payload) {
  const userRef = db.collection('users').doc(userId);
  const userSnap = await userRef.get();

  if (!userSnap.exists) {
    logger.info(`No user document found for userId=${userId}`);
    return { sentCount: 0 };
  }

  const tokens = Array.isArray(userSnap.data()?.fcmTokens)
    ? userSnap.data().fcmTokens.filter(Boolean)
    : [];

  if (tokens.length === 0) {
    logger.info(`No FCM tokens registered for userId=${userId}`);
    return { sentCount: 0 };
  }

  const response = await messaging.sendEachForMulticast({
    tokens,
    ...payload,
  });

  const invalidTokens = [];
  response.responses.forEach((res, idx) => {
    if (!res.success && res.error) {
      const code = res.error.code;
      if (
        code === 'messaging/invalid-registration-token' ||
        code === 'messaging/registration-token-not-registered'
      ) {
        invalidTokens.push(tokens[idx]);
      }
    }
  });

  if (invalidTokens.length > 0) {
    await userRef.update({
      fcmTokens: admin.firestore.FieldValue.arrayRemove(...invalidTokens),
    });
    logger.info(
      `Pruned ${invalidTokens.length} stale FCM token(s) for userId=${userId}`,
    );
  }

  return {
    sentCount: response.successCount,
    failureCount: response.failureCount,
  };
}

/**
 * Scheduled Cloud Function:
 * Periodically checks Firestore every minute for due user-specific reminders
 * and sends FCM push notifications to the note owner.
 */
exports.checkDueReminders = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'Asia/Ho_Chi_Minh',
  },
  async () => {
    const now = admin.firestore.Timestamp.now();

    const dueNotesSnap = await db
      .collection('notes')
      .where('reminderSent', '==', false)
      .where('reminderTime', '<=', now)
      .get();

    if (dueNotesSnap.empty) {
      logger.info('checkDueReminders: No due reminders found.');
      return;
    }

    logger.info(
      `checkDueReminders: Found ${dueNotesSnap.size} due note reminder(s).`,
    );

    const tasks = dueNotesSnap.docs.map(async noteDoc => {
      const note = noteDoc.data();
      const noteId = noteDoc.id;

      if (
        !note.userId ||
        note.reminderStatus === 'dismissed' ||
        note.reminderStatus === 'none'
      ) {
        await noteDoc.ref.update({
          reminderSent: true,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return;
      }

      const title = note.title || 'Note Reminder';
      const body =
        note.content && String(note.content).trim().length > 0
          ? String(note.content).trim().slice(0, 120)
          : 'You have a scheduled reminder in Taking-Note.';

      await sendToUserTokens(note.userId, {
        notification: {
          title: `Reminder: ${title}`,
          body,
        },
        data: {
          type: 'reminder',
          noteId,
          title,
          body,
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'reminders_channel',
            sound: 'default',
          },
        },
      });

      await noteDoc.ref.update({
        reminderSent: true,
        reminderStatus: 'sent',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      logger.info(
        `Sent due reminder notification for noteId=${noteId} to userId=${note.userId}`,
      );
    });

    await Promise.allSettled(tasks);
  },
);

/**
 * Firestore Trigger:
 * Sends an FCM push notification to the owner whenever a new note is created.
 */
exports.onNoteCreated = onDocumentCreated('notes/{noteId}', async event => {
  const snapshot = event.data;
  if (!snapshot) {
    return;
  }

  const note = snapshot.data();
  const noteId = event.params.noteId;

  if (!note.userId) {
    return;
  }

  const title = note.title || 'Untitled Note';
  const body =
    note.content && String(note.content).trim().length > 0
      ? `"${title}" — ${String(note.content).trim().slice(0, 80)}`
      : `Note "${title}" was added to your account.`;

  await sendToUserTokens(note.userId, {
    notification: {
      title: 'New Note Added',
      body,
    },
    data: {
      type: 'new_note',
      noteId,
      title,
      body,
    },
    android: {
      priority: 'high',
      notification: {
        channelId: 'notes_channel',
        sound: 'default',
      },
    },
  });

  logger.info(
    `Sent new-note notification for noteId=${noteId} to userId=${note.userId}`,
  );
});

/**
 * Firestore Trigger:
 * Logs reminder edits, snoozes, and dismissals for observability.
 */
exports.onNoteReminderUpdated = onDocumentUpdated(
  'notes/{noteId}',
  async event => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after) {
      return;
    }

    if (
      before.reminderStatus !== after.reminderStatus ||
      before.reminderTime?.toMillis?.() !== after.reminderTime?.toMillis?.()
    ) {
      logger.info(
        `Reminder updated for noteId=${event.params.noteId}: ` +
        `status=${before.reminderStatus}->${after.reminderStatus}, ` +
        `reminderSent=${after.reminderSent}`,
      );
    }
  },
);
