import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card, Avatar, Badge, MenuRow, SectionHeader, Segmented, Button } from '../components/ui';
import { colors, spacing, type } from '../theme';
import { getUserStats, getSeries, stopSeries, getRecentCompleted, saveLanguage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n, LANGUAGES } from '../i18n';
import { capitalize, formatTime, formatDay } from '../utils/format';

const WEEKDAY = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };

const ProfileScreen = ({ navigation }) => {
    const { user, logout } = useAuth();
    const { confirm, showFeedback } = useFeedback();
    const { t, language, setLanguage } = useI18n();
    const [stats, setStats] = useState(null);
    const [series, setSeries] = useState([]);
    const [recent, setRecent] = useState([]);

    const load = useCallback(() => {
        if (!user?.id) return;
        getUserStats(user.id).then((r) => r?.success && setStats(r.data)).catch(() => {});
        getSeries().then((r) => setSeries(r?.data || [])).catch(() => {});
        getRecentCompleted(user.id).then((r) => setRecent(r?.data || [])).catch(() => {});
    }, [user?.id]);

    useFocusEffect(load);

    const changeLanguage = (code) => {
        setLanguage(code);
        saveLanguage(code).catch(() => {});
    };

    const handleStopSeries = async (s) => {
        const ok = await confirm({ title: `${t('common.stop')}: ${s.pitch_name}?`, message: null, confirmLabel: t('common.stop'), destructive: true });
        if (!ok) return;
        try {
            const res = await stopSeries(s.id);
            showFeedback(res?.message, null, 'info');
            load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        }
    };

    const handleLogout = async () => {
        const ok = await confirm({ title: 'Log out?', message: 'You can log back in any time.', confirmLabel: 'Log out', destructive: true });
        if (ok) logout();
    };

    const role = user?.user_type;

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.header}>
                <Avatar name={user?.username} uri={user?.profile_picture_url} size={80} />
                <Text style={[type.title, { marginTop: spacing.md }]}>{user?.username}</Text>
                <Text style={type.caption}>{user?.email}</Text>
                <Badge label={capitalize((role || 'player').replace('_', ' '))} tone={role === 'admin' ? 'info' : 'primary'} style={{ marginTop: spacing.sm, alignSelf: 'center' }} />
            </View>

            <Card style={styles.stats}>
                {[
                    ['Games', stats?.matches_played ?? 0],
                    ['Goals', stats?.total_goals ?? 0],
                    [t('profile.rating'), stats?.avg_rating != null ? `${Number(stats.avg_rating).toFixed(1)}★` : '—'],
                    [t('profile.reliability'), stats?.reliability != null ? `${stats.reliability}%` : '—'],
                ].map(([label, value], i) => (
                    <View key={label} style={[styles.stat, i > 0 && styles.statDivider]}>
                        <Text style={styles.statValue}>{value}</Text>
                        <Text style={type.caption} numberOfLines={1}>{label}</Text>
                    </View>
                ))}
            </Card>

            {recent.length ? (
                <>
                    <SectionHeader title={t('profile.recentGames')} />
                    <Card padded={false}>
                        {recent.slice(0, 3).map((m, i) => (
                            <MenuRow
                                key={m.id}
                                icon="star"
                                label={`${m.pitch_name} · ${formatDay(m.match_date)}`}
                                onPress={() => navigation.navigate('Matches', { screen: 'RatePlayers', params: { matchId: m.id, organizer: String(m.creator_id) === String(user?.id) } })}
                                last={i === Math.min(recent.length, 3) - 1}
                            />
                        ))}
                    </Card>
                </>
            ) : null}

            <SectionHeader title={t('profile.series')} />
            <Card padded={!series.length}>
                {series.length ? (
                    series.map((s, i) => (
                        <View key={s.id} style={[styles.seriesRow, i < series.length - 1 && styles.divider]}>
                            <View style={{ flex: 1 }}>
                                <Text style={type.bodyStrong} numberOfLines={1}>{s.pitch_name}</Text>
                                <Text style={type.caption}>
                                    {WEEKDAY[s.weekday]} · {formatTime(`2000-01-01 ${s.start_time}`)} · {s.match_size} · until {formatDay(s.until_date)}
                                </Text>
                            </View>
                            <Button title={t('common.stop')} variant="ghost" size="sm" fullWidth={false} onPress={() => handleStopSeries(s)} />
                        </View>
                    ))
                ) : (
                    <Text style={type.caption}>{t('profile.noSeries')}</Text>
                )}
            </Card>

            <SectionHeader title="Social" />
            <Card padded={false}>
                <MenuRow icon="users" label={t('title.friends')} onPress={() => navigation.navigate('HomeTab', { screen: 'Friends' })} />
                <MenuRow icon="mail" label={t('title.invites')} onPress={() => navigation.navigate('HomeTab', { screen: 'Invitations' })} />
                <MenuRow icon="bell" label={t('title.notifications')} onPress={() => navigation.navigate('HomeTab', { screen: 'Notifications' })} last />
            </Card>

            {role === 'pitch_owner' || role === 'admin' ? (
                <>
                    <SectionHeader title="Management" />
                    <Card padded={false}>
                        {role === 'pitch_owner' ? (
                            <>
                                <MenuRow icon="stadium" label={t('title.myPitches')} onPress={() => navigation.navigate('Manage')} />
                                <MenuRow icon="wallet" label={t('profile.earnings')} onPress={() => navigation.navigate('Manage', { screen: 'Earnings' })} last />
                            </>
                        ) : null}
                        {role === 'admin' ? <MenuRow icon="shield" label="Admin panel" onPress={() => navigation.navigate('Admin')} last /> : null}
                    </Card>
                </>
            ) : null}

            <SectionHeader title={t('profile.language')} />
            <Segmented value={language} onChange={changeLanguage} options={LANGUAGES.map((l) => ({ label: l.label, value: l.code }))} />
            <Text style={[type.caption, { marginTop: spacing.sm }]}>{t('profile.appearance')}</Text>

            <SectionHeader title="Account" style={{ marginTop: spacing.lg }} />
            <Card padded={false}>
                <MenuRow icon="logout" label="Log out" tone="danger" onPress={handleLogout} last />
            </Card>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    header: { alignItems: 'center', paddingVertical: spacing.lg },
    stats: { flexDirection: 'row', paddingVertical: spacing.md },
    stat: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
    statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
    statValue: { fontSize: 20, fontWeight: '700', color: colors.text },
    seriesRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 56 },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});

export default ProfileScreen;
