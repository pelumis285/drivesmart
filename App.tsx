import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDriverLocation } from './src/hooks/useDriverLocation';
import { useOrderNotifications } from './src/hooks/useOrderNotifications';
import RootNavigator from './src/navigation/RootNavigator';
import LoginScreen from './src/screens/LoginScreen';
import { AuthProvider, useAuth } from './src/store/AuthContext';
import { OrdersProvider } from './src/store/OrdersContext';

function AppBootstrap() {
  useOrderNotifications();
  useDriverLocation();
  return null;
}

function AuthenticatedApp() {
  return (
    <OrdersProvider>
      <AppBootstrap />
      <RootNavigator />
    </OrdersProvider>
  );
}

function AppShell() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer>
      <AuthenticatedApp />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
