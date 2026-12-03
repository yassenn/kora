import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type, radius } from '../theme';
import { Card, SectionHeader, Icon, ProgressBar } from '../components/ui';
import { Skeleton, SkeletonCard } from '../components/ui/Skeleton';
import MatchCard from '../components/MatchCard';
import PitchCard from '../components/PitchCard';
import { useAuth } from '../context/AuthContext';
import { getUserStats, getUpcomingMatches, getRecentPitches } from '../services/api';
import { relativeDay, formatTime, playersForSize } from '../utils/format';

const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 20) return 'Good afternoon';
    return 'Good evening';
};

const IconButton = ({ icon, label, onPress }) => (
    <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={4}
        style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
        <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
);

const ActionTile = ({ icon, title, subtitle, onPress, primary }) => (
    <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subtitle}`}
        style={({ pressed }) => [styles.tile, primary && styles.tilePrimary, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
    >
        <View style={[styles.tileIcon, primary && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
            <Icon name={icon} size={20} color={primary ? colors.textOnPrimary : colors.primaryPressed} />
        </View>
        <Text style={[styles.tileTitle, primary && { color: colors.textOnPrimary }]}>{title}</Text>
        <Text style={[styles.tileSub, primary && { color: 'rgba(255,255,255,0.8)' }]} numberOfLines={2}>{subtitle}</Text>
    </Pressable>
);

// Featured "next game" — the thing a returning player most likely opened the app for.
const NextUp = ({ match, onPress }) => {
    const needed = playersForSize(match.match_size);
    const count = match.player_count != null ? Number(match.player_count) : null;
    return (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Next game at ${match.pitch_name}, ${relativeDay(match.match_date)} ${formatTime(match.match_date)}`} style={({ pressed }) => [styles.next, pressed && { opacity: 0.92 }]}>
            <View style={styles.nextTop}>
                <Text style={styles.nextLabel}>NEXT GAME</Text>
                <View style={styles.nextPill}><Text style={styles.nextPillText}>{match.match_size}</Text></View>
            </View>
            <Text style={styles.nextWhen}>{relativeDay(match.match_date)} · {formatTime(match.match_date)}</Text>
            <View style={styles.nextWhere}>
                <Icon name="pin" size={14} color="rgba(255,255,255,0.8)" style={{ marginRight: 4 }} />
                <Text style={styles.nextPitch} numberOfLines={1}>{match.pitch_name}</Text>
            </View>
            {count != null ? (
                <View style={{ marginTop: spacing.lg }}>
                    <ProgressBar value={count} max={needed} tone={colors.accent} style={{ backgroundColor: 'rgba(255,255,255,0.18)' }} />
                    <Text style={styles.nextSpots}>{count}/{needed} players{count < needed ? ` · ${needed - count} spots left` : ' · full'}</Text>
                </View>
            ) : null}
            <View style={styles.nextCta}>
                <Text style={styles.nextCtaText}>View game</Text>
                <Icon name="chevronRight" size={16} color={colors.white} />
            </View>
        </Pressable>
    );
};

const HomeScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [stats, setStats] = useState(null);
    const [upcoming, setUpcoming] = useState([]);
    const [pitches, setPitches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchData = useCallback(async () => {
        if (!user) return;
        const [s, m, p] = await Promise.allSettled([getUserStats(user.id), getUpcomingMatches(user.id), getRecentPitches(3)]);
        if (s.status === 'fulfilled' && s.value?.success) setStats(s.value.data);
        if (m.status === 'fulfilled' && m.value?.success) setUpcoming(m.value.data || []);
        if (p.status === 'fulfilled' && p.value?.success) setPitches(p.value.data || []);
        setLoading(false);
        setRefreshing(false);
    }, [user]);

    useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

    const goMatch = (id) => navigation.navigate('Matches', { screen: 'MatchDetails', params: { id } });
    const [next, ...later] = upcoming;

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={colors.primary} colors={[colors.primary]} />}
            >
                <View style={styles.header}>
                    <View style={{ flex: 1 }}>
                        <Text style={type.caption}>{greeting()}</Text>
                        <Text style={type.display} numberOfLines={1}>{user?.username}</Text>
                    </View>
                    <IconButton icon="mail" label="Match invites" onPress={() => navigation.navigate('Invitations')} />
                    <IconButton icon="bell" label="Notifications" onPress={() => navigation.navigate('Notifications')} />
                </View>

                {loading ? (
                    <Skeleton height={190} r={radius.xl} style={{ marginBottom: spacing.lg }} />
                ) : next ? (
                    <NextUp match={next} onPress={() => goMatch(next.id)} />
                ) : null}

                <View style={styles.tiles}>
                    <ActionTile
                        icon="search"
                        title="Find a game"
                        subtitle="Join an open game near you"
                        primary={!next && !loading}
                        onPress={() => navigation.navigate('Matches')}
                    />
                    <View style={{ width: spacing.md }} />
                    <ActionTile
                        icon="plus"
                        title="Host a game"
                        subtitle="Book a pitch, split the cost"
                        onPress={() => navigation.navigate('Matches', { screen: 'CreateMatch' })}
                    />
                </View>

                {later.length ? (
                    <>
                        <SectionHeader title="Also coming up" actionLabel="See all" onAction={() => navigation.navigate('Matches')} />
                        {later.slice(0, 2).map((m) => <MatchCard key={m.id} match={m} joined onPress={() => goMatch(m.id)} />)}
                    </>
                ) : null}

                <SectionHeader title="Your season" />
                <Card style={styles.stats}>
                    {[
                        ['Games', stats?.matches_played],
                        ['Goals', stats?.total_goals],
                        ['Assists', stats?.total_assists],
                    ].map(([label, value], i) => (
                        <View key={label} style={[styles.stat, i > 0 && styles.statDivider]}>
                            {loading ? <Skeleton width={28} height={22} /> : <Text style={styles.statValue}>{value ?? 0}</Text>}
                            <Text style={type.caption}>{label}</Text>
                        </View>
                    ))}
                </Card>

                <SectionHeader title="New pitches" actionLabel="See all" onAction={() => navigation.navigate('Pitches')} />
                {loading ? (
                    <><SkeletonCard /><SkeletonCard /></>
                ) : pitches.length ? (
                    pitches.map((p) => (
                        <PitchCard key={p.id} pitch={p} onPress={() => navigation.navigate('Pitches', { screen: 'PitchDetails', params: { id: p.id } })} />
                    ))
                ) : (
                    <Text style={[type.caption, { textAlign: 'center', paddingVertical: spacing.lg }]}>No new pitches this week.</Text>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
    iconBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: spacing.sm,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    next: { backgroundColor: colors.heroBg, borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.md },
    nextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    nextLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: colors.accent },
    nextPill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)' },
    nextPillText: { color: colors.white, fontSize: 12, fontWeight: '600' },
    nextWhen: { color: colors.white, fontSize: 26, fontWeight: '800', marginTop: spacing.sm, letterSpacing: -0.4 },
    nextWhere: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs },
    nextPitch: { color: 'rgba(255,255,255,0.86)', fontSize: 15, flexShrink: 1 },
    nextSpots: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: spacing.xs + 2 },
    nextCta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: spacing.lg },
    nextCtaText: { color: colors.white, fontSize: 15, fontWeight: '600', marginRight: 2 },
    tiles: { flexDirection: 'row', marginBottom: spacing.xs },
    tile: {
        flex: 1,
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    tilePrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
    tileIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
    tileTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
    tileSub: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
    stats: { flexDirection: 'row', paddingVertical: spacing.md },
    stat: { flex: 1, alignItems: 'center' },
    statDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
    statValue: { fontSize: 22, fontWeight: '700', color: colors.text },
});

export default HomeScreen;
