export const GOOGLE_WEB_CLIENT_ID =
  '499400168515-s5mvgl31rh7ipjck7b0mt7ri1d0hpgag.apps.googleusercontent.com';

export const NOTIFICATION_CHANNELS = {
  NOTES: 'notes_channel',
  REMINDERS: 'reminders_channel',
} as const;

export const NOTIFICATION_ACTIONS = {
  SNOOZE: 'snooze_reminder',
  DISMISS: 'dismiss_reminder',
} as const;

export const DEFAULT_SNOOZE_MINUTES = 5;

