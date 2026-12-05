import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import type { Note } from '../types/note';
import {
  clearNoteReminder,
  createNote,
  deleteNote,
  dismissNoteReminder,
  snoozeNoteReminder,
  updateNote,
} from '../services/noteService';
import { formatDateTime } from '../utils/dateUtils';
import { DEFAULT_SNOOZE_MINUTES } from '../config/firebaseConfig';

interface NoteDetailScreenProps {
  userId: string;
  note: Note | null;
  onBack: () => void;
}

const QUICK_PRESETS = [
  { label: '+1 min', minutes: 1 },
  { label: '+2 min', minutes: 2 },
  { label: '+5 min', minutes: 5 },
  { label: '+15 min', minutes: 15 },
  { label: '+1 hour', minutes: 60 },
];

export function NoteDetailScreen({
  userId,
  note,
  onBack,
}: NoteDetailScreenProps) {
  const isEditing = note !== null;

  const [title, setTitle] = useState(note?.title || '');
  const [content, setContent] = useState(note?.content || '');
  const [reminderTime, setReminderTime] = useState<Date | null>(
    note?.reminderTime || null,
  );
  const [saving, setSaving] = useState(false);

  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);

  const handleSelectPreset = (minutes: number) => {
    const nextDate = new Date(Date.now() + minutes * 60 * 1000);
    setReminderTime(nextDate);
  };

  const handleOpenPicker = (mode: 'date' | 'time') => {
    if (!reminderTime) {
      setReminderTime(new Date(Date.now() + 5 * 60 * 1000));
    }
    setPickerMode(mode);
  };

  const handlePickerChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    const currentMode = pickerMode;
    setPickerMode(null);

    if (event.type !== 'set' || !selectedDate) {
      return;
    }

    const base = reminderTime ? new Date(reminderTime) : new Date();
    if (currentMode === 'date') {
      base.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
      );
    } else if (currentMode === 'time') {
      base.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    }
    setReminderTime(base);
  };

  const handleRemoveReminder = async () => {
    setReminderTime(null);
    if (note) {
      try {
        await clearNoteReminder(note.id);
      } catch (err) {
        console.warn('[Reminder] Clear error:', err);
      }
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Title Required', 'Please enter a title for your note.');
      return;
    }

    setSaving(true);
    try {
      if (note) {
        await updateNote(
          note.id,
          { title, content, reminderTime },
          note.reminderTime ? note.reminderTime.getTime() : null,
        );
      } else {
        await createNote(userId, { title, content, reminderTime });
      }
      onBack();
    } catch (error) {
      Alert.alert(
        'Save Failed',
        error instanceof Error ? error.message : 'Could not save note.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = () => {
    if (!note) {
      return;
    }
    Alert.alert('Delete Note', `Delete "${note.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await deleteNote(note.id);
            onBack();
          } catch (error) {
            Alert.alert(
              'Delete Failed',
              error instanceof Error ? error.message : 'Could not delete note.',
            );
            setSaving(false);
          }
        },
      },
    ]);
  };

  const handleSnoozeExisting = async () => {
    if (!note) {
      return;
    }
    try {
      const nextTime = await snoozeNoteReminder(note, DEFAULT_SNOOZE_MINUTES);
      setReminderTime(nextTime);
      Alert.alert(
        'Reminder Snoozed',
        `Rescheduled to ${formatDateTime(nextTime)}.`,
      );
    } catch (error) {
      Alert.alert(
        'Snooze Failed',
        error instanceof Error ? error.message : 'Could not snooze reminder.',
      );
    }
  };

  const handleDismissExisting = async () => {
    if (!note) {
      return;
    }
    try {
      await dismissNoteReminder(note.id);
      Alert.alert('Reminder Dismissed', 'This reminder has been dismissed.');
      onBack();
    } catch (error) {
      Alert.alert(
        'Dismiss Failed',
        error instanceof Error ? error.message : 'Could not dismiss reminder.',
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          disabled={saving}>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditing ? 'Note Details' : 'New Note'}
        </Text>
        <TouchableOpacity
          onPress={handleSave}
          style={[styles.saveHeaderBtn, saving && styles.disabledBtn]}
          disabled={saving}>
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveHeaderText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.fieldLabel}>Title</Text>
        <TextInput
          style={styles.titleInput}
          placeholder="Enter note title..."
          placeholderTextColor="#9490A0"
          value={title}
          onChangeText={setTitle}
          maxLength={200}
          editable={!saving}
        />

        <Text style={styles.fieldLabel}>Content</Text>
        <TextInput
          style={styles.contentInput}
          placeholder="Write your note here..."
          placeholderTextColor="#9490A0"
          value={content}
          onChangeText={setContent}
          multiline
          textAlignVertical="top"
          maxLength={10000}
          editable={!saving}
        />

        <View style={styles.reminderCard}>
          <View style={styles.reminderHeaderRow}>
            <Text style={styles.reminderCardTitle}>Reminder Schedule</Text>
            {reminderTime && (
              <TouchableOpacity
                onPress={handleRemoveReminder}
                style={styles.removeRemBtn}>
                <Text style={styles.removeRemText}>Remove</Text>
              </TouchableOpacity>
            )}
          </View>

          {reminderTime ? (
            <View style={styles.selectedTimeBox}>
              <Text style={styles.selectedTimeLabel}>Scheduled for</Text>
              <Text style={styles.selectedTimeValue}>
                {formatDateTime(reminderTime)}
              </Text>
              {note && note.reminderStatus !== 'none' && (
                <Text style={styles.statusNote}>
                  Status: {note.reminderStatus.toUpperCase()}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.noReminderHint}>
              No reminder set. Pick a date & time or tap a quick preset below.
            </Text>
          )}

          <View style={styles.pickerButtonsRow}>
            <TouchableOpacity
              style={styles.pickerBtn}
              onPress={() => handleOpenPicker('date')}>
              <Text style={styles.pickerBtnText}>
                {reminderTime ? 'Change Date' : 'Pick Date'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pickerBtn}
              onPress={() => handleOpenPicker('time')}>
              <Text style={styles.pickerBtnText}>
                {reminderTime ? 'Change Time' : 'Pick Time'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.quickLabel}>Quick Schedule</Text>
          <View style={styles.presetsRow}>
            {QUICK_PRESETS.map(preset => (
              <TouchableOpacity
                key={preset.label}
                style={styles.presetChip}
                onPress={() => handleSelectPreset(preset.minutes)}>
                <Text style={styles.presetChipText}>{preset.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {isEditing && note?.reminderTime && (
            <View style={styles.existingReminderActions}>
              <TouchableOpacity
                style={styles.snoozeBtn}
                onPress={handleSnoozeExisting}>
                <Text style={styles.snoozeBtnText}>
                  Snooze +{DEFAULT_SNOOZE_MINUTES}m
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dismissBtn}
                onPress={handleDismissExisting}>
                <Text style={styles.dismissBtnText}>Dismiss Reminder</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[styles.primarySaveBtn, saving && styles.disabledBtn]}
          onPress={handleSave}
          disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primarySaveText}>
              {isEditing ? 'Update Note & Reminder' : 'Create Note'}
            </Text>
          )}
        </TouchableOpacity>

        {isEditing && (
          <TouchableOpacity
            style={styles.deleteNoteBtn}
            onPress={handleDeleteNote}
            disabled={saving}>
            <Text style={styles.deleteNoteBtnText}>Delete Note</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {pickerMode && (
        <DateTimePicker
          value={reminderTime || new Date(Date.now() + 5 * 60 * 1000)}
          mode={pickerMode}
          is24Hour
          minimumDate={pickerMode === 'date' ? new Date() : undefined}
          onChange={handlePickerChange}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF9FC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EFEBF4',
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F3F1F7',
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B4856',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#2B2834',
  },
  saveHeaderBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F38CE9',
    minWidth: 64,
    alignItems: 'center',
  },
  saveHeaderText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.7,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#5B5768',
    marginBottom: 8,
  },
  titleInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#2B2834',
    borderWidth: 1,
    borderColor: '#EBE6F2',
    marginBottom: 16,
  },
  contentInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: '#2B2834',
    borderWidth: 1,
    borderColor: '#EBE6F2',
    minHeight: 140,
    marginBottom: 20,
    lineHeight: 22,
  },
  reminderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#F3CEF0',
    marginBottom: 20,
  },
  reminderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  reminderCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#2B2834',
  },
  removeRemBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFF0F4',
  },
  removeRemText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D13B5E',
  },
  selectedTimeBox: {
    backgroundColor: '#FDF2FC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  selectedTimeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9F3296',
  },
  selectedTimeValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#2B2834',
    marginTop: 2,
  },
  statusNote: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#A5359C',
    marginTop: 4,
  },
  noReminderHint: {
    fontSize: 13.5,
    color: '#827E8E',
    marginBottom: 14,
    lineHeight: 19,
  },
  pickerButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  pickerBtn: {
    flex: 1,
    backgroundColor: '#F5ECF6',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  pickerBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#A5359C',
  },
  quickLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6C6878',
    marginBottom: 8,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#F3F1F7',
    borderWidth: 1,
    borderColor: '#E6E1EE',
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B4856',
  },
  existingReminderActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1ECF6',
  },
  snoozeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFF3DF',
    alignItems: 'center',
  },
  snoozeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#AE6300',
  },
  dismissBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F3F2F6',
    alignItems: 'center',
  },
  dismissBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5B5768',
  },
  primarySaveBtn: {
    backgroundColor: '#F38CE9',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#F38CE9',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  primarySaveText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  deleteNoteBtn: {
    marginTop: 12,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#FFF0F4',
    borderWidth: 1,
    borderColor: '#FAD0DC',
  },
  deleteNoteBtnText: {
    color: '#D13B5E',
    fontSize: 15,
    fontWeight: '700',
  },
});

