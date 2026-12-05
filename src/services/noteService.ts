import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  type QueryDocumentSnapshot,
} from '@react-native-firebase/firestore';
import type { Note, NoteInput, ReminderStatus } from '../types/note';
import {
  cancelLocalReminderTrigger,
  displayNewNoteNotification,
  scheduleLocalReminderTrigger,
} from './notificationService';
import { DEFAULT_SNOOZE_MINUTES } from '../config/firebaseConfig';

const NOTES_COLLECTION = 'notes';

function toDate(value: unknown): Date | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return value;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'number') {
    return new Date(value);
  }
  return null;
}

function mapDocToNote(docSnap: QueryDocumentSnapshot): Note {
  const data = docSnap.data() || {};
  const reminderTime = toDate(data.reminderTime);
  const createdAt = toDate(data.createdAt) || new Date();
  const updatedAt = toDate(data.updatedAt) || createdAt;
  const rawStatus = data.reminderStatus as ReminderStatus | undefined;

  return {
    id: docSnap.id,
    userId: String(data.userId || ''),
    title: String(data.title || 'Untitled'),
    content: String(data.content || ''),
    reminderTime,
    reminderSent: Boolean(data.reminderSent),
    reminderStatus: rawStatus || (reminderTime ? 'scheduled' : 'none'),
    createdAt,
    updatedAt,
  };
}

export function subscribeToUserNotes(
  userId: string,
  onNotesUpdate: (notes: Note[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const db = getFirestore();
  const notesQuery = query(
    collection(db, NOTES_COLLECTION),
    where('userId', '==', userId),
  );

  return onSnapshot(
    notesQuery,
    snapshot => {
      const notes = snapshot.docs
        .map(mapDocToNote)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      onNotesUpdate(notes);
    },
    error => {
      console.warn('[Firestore] Notes listener error:', error);
      onError?.(error);
    },
  );
}

export async function createNote(
  userId: string,
  input: NoteInput,
): Promise<string> {
  const db = getFirestore();
  const title = input.title.trim();
  const content = input.content.trim();
  const hasReminder = input.reminderTime !== null;

  const docRef = await addDoc(collection(db, NOTES_COLLECTION), {
    userId,
    title,
    content,
    reminderTime: input.reminderTime
      ? Timestamp.fromDate(input.reminderTime)
      : null,
    reminderSent: false,
    reminderStatus: hasReminder ? 'scheduled' : 'none',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Display confirmation notification immediately (same ID as Cloud Function FCM to avoid duplicates)
  await displayNewNoteNotification(docRef.id, title, content).catch(() => {});

  if (input.reminderTime) {
    await scheduleLocalReminderTrigger({
      noteId: docRef.id,
      title,
      content,
      reminderTime: input.reminderTime,
    });
  }

  return docRef.id;
}

export async function updateNote(
  noteId: string,
  input: NoteInput,
  previousReminderMs: number | null,
): Promise<void> {
  const db = getFirestore();
  const title = input.title.trim();
  const content = input.content.trim();
  const newReminderMs = input.reminderTime
    ? input.reminderTime.getTime()
    : null;
  const reminderChanged = newReminderMs !== previousReminderMs;

  const updatePayload: Record<string, unknown> = {
    title,
    content,
    updatedAt: serverTimestamp(),
  };

  if (input.reminderTime === null) {
    updatePayload.reminderTime = null;
    updatePayload.reminderSent = false;
    updatePayload.reminderStatus = 'none';
  } else if (reminderChanged) {
    updatePayload.reminderTime = Timestamp.fromDate(input.reminderTime);
    updatePayload.reminderSent = false;
    updatePayload.reminderStatus = 'scheduled';
  }

  await updateDoc(doc(db, NOTES_COLLECTION, noteId), updatePayload);

  if (input.reminderTime === null) {
    await cancelLocalReminderTrigger(noteId);
  } else {
    await scheduleLocalReminderTrigger({
      noteId,
      title,
      content,
      reminderTime: input.reminderTime,
    });
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  const db = getFirestore();
  await deleteDoc(doc(db, NOTES_COLLECTION, noteId));
  await cancelLocalReminderTrigger(noteId);
}

export async function clearNoteReminder(noteId: string): Promise<void> {
  const db = getFirestore();
  await updateDoc(doc(db, NOTES_COLLECTION, noteId), {
    reminderTime: null,
    reminderSent: false,
    reminderStatus: 'none',
    updatedAt: serverTimestamp(),
  });
  await cancelLocalReminderTrigger(noteId);
}

export async function snoozeNoteReminder(
  note: Pick<Note, 'id' | 'title' | 'content'>,
  minutes: number = DEFAULT_SNOOZE_MINUTES,
): Promise<Date> {
  const nextTime = new Date(Date.now() + minutes * 60 * 1000);
  const db = getFirestore();
  await updateDoc(doc(db, NOTES_COLLECTION, note.id), {
    reminderTime: Timestamp.fromDate(nextTime),
    reminderSent: false,
    reminderStatus: 'snoozed',
    updatedAt: serverTimestamp(),
  });

  await scheduleLocalReminderTrigger({
    noteId: note.id,
    title: note.title,
    content: note.content,
    reminderTime: nextTime,
  });

  return nextTime;
}

export async function dismissNoteReminder(noteId: string): Promise<void> {
  const db = getFirestore();
  await updateDoc(doc(db, NOTES_COLLECTION, noteId), {
    reminderSent: true,
    reminderStatus: 'dismissed',
    updatedAt: serverTimestamp(),
  });
  await cancelLocalReminderTrigger(noteId);
}

