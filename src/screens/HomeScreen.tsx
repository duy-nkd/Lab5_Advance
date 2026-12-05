import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { User } from '@react-native-firebase/auth';
import type { Note } from '../types/note';
import {
  deleteNote,
  dismissNoteReminder,
  snoozeNoteReminder,
} from '../services/noteService';
import { signOutUser } from '../services/authService';
import { formatDateTime, formatRelativeCountdown } from '../utils/dateUtils';
import { DEFAULT_SNOOZE_MINUTES } from '../config/firebaseConfig';

interface HomeScreenProps {
  user: User;
  notes: Note[];
  loading: boolean;
  onCreateNote: () => void;
  onSelectNote: (note: Note) => void;
}

type FilterMode = 'all' | 'reminders';

export function HomeScreen({
  user,
  notes,
  loading,
  onCreateNote,
  onSelectNote,
}: HomeScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const upcomingReminders = useMemo(() => {
    return notes
      .filter(
        n =>
          n.reminderTime !== null &&
          n.reminderStatus !== 'dismissed' &&
          n.reminderStatus !== 'none',
      )
      .sort(
        (a, b) =>
          (a.reminderTime?.getTime() || 0) - (b.reminderTime?.getTime() || 0),
      );
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter(note => {
      if (filter === 'reminders' && !note.reminderTime) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q)
      );
    });
  }, [notes, searchQuery, filter]);

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await signOutUser();
          } catch (error) {
            Alert.alert(
              'Logout Error',
              error instanceof Error ? error.message : 'Unable to sign out.',
            );
          } finally {
            setLoggingOut(false);
          }
        },
      },
    ]);
  };

  const handleDeleteNote = (note: Note) => {
    Alert.alert(
      'Delete Note',
      `Delete "${note.title}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteNote(note.id);
            } catch (error) {
              Alert.alert(
                'Delete Failed',
                error instanceof Error
                  ? error.message
                  : 'Could not delete note.',
              );
            }
          },
        },
      ],
    );
  };

  const handleQuickSnooze = async (note: Note) => {
    try {
      const nextTime = await snoozeNoteReminder(note, DEFAULT_SNOOZE_MINUTES);
      Alert.alert(
        'Reminder Snoozed',
        `"${note.title}" snoozed until ${formatDateTime(nextTime)}.`,
      );
    } catch (error) {
      Alert.alert(
        'Snooze Failed',
        error instanceof Error ? error.message : 'Could not snooze reminder.',
      );
    }
  };

  const handleQuickDismiss = async (note: Note) => {
    try {
      await dismissNoteReminder(note.id);
    } catch (error) {
      Alert.alert(
        'Dismiss Failed',
        error instanceof Error ? error.message : 'Could not dismiss reminder.',
      );
    }
  };

  const displayName =
    user.displayName || user.email?.split('@')[0] || 'Note User';
  const initials = displayName.slice(0, 2).toUpperCase();

  const renderReminderBadge = (note: Note) => {
    if (!note.reminderTime) {
      return null;
    }

    const countdown = formatRelativeCountdown(note.reminderTime, nowMs);
    const isDismissed = note.reminderStatus === 'dismissed';
    const isSnoozed = note.reminderStatus === 'snoozed';

    let badgeStyle = styles.badgeScheduled;
    let textStyle = styles.badgeTextScheduled;
    let label = formatDateTime(note.reminderTime);

    if (isDismissed) {
      badgeStyle = styles.badgeDismissed;
      textStyle = styles.badgeTextDismissed;
      label = `Dismissed · ${label}`;
    } else if (countdown.isDue) {
      badgeStyle = styles.badgeDue;
      textStyle = styles.badgeTextDue;
      label = `${countdown.label} · ${label}`;
    } else if (isSnoozed) {
      badgeStyle = styles.badgeSnoozed;
      textStyle = styles.badgeTextSnoozed;
      label = `Snoozed · ${countdown.label}`;
    } else {
      label = `${countdown.label} · ${label}`;
    }

    return (
      <View style={[styles.reminderBadge, badgeStyle]}>
        <Text style={[styles.reminderBadgeText, textStyle]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  };

  const renderHeader = () => (
    <View>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search your notes..."
          placeholderTextColor="#8B8896"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Text style={styles.clearSearchText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[
            styles.filterChip,
            filter === 'all' && styles.filterChipActive,
          ]}
          onPress={() => setFilter('all')}>
          <Text
            style={[
              styles.filterChipText,
              filter === 'all' && styles.filterChipTextActive,
            ]}>
            All Notes ({notes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterChip,
            filter === 'reminders' && styles.filterChipActive,
          ]}
          onPress={() => setFilter('reminders')}>
          <Text
            style={[
              styles.filterChipText,
              filter === 'reminders' && styles.filterChipTextActive,
            ]}>
            With Reminders ({upcomingReminders.length})
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Upcoming Reminders</Text>
        <Text style={styles.sectionCount}>{upcomingReminders.length}</Text>
      </View>

      {upcomingReminders.length === 0 ? (
        <View style={styles.emptyReminderCard}>
          <Text style={styles.emptyReminderTitle}>No upcoming reminders</Text>
          <Text style={styles.emptyReminderSub}>
            Open any note or create a new one to schedule a reminder.
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.remindersScroll}>
          {upcomingReminders.map(item => {
            const countdown = formatRelativeCountdown(
              item.reminderTime!,
              nowMs,
            );
            return (
              <TouchableOpacity
                key={`rem-${item.id}`}
                style={[
                  styles.reminderCard,
                  countdown.isDue && styles.reminderCardDue,
                ]}
                onPress={() => onSelectNote(item)}
                activeOpacity={0.85}>
                <View style={styles.reminderCardTop}>
                  <View
                    style={[
                      styles.countdownPill,
                      countdown.isDue
                        ? styles.countdownPillDue
                        : styles.countdownPillUpcoming,
                    ]}>
                    <Text
                      style={[
                        styles.countdownText,
                        countdown.isDue
                          ? styles.countdownTextDue
                          : styles.countdownTextUpcoming,
                      ]}>
                      {countdown.label}
                    </Text>
                  </View>
                  {item.reminderStatus === 'snoozed' && (
                    <Text style={styles.snoozedMiniTag}>SNOOZED</Text>
                  )}
                </View>

                <Text style={styles.reminderCardTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.reminderCardTime} numberOfLines={1}>
                  {formatDateTime(item.reminderTime!)}
                </Text>

                <View style={styles.reminderCardActions}>
                  <TouchableOpacity
                    style={styles.miniSnoozeBtn}
                    onPress={() => handleQuickSnooze(item)}>
                    <Text style={styles.miniSnoozeText}>
                      Snooze +{DEFAULT_SNOOZE_MINUTES}m
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.miniDismissBtn}
                    onPress={() => handleQuickDismiss(item)}>
                    <Text style={styles.miniDismissText}>Dismiss</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>My Notes</Text>
        <Text style={styles.sectionCount}>{filteredNotes.length}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View style={styles.userInfoRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.userTextCol}>
            <Text style={styles.greetingText} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.emailText} numberOfLines={1}>
              {user.email}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          disabled={loggingOut}>
          {loggingOut ? (
            <ActivityIndicator size="small" color="#C43D69" />
          ) : (
            <Text style={styles.logoutText}>Logout</Text>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color="#E46AD9" />
          <Text style={styles.loadingText}>Loading your notes...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredNotes}
          keyExtractor={item => item.id}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyNotesCard}>
              <Text style={styles.emptyNotesTitle}>
                {searchQuery
                  ? 'No matching notes found'
                  : 'Your workspace is empty'}
              </Text>
              <Text style={styles.emptyNotesSub}>
                {searchQuery
                  ? 'Try a different keyword or clear the search filter.'
                  : 'Tap "+ New Note" below to add your first personal note and reminder.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.noteCard}
              onPress={() => onSelectNote(item)}
              activeOpacity={0.85}>
              <View style={styles.noteCardHeader}>
                <Text style={styles.noteTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteNote(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>

              {item.content.length > 0 && (
                <Text style={styles.noteSnippet} numberOfLines={2}>
                  {item.content}
                </Text>
              )}

              <View style={styles.noteFooter}>
                {renderReminderBadge(item)}
                <Text style={styles.noteTimestamp}>
                  {formatDateTime(item.updatedAt)}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={onCreateNote}
        activeOpacity={0.88}>
        <Text style={styles.fabText}>+ New Note</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF9FC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EFEBF4',
  },
  userInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FCE3FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B540AB',
  },
  userTextCol: {
    flex: 1,
  },
  greetingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2B2834',
  },
  emailText: {
    fontSize: 12.5,
    color: '#7A7686',
    marginTop: 1,
  },
  logoutBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFF0F5',
    borderWidth: 1,
    borderColor: '#FAD3E0',
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#C43D69',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#7A7686',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 96,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#EBE6F2',
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14.5,
    color: '#2B2834',
  },
  clearSearchText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#C954C0',
    paddingLeft: 8,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#EFEBF5',
  },
  filterChipActive: {
    backgroundColor: '#F38CE9',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5E5A6B',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#2B2834',
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B540AB',
    backgroundColor: '#FCE3FA',
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  emptyReminderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EFEBF4',
    marginBottom: 20,
  },
  emptyReminderTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#4B4856',
  },
  emptyReminderSub: {
    fontSize: 13,
    color: '#827E8E',
    marginTop: 4,
  },
  remindersScroll: {
    paddingBottom: 20,
    gap: 12,
  },
  reminderCard: {
    width: 235,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#F4C8F0',
    elevation: 2,
    shadowColor: '#B540AB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  reminderCardDue: {
    borderColor: '#F0718D',
    backgroundColor: '#FFF8FA',
  },
  reminderCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  countdownPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  countdownPillUpcoming: {
    backgroundColor: '#FCE3FA',
  },
  countdownPillDue: {
    backgroundColor: '#FFE1E8',
  },
  countdownText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  countdownTextUpcoming: {
    color: '#A5359C',
  },
  countdownTextDue: {
    color: '#C72C4B',
  },
  snoozedMiniTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B86A00',
    backgroundColor: '#FFF2DC',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  reminderCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2B2834',
  },
  reminderCardTime: {
    fontSize: 12.5,
    color: '#747080',
    marginTop: 3,
    marginBottom: 12,
  },
  reminderCardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  miniSnoozeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#F9ECFA',
    alignItems: 'center',
  },
  miniSnoozeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#A5359C',
  },
  miniDismissBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#F3F2F6',
    alignItems: 'center',
  },
  miniDismissText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#635F6F',
  },
  noteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEEAF4',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  noteCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  noteTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#2B2834',
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFF1F4',
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D13B5E',
  },
  noteSnippet: {
    marginTop: 6,
    fontSize: 14,
    color: '#635F6F',
    lineHeight: 20,
  },
  noteFooter: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  reminderBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '72%',
  },
  badgeScheduled: {
    backgroundColor: '#FBE8FA',
  },
  badgeDue: {
    backgroundColor: '#FFE3EA',
  },
  badgeSnoozed: {
    backgroundColor: '#FFF3DF',
  },
  badgeDismissed: {
    backgroundColor: '#EFEFF3',
  },
  reminderBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  badgeTextScheduled: {
    color: '#9F3296',
  },
  badgeTextDue: {
    color: '#C72C4B',
  },
  badgeTextSnoozed: {
    color: '#AE6300',
  },
  badgeTextDismissed: {
    color: '#777382',
  },
  noteTimestamp: {
    fontSize: 11.5,
    color: '#9692A3',
    marginLeft: 'auto',
  },
  emptyNotesCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EFEBF4',
    marginTop: 6,
  },
  emptyNotesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#3F3C4A',
    marginBottom: 6,
  },
  emptyNotesSub: {
    fontSize: 13.5,
    color: '#827E8E',
    textAlign: 'center',
    lineHeight: 20,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    backgroundColor: '#F38CE9',
    paddingHorizontal: 22,
    paddingVertical: 15,
    borderRadius: 28,
    elevation: 6,
    shadowColor: '#D65BCA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  fabText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
});

