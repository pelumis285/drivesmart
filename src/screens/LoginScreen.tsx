import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScreenHero } from '../components/ScreenHero';
import { useAuth } from '../store/AuthContext';

export default function LoginScreen() {
  const { authError, authStatus, backendBaseUrl, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const isSigningIn = authStatus === 'signing_in';

  const handleLogin = async () => {
    try {
      await login({ email, password });
    } catch {
      // AuthContext already exposes the failure state for the UI.
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHero
        copy="Sign in to unlock route scoring, background shift tracking, live pickup estimates, and the ranked order dashboard."
        eyebrow="Route-aware driver assistant"
        pills={[
          {
            label: 'Backend',
            tone: 'mist',
            value: backendBaseUrl,
          },
          {
            label: 'Routes mode',
            tone: 'amber',
            value: 'Secure proxy',
          },
        ]}
        title="DriveSmart"
      />

      <View style={styles.formCard}>
        <View style={styles.formHeader}>
          <Text style={styles.formTitle}>Driver sign-in</Text>
          <Text style={styles.formCopy}>
            Use the driver email and password configured in `server/.env`.
          </Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="driver@yourdomain.com"
            placeholderTextColor="#8A97A6"
            style={styles.input}
            value={email}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Password</Text>
          <TextInput
            onChangeText={setPassword}
            placeholder="Enter your driver password"
            placeholderTextColor="#8A97A6"
            secureTextEntry
            style={styles.input}
            value={password}
          />
        </View>

        <Pressable
          onPress={handleLogin}
          style={[styles.primaryButton, isSigningIn && styles.buttonDisabled]}
        >
          <Text style={styles.primaryButtonText}>{isSigningIn ? 'Signing In...' : 'Sign In'}</Text>
        </Pressable>

        {authError ? <Text style={styles.errorText}>{authError}</Text> : null}
        <Text style={styles.footerCopy}>
          This mobile app stays on proxy mode, so the Google Routes key remains on the backend.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  buttonDisabled: {
    opacity: 0.65,
  },
  errorText: {
    color: '#932D2D',
    fontSize: 13,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    color: '#283443',
    fontSize: 14,
    fontWeight: '700',
  },
  footerCopy: {
    color: '#657486',
    fontSize: 13,
    lineHeight: 18,
  },
  formCard: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 28,
    borderWidth: 1,
    gap: 16,
    padding: 20,
    shadowColor: '#102638',
    shadowOffset: {
      height: 10,
      width: 0,
    },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  formCopy: {
    color: '#5F6F81',
    fontSize: 14,
    lineHeight: 20,
  },
  formHeader: {
    gap: 4,
  },
  formTitle: {
    color: '#16212E',
    fontSize: 22,
    fontWeight: '800',
  },
  input: {
    backgroundColor: '#F5F7FA',
    borderColor: '#D6DEE7',
    borderRadius: 15,
    borderWidth: 1,
    color: '#16212E',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#153E5D',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  screen: {
    backgroundColor: '#EEF1F5',
    flex: 1,
    gap: 18,
    justifyContent: 'center',
    padding: 20,
  },
});
