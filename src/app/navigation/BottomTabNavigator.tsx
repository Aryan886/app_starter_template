import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';

import HomeScreen from '@/screens/home/HomeScreen';
import StatisticsScreen from '@/screens/statistics/StatisticsScreen';
import SettingsScreen from '@/screens/settings/SettingsScreen';

import {BottomTabParamList} from './types';
import { ROUTES } from './routes';

const Tab = createBottomTabNavigator<BottomTabParamList>();

export default function BottomTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
      }}>
      <Tab.Screen
        name={ROUTES.HOME}
        component={HomeScreen}
      />

      <Tab.Screen
        name={ROUTES.STATS}
        component={StatisticsScreen}
      />

      <Tab.Screen
        name={ROUTES.SETTINGS}
        component={SettingsScreen}
      />
    </Tab.Navigator>
  );
}