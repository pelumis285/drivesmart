import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { RouteProp } from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import HomeScreen from '../screens/HomeScreen';
import OrdersScreen from '../screens/OrdersScreen';
import SettingsScreen from '../screens/SettingsScreen';

export type RootTabParamList = {
  Home: undefined;
  Orders: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const tabMeta: Record<keyof RootTabParamList, { activeIcon: string; icon: string; label: string }> = {
  Home: {
    activeIcon: 'view-dashboard',
    icon: 'view-dashboard-outline',
    label: 'Home',
  },
  Orders: {
    activeIcon: 'clipboard-list',
    icon: 'clipboard-list-outline',
    label: 'Orders',
  },
  Settings: {
    activeIcon: 'tune-variant',
    icon: 'tune',
    label: 'Settings',
  },
};

type TabIconProps = {
  color: string;
  focused: boolean;
  routeName: keyof RootTabParamList;
};

function TabBarIcon({ color, focused, routeName }: TabIconProps) {
  const meta = tabMeta[routeName];

  return (
    <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
      <MaterialCommunityIcons
        color={color}
        name={focused ? meta.activeIcon : meta.icon}
        size={focused ? 22 : 21}
      />
    </View>
  );
}

function getScreenOptions({
  route,
}: {
  route: RouteProp<RootTabParamList, keyof RootTabParamList>;
}) {
  const meta = tabMeta[route.name];

  return {
    headerShown: false,
    sceneStyle: styles.scene,
    tabBarActiveTintColor: '#123955',
    tabBarHideOnKeyboard: true,
    tabBarInactiveTintColor: '#738395',
    tabBarItemStyle: styles.tabItem,
    tabBarLabelStyle: styles.tabLabel,
    tabBarStyle: styles.tabBar,
    tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
      <TabBarIcon color={color} focused={focused} routeName={route.name} />
    ),
    title: meta.label,
  };
}

export default function RootNavigator() {
  return (
    <Tab.Navigator screenOptions={getScreenOptions}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 56,
  },
  iconWrapActive: {
    backgroundColor: '#E4EFFA',
  },
  scene: {
    backgroundColor: '#EEF1F5',
  },
  tabBar: {
    backgroundColor: '#FFFDF9',
    borderTopColor: '#DCE4EB',
    borderTopWidth: 1,
    borderRadius: 28,
    bottom: 16,
    elevation: 16,
    height: 76,
    left: 16,
    paddingBottom: 8,
    paddingTop: 10,
    position: 'absolute',
    right: 16,
    shadowColor: '#102638',
    shadowOffset: {
      height: 12,
      width: 0,
    },
    shadowOpacity: 0.12,
    shadowRadius: 20,
  },
  tabItem: {
    paddingTop: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
});
