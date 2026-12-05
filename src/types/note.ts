export type ReminderStatus =
  | 'none'
  | 'scheduled'
  | 'sent'
  | 'snoozed'
  | 'dismissed';

export interface Note {
  id: string;
  userId: string;
  title: string;
  content: string;
  reminderTime: Date | null;
  reminderSent: boolean;
  reminderStatus: ReminderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface NoteInput {
  title: string;
  content: string;
  reminderTime: Date | null;
}

export interface ActiveReminderAlert {
  noteId: string;
  title: string;
  body: string;
}

