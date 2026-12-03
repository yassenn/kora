import React, { useState, useCallback, useLayoutEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type, radius } from '../theme';
import { Card, Button, Icon, SectionHeader, EmptyState, ErrorState } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import PitchCard from '../components/PitchCard';
import { getPitches, getMatches, getEarnings } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatPrice, relativeDay, formatTime } from '../utils/format';

// Owner home. Shows only numbers the backend can actually back up: pitches, review status and
// upcoming bookings. The previous analytics (ARPU, RevPAH, occupancy…) were computed from
// future games only and are parked until a bookings/payments table exists (see roadmap).

const Kpi = ({ label, value, hint }) => (
    <View style={styles.kpi}>
        <Text style={styles.kpiValue}>{value}</Text>
        <Text style={type.caption}>{label}</Text>
        {hint ? <Text style={[type.caption, { color: colors.textTertiary }]}>{hint}</Text> : null}
    </View>
);

const MyPitchesScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [pitches, setPitches] = useState([]);
    const [matches, setMatches] = useState([]);
    const [earnings, setEarnings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <Pressable onPress={() => navigation.navigate('CreatePitch')} accessibilityRole="button" accessibilityLabel="Add a pitch" hitSlop={8} style={styles.headerAction}>
                    <Icon name="plus" size={18} color={colors.primary} />
                    <Text style={styles.headerActionText}>Add</Text>
                </Pressable>
            ),
        });
    }, [navigation]);

    const load = useCallback(async () => {
        try {
            const [p, m, e] = await Promise.allSettled([getPitches(), getMatches(), getEarnings()]);
            setEarnings(e.status === 'fulfilled' ? e.value?.data : null);
            if (p.status === 'rejected') throw p.reason;
            const mine = (p.value?.data || []).filter((x) => String(x.owner_id) === String(user?.id));
            setPitches(mine);
            const ids = new Set(mine.map((x) => String(x.id)));
            setMatches(m.status === 'fulfilled' ? (m.value?.data || []).filter((x) => ids.has(String(x.pitch_id)) && x.status !== 'cancelled') : []);
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user?.id]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const summary = useMemo(() => {
        const weekEnd = Date.now() + 7 * 86400000;
        const priceOf = Object.fromEntries(pitches.map((p) => [String(p.id), Number(p.price_per_hour) || 0]));
        const week = matches.filter((m) => new Date(String(m.match_date).replace(' ', 'T')).getTime() <= weekEnd);
        const confirmedEarnings = week.filter((m) => m.booking_status !== 'collecting').reduce((s, m) => s + priceOf[String(m.pitch_id)] * (Number(m.duration) / 60), 0);
        return { weekCount: week.length, earnings: confirmedEarnings, pending: pitches.filter((p) => p.status === 'pending').length };
    }, [pitches, matches]);

    const nextByPitch = useMemo(() => {
        const out = {};
        matches.forEach((m) => {
            const k = String(m.pitch_id);
            out[k] = out[k] || { count: 0, next: null };
            out[k].count += 1;
            if (!out[k].next || m.match_date < out[k].next.match_date) out[k].next = m;
        });
        return out;
    }, [matches]);

    if (loading) return <SkeletonList count={3} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); load(); }} />;

    if (!pitches.length) {
        return (
            <View style={styles.container}>
                <EmptyState
                    icon="stadium"
                    title="List your first pitch"
                    message="Add your venue, set an hourly price and opening hours. Players book and split the cost — you get the full pitch price."
                    actionLabel="Add a pitch"
                    onAction={() => navigation.navigate('CreatePitch')}
                    style={{ flex: 1, justifyContent: 'center' }}
                />
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
        >
            <Card style={styles.kpis}>
                <Kpi label="Games next 7 days" value={summary.weekCount} />
                <View style={styles.kpiDivider} />
                <Kpi label="Confirmed earnings" value={formatPrice(summary.earnings)} hint="next 7 days" />
            </Card>
            <Card onPress={() => navigation.navigate('Earnings')} accessibilityLabel="Open earnings">
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Icon name="wallet" size={18} color={colors.primary} style={{ marginRight: spacing.sm }} />
                    <Text style={[type.bodyStrong, { flex: 1 }]}>Earnings</Text>
                    {earnings ? <Text style={type.caption}>{formatPrice(earnings.earned)} paid out</Text> : null}
                    <Icon name="chevronRight" size={18} color={colors.textTertiary} style={{ marginLeft: spacing.xs }} />
                </View>
            </Card>

            {summary.pending ? (
                <View style={styles.notice} accessibilityRole="alert">
                    <Icon name="clock" size={16} color={colors.warning} style={{ marginRight: spacing.sm }} />
                    <Text style={[type.caption, { color: colors.warning, flex: 1 }]}>
                        {summary.pending} pitch{summary.pending > 1 ? 'es are' : ' is'} waiting for review. Players can’t see {summary.pending > 1 ? 'them' : 'it'} yet.
                    </Text>
                </View>
            ) : null}

            <SectionHeader title={`Your pitches (${pitches.length})`} />
            {pitches.map((p) => {
                const info = nextByPitch[String(p.id)];
                return (
                    <View key={p.id}>
                        <PitchCard pitch={p} showStatus onPress={() => navigation.navigate('PitchDetails', { id: p.id })} />
                        <View style={styles.pitchMeta}>
                            <Text style={[type.caption, { flex: 1 }]}>
                                {info ? `${info.count} upcoming · next ${relativeDay(info.next.match_date)} ${formatTime(info.next.match_date)}` : 'No upcoming bookings'}
                            </Text>
                            <Button title="Edit" size="sm" variant="ghost" fullWidth={false} onPress={() => navigation.navigate('CreatePitch', { pitch: p })} />
                        </View>
                    </View>
                );
            })}

            <SectionHeader title="Upcoming bookings" />
            {matches.length ? (
                <Card padded={false}>
                    {[...matches]
                        .sort((a, b) => (a.match_date < b.match_date ? -1 : 1))
                        .slice(0, 8)
                        .map((m, i, arr) => (
                            <View key={m.id} style={[styles.booking, i < arr.length - 1 && styles.divider]}>
                                <View style={styles.when}>
                                    <Text style={styles.whenDay}>{relativeDay(m.match_date)}</Text>
                                    <Text style={styles.whenTime}>{formatTime(m.match_date)}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={type.bodyStrong} numberOfLines={1}>{m.pitch_name}</Text>
                                    <Text style={type.caption}>{m.match_size} · {m.duration} min{m.player_count != null ? ` · ${m.player_count} players` : ''}</Text>
                                </View>
                            </View>
                        ))}
                </Card>
            ) : (
                <Text style={[type.caption, { textAlign: 'center', paddingVertical: spacing.lg }]}>No games booked yet.</Text>
            )}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    kpis: { flexDirection: 'row', paddingVertical: spacing.lg },
    kpi: { flex: 1, alignItems: 'center' },
    kpiValue: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
    kpiDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    notice: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md },
    pitchMeta: { flexDirection: 'row', alignItems: 'center', marginTop: -spacing.sm, marginBottom: spacing.md, paddingHorizontal: spacing.xs },
    booking: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, paddingHorizontal: spacing.lg },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    when: { width: 76, marginRight: spacing.md },
    whenDay: { fontSize: 12, fontWeight: '600', color: colors.primaryPressed },
    whenTime: { fontSize: 16, fontWeight: '700', color: colors.text },
    headerAction: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.lg, minHeight: 44 },
    headerActionText: { color: colors.primary, fontWeight: '600', fontSize: 16, marginLeft: 2 },
});

export default MyPitchesScreen;
