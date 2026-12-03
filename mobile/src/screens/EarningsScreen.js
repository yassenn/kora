import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Card, Badge, LoadingState, ErrorState, EmptyState, SectionHeader } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { getEarnings } from '../services/api';
import { useI18n } from '../i18n';
import { formatPrice, formatDateTime, formatDay } from '../utils/format';

const STATUS_TONE = { settled: 'success', confirmed: 'info', collecting: 'neutral' };

const Kpi = ({ label, value, tone }) => (
    <Card style={styles.kpi}>
        <Text style={type.caption}>{label}</Text>
        <Text style={[type.title, { color: tone || colors.text, marginTop: spacing.xs }]}>{value}</Text>
    </Card>
);

// Simple bar chart drawn with Views: one bar per week, labelled with the week's Monday.
const WeekBars = ({ data }) => {
    const max = Math.max(1, ...data.map((d) => d.amount));
    return (
        <View style={styles.chart} accessibilityRole="image" accessibilityLabel={data.map((d) => `${formatDay(d.week)}: ${formatPrice(d.amount)}`).join(', ')}>
            {data.slice(-8).map((d) => (
                <View key={d.week} style={styles.barCol}>
                    <Text style={styles.barValue}>{Math.round(d.amount)}€</Text>
                    <View style={[styles.bar, { height: Math.max(4, (d.amount / max) * 120) }]} />
                    <Text style={styles.barLabel} numberOfLines={1}>{formatDay(d.week).split(' ').slice(1).join(' ')}</Text>
                </View>
            ))}
        </View>
    );
};

const EarningsScreen = () => {
    const { t } = useI18n();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await getEarnings();
            setData(res.data);
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    if (error && !data) return <ErrorState message={error} onRetry={load} />;
    if (!data) return <LoadingState />;

    const empty = !data.games.length;
    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
                <View style={styles.kpis}>
                    <Kpi label={t('earn.earned')} value={formatPrice(data.earned)} tone={colors.success} />
                    <Kpi label={t('earn.upcoming')} value={formatPrice(data.upcoming)} />
                    <Kpi label={t('earn.pending')} value={formatPrice(data.pending)} tone={colors.textSecondary} />
                </View>
                {empty ? (
                    <EmptyState icon="wallet" title={t('title.earnings')} message={t('earn.empty')} />
                ) : (
                    <>
                        {data.by_week.length ? (
                            <>
                                <SectionHeader title={t('earn.byWeek')} />
                                <Card><WeekBars data={data.by_week} /></Card>
                            </>
                        ) : null}
                        {data.by_pitch.length > 1 ? (
                            <>
                                <SectionHeader title={t('earn.byPitch')} style={{ marginTop: spacing.md }} />
                                <Card padded={false}>
                                    {data.by_pitch.map((p, i) => (
                                        <View key={p.pitch} style={[styles.row, i < data.by_pitch.length - 1 && styles.divider]}>
                                            <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>{p.pitch}</Text>
                                            <Text style={type.bodyStrong}>{formatPrice(p.amount)}</Text>
                                        </View>
                                    ))}
                                </Card>
                            </>
                        ) : null}
                        <SectionHeader title={t('earn.recent')} style={{ marginTop: spacing.md }} />
                        <Card padded={false}>
                            {data.games.map((g, i) => (
                                <View key={g.match_id} style={[styles.row, i < data.games.length - 1 && styles.divider]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={type.bodyStrong} numberOfLines={1}>{g.pitch_name}</Text>
                                        <Text style={type.caption}>{formatDateTime(g.match_date)}</Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text style={type.bodyStrong}>{formatPrice(g.amount)}</Text>
                                        <Badge label={t(g.status === 'settled' ? 'earn.earned' : g.status === 'confirmed' ? 'earn.upcoming' : 'earn.pending')} tone={STATUS_TONE[g.status]} style={{ marginTop: 2 }} />
                                    </View>
                                </View>
                            ))}
                        </Card>
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
    kpi: { flexGrow: 1, flexBasis: 150, marginBottom: 0 },
    chart: { flexDirection: 'row', alignItems: 'flex-end', height: 170, justifyContent: 'space-around' },
    barCol: { alignItems: 'center', flex: 1 },
    bar: { width: 22, borderRadius: radius.sm, backgroundColor: colors.primary },
    barValue: { fontSize: 11, color: colors.textSecondary, marginBottom: 4 },
    barLabel: { fontSize: 11, color: colors.textTertiary, marginTop: 6 },
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 56 },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});

export default EarningsScreen;
