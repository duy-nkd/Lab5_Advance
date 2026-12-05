import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import type { User } from '@react-native-firebase/auth';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { NoteDetailScreen } from './src/screens/NoteDetailScreen';
import {
  configureGoogleSignIn,
  subscribeAuthState,
  syncUserProfileAndFcmToken,
} from './src/services/authService';
import {
  dismissNoteReminder,
  snoozeNoteReminder,
  subscribeToUserNotes,
} from './src/services/noteService';
import {
  displayReminderNotification,
  requestNotificationPermissions,
  subscribeForegroundNotifications,
  subscribeTokenRefresh,
} from './src/services/notificationService';
import type { ActiveReminderAlert, Note } from './src/types/note';
import { DEFAULT_SNOOZE_MINUTES } from './src/config/firebaseConfig';
import { formatDateTime } from './src/utils/dateUtils';

type AuthRoute = 'login' | 'register';
type AppRoute = { name: 'home' } | { name: 'detail'; note: Note | null };

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <AppRoot />
    </SafeAreaProvider>
  );
}

function AppRoot() {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authRoute, setAuthRoute] = useState<AuthRoute>('login');
  const [appRoute, setAppRoute] = useState<AppRoute>({ name: 'home' });

  const [notes, setNotes] = useState<Note[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);

  const [activeAlert, setActiveAlert] = useState<ActiveReminderAlert | null>(
    null,
  );
  const alertedRemindersRef = useRef<Set<string>>(new Set());
  const notesRef = useRef<Note[]>([]);
  notesRef.current = notes;

  useEffect(() => {
    configureGoogleSignIn();
    requestNotificationPermissions().catch(() => { });

    const unsubAuth = subscribeAuthState(nextUser => {
      setUser(nextUser);
      setInitializing(false);
      if (!nextUser) {
        setNotes([]);
        setAppRoute({ name: 'home' });
        setAuthRoute('login');
        alertedRemindersRef.current.clear();
      }
    });

    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!user) {
      return;
    }

    setNotesLoading(true);
    syncUserProfileAndFcmToken(user).catch(err =>
      console.warn('[UserSync] Initial sync failed:', err),
    );

    const unsubToken = subscribeTokenRefresh(token => {
      syncUserProfileAndFcmToken(user, token).catch(() => { });
    });

    const unsubNotes = subscribeToUserNotes(
      user.uid,
      fetchedNotes => {
        setNotes(fetchedNotes);
        setNotesLoading(false);
      },
      err => {
        setNotesLoading(false);
        Alert.alert('Firestore Error', err.message);
      },
    );

    return () => {
      unsubToken();
      unsubNotes();
    };
  }, [user]);

  useEffect(() => {
    const unsubNotifications = subscribeForegroundNotifications({
      onReminderDelivered: alert => {
        setActiveAlert(alert);
      },
      onOpenNote: noteId => {
        const found = notesRef.current.find(n => n.id === noteId);
        if (found) {
          setAppRoute({ name: 'detail', note: found });
        }
      },
    });
    return unsubNotifications;
  }, []);

  // Foreground watcher ensures due reminders surface promptly with Snooze/Dismiss controls
  useEffect(() => {
    if (!user) {
      return;
    }

    const checkForegroundDue = () => {
      const now = Date.now();
      for (const note of notesRef.current) {
        if (
          !note.reminderTime ||
          note.reminderStatus === 'dismissed' ||
          note.reminderStatus === 'none'
        ) {
          continue;
        }
        const key = `${note.id}-${note.reminderTime.getTime()}`;
        if (
          note.reminderTime.getTime() <= now &&
          !alertedRemindersRef.current.has(key)
        ) {
          alertedRemindersRef.current.add(key);
          const body = note.content.trim() || 'Your scheduled note reminder is due.';
          displayReminderNotification({
            noteId: note.id,
            title: note.title,
            body,
          }).catch(() => { });
          setActiveAlert({
            noteId: note.id,
            title: note.title,
            body,
          });
          break;
        }
      }
    };

    const interval = setInterval(checkForegroundDue, 10000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (user && appRoute.name === 'detail') {
          setAppRoute({ name: 'home' });
          return true;
        }
        if (!user && authRoute === 'register') {
          setAuthRoute('login');
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [user, appRoute, authRoute]);

  const handleModalSnooze = async (minutes: number) => {
    if (!activeAlert) {
      return;
    }
    const target = activeAlert;
    setActiveAlert(null);
    try {
      const nextTime = await snoozeNoteReminder(
        { id: target.noteId, title: target.title, content: target.body },
        minutes,
      );
      Alert.alert(
        'Reminder Snoozed',
        `"${target.title}" snoozed until ${formatDateTime(nextTime)}.`,
      );
    } catch (error) {
      Alert.alert(
        'Snooze Failed',
        error instanceof Error ? error.message : 'Unable to snooze reminder.',
      );
    }
  };

  const handleModalDismiss = async () => {
    if (!activeAlert) {
      return;
    }
    const target = activeAlert;
    setActiveAlert(null);
    try {
      await dismissNoteReminder(target.noteId);
    } catch (error) {
      console.warn('[Reminder] Dismiss failed:', error);
    }
  };

  const handleModalOpenNote = () => {
    if (!activeAlert) {
      return;
    }
    const found = notes.find(n => n.id === activeAlert.noteId);
    setActiveAlert(null);
    if (found) {
      setAppRoute({ name: 'detail', note: found });
    }
  };

  if (initializing) {
    return (
      <SafeAreaView style={styles.splash}>
        <ActivityIndicator size="large" color="#F38CE9" />
        <Text style={styles.splashText}>Taking- Note</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {!user ? (
        authRoute === 'login' ? (
          <LoginScreen onNavigateToRegister={() => setAuthRoute('register')} />
        ) : (
          <RegisterScreen onNavigateToLogin={() => setAuthRoute('login')} />
        )
      ) : appRoute.name === 'home' ? (
        <HomeScreen
          user={user}
          notes={notes}
          loading={notesLoading}
          onCreateNote={() => setAppRoute({ name: 'detail', note: null })}
          onSelectNote={note => setAppRoute({ name: 'detail', note })}
        />
      ) : (
        <NoteDetailScreen
          userId={user.uid}
          note={appRoute.note}
          onBack={() => setAppRoute({ name: 'home' })}
        />
      )}

      <Modal
        visible={activeAlert !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveAlert(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.reminderModal}>
            <Text style={styles.modalTag}>REMINDER DUE</Text>
            <Text style={styles.modalTitle}>{activeAlert?.title}</Text>
            <Text style={styles.modalBody}>{activeAlert?.body}</Text>

            <View style={styles.modalRow}>
              <TouchableOpacity
                style={styles.snoozeBtn}
                onPress={() => handleModalSnooze(DEFAULT_SNOOZE_MINUTES)}>
                <Text style={styles.snoozeBtnText}>
                  Snooze {DEFAULT_SNOOZE_MINUTES}m
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.snoozeBtn}
                onPress={() => handleModalSnooze(15)}>
                <Text style={styles.snoozeBtnText}>Snooze 15m</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalRow}>
              <TouchableOpacity
                style={styles.openNoteBtn}
                onPress={handleModalOpenNote}>
                <Text style={styles.openNoteBtnText}>Open Note</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dismissBtn}
                onPress={handleModalDismiss}>
                <Text style={styles.dismissBtnText}>Dismiss</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  splash: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashText: {
    marginTop: 14,
    fontSize: 20,
    fontWeight: '800',
    color: '#3F3D46',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 15, 30, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  reminderModal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    borderWidth: 2,
    borderColor: '#F38CE9',
  },
  modalTag: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#C73AB9',
    letterSpacing: 1,
    marginBottom: 6,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#2B2834',
    marginBottom: 8,
  },
  modalBody: {
    fontSize: 14.5,
    color: '#5E5A6B',
    lineHeight: 21,
    marginBottom: 18,
  },
  modalRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  snoozeBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#FFF3DF',
    alignItems: 'center',
  },
  snoozeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#AE6300',
  },
  openNoteBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F38CE9',
    alignItems: 'center',
  },
  openNoteBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dismissBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F2F1F6',
    alignItems: 'center',
  },
  dismissBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#5B5768',
  },
});
