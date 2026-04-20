import React, { createContext, useContext, useEffect, useState } from 'react';
import { getBackendBaseUrl } from '../config/routes';
import { AuthStatus, DriverProfile } from '../types';
import { setCurrentAccessToken } from '../utils/session';

type LoginInput = {
  email: string;
  password: string;
};

type AuthContextValue = {
  accessToken?: string;
  authStatus: AuthStatus;
  authError?: string;
  backendBaseUrl: string;
  driver?: DriverProfile;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<void>;
  logout: () => void;
};

type LoginResponse = {
  accessToken: string;
  driver: DriverProfile;
  expiresAt: string;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const roundtripJson = async (input: string, init: RequestInit) => {
  const response = await fetch(input, init);
  const text = await response.text();
  const payload = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    throw new Error(payload?.detail || payload?.error || `Request failed with ${response.status}`);
  }

  return payload;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accessToken, setAccessToken] = useState<string | undefined>(undefined);
  const [driver, setDriver] = useState<DriverProfile | undefined>(undefined);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('signed_out');
  const [authError, setAuthError] = useState<string | undefined>(undefined);
  const backendBaseUrl = getBackendBaseUrl();

  useEffect(() => {
    setCurrentAccessToken(accessToken);
  }, [accessToken]);

  const login = async (input: LoginInput) => {
    setAuthStatus('signing_in');
    setAuthError(undefined);
    const normalizedEmail = input.email.trim().toLowerCase();

    try {
      const payload = (await roundtripJson(`${backendBaseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password: input.password,
        }),
      })) as LoginResponse;

      setAccessToken(payload.accessToken);
      setDriver(payload.driver);
      setAuthStatus('signed_in');
    } catch (error) {
      setAccessToken(undefined);
      setDriver(undefined);
      setAuthStatus('signed_out');
      setAuthError(error instanceof Error ? error.message : 'Unable to sign in');
      throw error;
    }
  };

  const logout = () => {
    setAccessToken(undefined);
    setDriver(undefined);
    setAuthStatus('signed_out');
    setAuthError(undefined);
  };

  const value = {
    accessToken,
    authStatus,
    authError,
    backendBaseUrl,
    driver,
    isAuthenticated: authStatus === 'signed_in' && Boolean(accessToken),
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
