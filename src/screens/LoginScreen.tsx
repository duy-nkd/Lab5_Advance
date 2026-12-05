import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  formatAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../services/authService';

interface LoginScreenProps {
  onNavigateToRegister: () => void;
}

export function LoginScreen({ onNavigateToRegister }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const handleEmailSignIn = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Missing Information', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(email, password);
    } catch (error) {
      Alert.alert('Sign In Failed', formatAuthError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      Alert.alert('Google Sign-In', formatAuthError(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail) {
      Alert.alert('Email Required', 'Please enter your email address.');
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordReset(targetEmail);
      setResetModalVisible(false);
      setResetEmail('');
      Alert.alert(
        'Reset Email Sent',
        `A password reset link has been sent to ${targetEmail}.`,
      );
    } catch (error) {
      Alert.alert('Reset Failed', formatAuthError(error));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <View style={styles.headerBlock}>
          <Text style={styles.welcomeTitle}>Welcome</Text>
          <Text style={styles.subtitle}>Taking- Note</Text>
        </View>

        <View style={styles.formBlock}>
          <TextInput
            style={styles.input}
            placeholder="Username , Email & Phone Number"
            placeholderTextColor="#7A7A82"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            editable={!loading && !googleLoading}
          />

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Password"
              placeholderTextColor="#7A7A82"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              editable={!loading && !googleLoading}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(prev => !prev)}
              style={styles.eyeButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.forgotWrapper}
            onPress={() => {
              setResetEmail(email);
              setResetModalVisible(true);
            }}>
            <Text style={styles.forgotText}>Forgot Password ?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.signInButton, loading && styles.disabledButton]}
            onPress={handleEmailSignIn}
            disabled={loading || googleLoading}
            activeOpacity={0.85}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.signInButtonText}>Sign in</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLineLeft} />
          <Text style={styles.dividerText}>Or Sign up With</Text>
          <View style={styles.dividerLineRight} />
        </View>

        <View style={styles.socialRow}>
          <TouchableOpacity
            style={styles.googleCircleButton}
            onPress={handleGoogleSignIn}
            disabled={loading || googleLoading}
            activeOpacity={0.8}
            accessibilityLabel="Sign in with Google">
            {googleLoading ? (
              <ActivityIndicator color="#4285F4" />
            ) : (
              <View style={styles.googleGContainer}>
                <Text style={styles.googleGText}>G</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footerRow}>
          <Text style={styles.footerLabel}>Don't have an account? </Text>
          <TouchableOpacity
            onPress={onNavigateToRegister}
            disabled={loading || googleLoading}>
            <Text style={styles.registerLink}>Register</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={resetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setResetModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reset Password</Text>
            <Text style={styles.modalDesc}>
              Enter your registered email address and we will send you a password
              reset link.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Email address"
              placeholderTextColor="#7A7A82"
              value={resetEmail}
              onChangeText={setResetEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setResetModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSendBtn}
                onPress={handlePasswordReset}
                disabled={resetLoading}>
                {resetLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSendText}>Send Link</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 28,
    paddingTop: 64,
    paddingBottom: 36,
    justifyContent: 'center',
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 42,
  },
  welcomeTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: '#3F3D46',
    letterSpacing: 0.3,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '500',
    color: '#4B4954',
  },
  formBlock: {
    width: '100%',
  },
  input: {
    backgroundColor: '#F3F3F5',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 15,
    color: '#2B2A33',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ECECEF',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F3F5',
    borderRadius: 16,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#ECECEF',
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 15,
    color: '#2B2A33',
  },
  eyeButton: {
    paddingLeft: 10,
  },
  eyeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A563A8',
  },
  forgotWrapper: {
    alignSelf: 'flex-end',
    marginTop: 12,
    marginBottom: 30,
  },
  forgotText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#3D3B44',
  },
  signInButton: {
    backgroundColor: '#F38CE9',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F38CE9',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  disabledButton: {
    opacity: 0.7,
  },
  signInButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 34,
    marginBottom: 26,
  },
  dividerLineLeft: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#F3B4EE',
    borderRadius: 1,
  },
  dividerLineRight: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#F3B4EE',
    borderRadius: 1,
  },
  dividerText: {
    marginHorizontal: 14,
    fontSize: 13,
    fontWeight: '500',
    color: '#5C5A66',
  },
  socialRow: {
    alignItems: 'center',
    marginBottom: 32,
  },
  googleCircleButton: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#F2F2F5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E5EA',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  googleGContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleGText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4285F4',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerLabel: {
    fontSize: 14,
    color: '#6C6A75',
  },
  registerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#D95AD1',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#2B2A33',
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 14,
    color: '#666470',
    marginBottom: 16,
    lineHeight: 20,
  },
  modalInput: {
    backgroundColor: '#F3F3F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 15,
    color: '#2B2A33',
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F3F3F5',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#5C5A66',
  },
  modalSendBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F38CE9',
    minWidth: 96,
    alignItems: 'center',
  },
  modalSendText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

