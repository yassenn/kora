import React from 'react';
import { View, StyleSheet } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import HomeScreen from '../screens/HomeScreen';
import MatchesListScreen from '../screens/MatchesListScreen';
import CreateMatchScreen from '../screens/CreateMatchScreen';
import MatchDetailsScreen from '../screens/MatchDetailsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import CreatePitchScreen from '../screens/CreatePitchScreen';
import PitchesListScreen from '../screens/PitchesListScreen';
import PitchDetailsScreen from '../screens/PitchDetailsScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import InvitationsScreen from '../screens/InvitationsScreen';
import MyPitchesScreen from '../screens/MyPitchesScreen';
import AdminPitchesScreen from '../screens/AdminPitchesScreen';
import AdminSuspiciousScreen from '../screens/AdminSuspiciousScreen';
import FriendsScreen from '../screens/FriendsScreen';
import PlayerSearchScreen from '../screens/PlayerSearchScreen';
import MatchChatScreen from '../screens/MatchChatScreen';
import RatePlayersScreen from '../screens/RatePlayersScreen';
import EarningsScreen from '../screens/EarningsScreen';
import PitchBlocksScreen from '../screens/PitchBlocksScreen';
import PitchPhotosScreen from '../screens/PitchPhotosScreen';

import { colors, isDark } from '../theme';
import { useI18n } from '../i18n';
import { linking } from './linking';
import { Icon, LoadingState } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

const baseTheme = isDark ? DarkTheme : DefaultTheme;
const navTheme = {
    ...baseTheme,
    colors: {
        ...baseTheme.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
    },
};

const stackOptions = {
    headerStyle: { backgroundColor: colors.surface, elevation: 0, shadowOpacity: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    headerTitleStyle: { fontSize: 17, fontWeight: '600', color: colors.text },
    headerTintColor: colors.primary,
    headerBackButtonDisplayMode: 'minimal',
    cardStyle: { backgroundColor: colors.background },
};

const HomeStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t('title.notifications') }} />
            <Stack.Screen name="Invitations" component={InvitationsScreen} options={{ title: t('title.invites') }} />
            <Stack.Screen name="Friends" component={FriendsScreen} options={{ title: t('title.friends') }} />
            <Stack.Screen name="PlayerSearch" component={PlayerSearchScreen} options={{ title: t('title.findPlayers') }} />
        </Stack.Navigator>
    );
};

const MatchesStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="MatchesList" component={MatchesListScreen} options={{ title: t('title.games') }} />
            <Stack.Screen name="MatchDetails" component={MatchDetailsScreen} options={{ title: t('title.game') }} />
            <Stack.Screen name="CreateMatch" component={CreateMatchScreen} options={{ title: t('title.newGame') }} />
            <Stack.Screen name="MatchChat" component={MatchChatScreen} options={{ title: t('title.chat') }} />
            <Stack.Screen name="RatePlayers" component={RatePlayersScreen} options={{ title: t('title.rate') }} />
        </Stack.Navigator>
    );
};

const PitchesStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="PitchesList" component={PitchesListScreen} options={{ title: t('title.pitches') }} />
            <Stack.Screen name="PitchDetails" component={PitchDetailsScreen} options={{ title: '' }} />
            <Stack.Screen name="PitchPhotos" component={PitchPhotosScreen} options={{ title: t('title.photos') }} />
            <Stack.Screen name="PitchBlocks" component={PitchBlocksScreen} options={{ title: t('title.blocks') }} />
        </Stack.Navigator>
    );
};

const ManagementStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="MyPitches" component={MyPitchesScreen} options={{ title: t('title.myPitches') }} />
            <Stack.Screen name="CreatePitch" component={CreatePitchScreen} options={{ title: t('title.pitchSetup') }} />
            <Stack.Screen name="PitchDetails" component={PitchDetailsScreen} options={{ title: '' }} />
            <Stack.Screen name="Earnings" component={EarningsScreen} options={{ title: t('title.earnings') }} />
            <Stack.Screen name="PitchPhotos" component={PitchPhotosScreen} options={{ title: t('title.photos') }} />
            <Stack.Screen name="PitchBlocks" component={PitchBlocksScreen} options={{ title: t('title.blocks') }} />
        </Stack.Navigator>
    );
};

const ProfileStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: t('title.profile') }} />
        </Stack.Navigator>
    );
};

const AdminStack = () => {
    const { t } = useI18n();
    return (
        <Stack.Navigator screenOptions={stackOptions}>
            <Stack.Screen name="AdminPitches" component={AdminPitchesScreen} options={{ title: t('tab.admin') }} />
            <Stack.Screen name="AdminSuspicious" component={AdminSuspiciousScreen} options={{ title: t('title.security') }} />
        </Stack.Navigator>
    );
};

const TAB_ICONS = { HomeTab: 'home', Matches: 'ball', Pitches: 'stadium', Manage: 'manage', Admin: 'shield', ProfileTab: 'user' };

const TabIcon = ({ name, focused, color }) => (
    <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
        <Icon name={TAB_ICONS[name]} size={18} color={color} />
    </View>
);

const MainTabs = () => {
    const { user } = useAuth();
    const isOwner = user?.user_type === 'pitch_owner';
    const isAdmin = user?.user_type === 'admin';
    const insets = useSafeAreaInsets();
    const { t } = useI18n();

    return (
        <Tab.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,
                tabBarIcon: ({ focused, color }) => <TabIcon name={route.name} focused={focused} color={color} />,
                tabBarActiveTintColor: colors.primaryPressed,
                tabBarInactiveTintColor: colors.textTertiary,
                tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 8 },
                tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            })}
        >
            <Tab.Screen name="HomeTab" component={HomeStack} options={{ title: t('tab.home') }} />
            <Tab.Screen name="Matches" component={MatchesStack} options={{ title: t('tab.games') }} />
            <Tab.Screen name="Pitches" component={PitchesStack} options={{ title: t('tab.pitches') }} />
            {isOwner && <Tab.Screen name="Manage" component={ManagementStack} options={{ title: t('tab.manage') }} />}
            {isAdmin && <Tab.Screen name="Admin" component={AdminStack} options={{ title: t('tab.admin') }} />}
            <Tab.Screen name="ProfileTab" component={ProfileStack} options={{ title: t('tab.profile') }} />
        </Tab.Navigator>
    );
};

const AuthStack = () => (
    <Stack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
);

const AppNavigator = () => {
    const { user, loading } = useAuth();
    const { language } = useI18n();
    if (loading) return <LoadingState />;

    // Keyed by language so every screen re-renders with the new strings.
    return (
        <NavigationContainer key={language} theme={navTheme} linking={linking}>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
                {user ? <Stack.Screen name="Main" component={MainTabs} /> : <Stack.Screen name="Auth" component={AuthStack} />}
            </Stack.Navigator>
        </NavigationContainer>
    );
};

const styles = StyleSheet.create({
    tabIcon: { width: 48, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    tabIconActive: { backgroundColor: colors.primarySoft },
});

export default AppNavigator;
