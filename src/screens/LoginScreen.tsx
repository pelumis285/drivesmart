import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../store/AuthContext';

export default function LoginScreen() {
  const { authError, authStatus, backendBaseUrl, login } = useAuth();
  const [email, setEmail] = useState('driver@example.com');
  const [password, setPassword] = useState('');

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 20, gap: 14 }}>
      <View>
        <Text style={{ fontSize: 28, fontWeight: '700' }}>DriveSmart</Text>
        <Text style={{ marginTop: 6 }}>
          Sign in as a driver to unlock route scoring, background shift tracking, and live proxy
          calls.
        </Text>
      </View>

      <View style={{ borderWidth: 1, borderRadius: 14, padding: 16, gap: 12 }}>
        <Text style={{ fontSize: 18, fontWeight: '600' }}>Driver Sign-In</Text>
        <Text style={{ color: '#555' }}>Backend: {backendBaseUrl}</Text>

        <View>
          <Text>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
          />
        </View>

        <View>
          <Text>Password</Text>
          <TextInput
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
          />
        </View>

        <Pressable
          onPress={() => {
            void login({ email, password });
          }}
          style={{
            marginTop: 4,
            borderRadius: 10,
            backgroundColor: '#111',
            paddingVertical: 12,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '600' }}>
            {authStatus === 'signing_in' ? 'Signing In...' : 'Sign In'}
          </Text>
        </Pressable>

        {authError ? <Text style={{ color: '#8a1f1f' }}>{authError}</Text> : null}
        <Text style={{ color: '#555' }}>
          This starter uses a backend-issued driver session. Set the bootstrap driver credentials in
          `server/.env` before testing.
        </Text>
      </View>
    </View>
  );
}
