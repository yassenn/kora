import React, { useState, useCallback, useLayoutEffect, useMemo } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, Pressable, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing } from '../theme';
import { Segmented, EmptyState, ErrorState, Icon, Chip } from '../components/ui';
import FilterChips from '../components/FilterChips';
import { useI18n } from '../i18n';
import { canLocate, getPosition } from '../utils/location';
import { toLocalDateString, formatDay } from '../utils/format';
import { SkeletonList } from '../components/ui/Skeleton';
import MatchCard from '../components/MatchCard';
import { getPublicMatches, getUpcomingMatches } from '../services/api';
import { useAuth } from '../context/AuthContext';

const MatchesListScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [open, setOpen] = useState([]);
    const [mine, setMine] = useState([]);
    const [tab, setTab] = useState('open');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const { t } = useI18n();
    const [day, setDay] = useState(null);
    const [size, setSize] = useState(null);
    const [openOnly, setOpenOnly] = useState(false);
    const [near, setNear] = useState(null); // { lat, lng } when "Near me" is on

    const filters = useMemo(() => {
        const f = { open_only: openOnly ? 1 : undefined, size: size || undefined };
        if (day !== null) {
            const d = new Date();
            d.setDate(d.getDate() + day);
            f.date = toLocalDateString(d);
        }
        if (near) Object.assign(f, { lat: near.lat, lng: near.lng, radius_km: 15 });
        return f;
    }, [day, size, openOnly, near]);

    const toggleNear = async () => {
        if (near) return setNear(null);
        const pos = await getPosition();
        if (pos) setNear(pos);
    };

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <Pressable
                    onPress={() => navigation.navigate('CreateMatch')}
                    accessibilityRole="button"
                    accessibilityLabel="Host a new game"
                    hitSlop={8}
                    style={styles.headerAction}
                >
                    <Icon name="plus" size={18} color={colors.primary} />
                    <Text style={styles.headerActionText}>New</Text>
                </Pressable>
            ),
        });
    }, [navigation]);

    const fetchMatches = useCallback(async () => {
        const [pub, up] = await Promise.allSettled([getPublicMatches(filters), user ? getUpcomingMatches(user.id) : Promise.resolve({ success: true, data: [] })]);
        if (pub.status === 'rejected' && up.status === 'rejected') {
            setError(pub.reason?.message || 'Could not load games');
        } else {
            setError(null);
            setOpen(pub.status === 'fulfilled' && pub.value?.success ? pub.value.data || [] : []);
            setMine(up.status === 'fulfilled' && up.value?.success ? up.value.data || [] : []);
        }
        setLoading(false);
        setRefreshing(false);
    }, [user, filters]);

    useFocusEffect(useCallback(() => { fetchMatches(); }, [fetchMatches]));

    const myIds = useMemo(() => new Set(mine.map((m) => String(m.id))), [mine]);
    const data = tab === 'open' ? open : mine;

    if (loading) return <SkeletonList count={4} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchMatches(); }} />;

    return (
        <View style={styles.container}>
            <View style={styles.tabs}>
                <Segmented
                    value={tab}
                    onChange={setTab}
                    options={[
                        { label: `Open games${open.length ? ` (${open.length})` : ''}`, value: 'open' },
                        { label: `My games${mine.length ? ` (${mine.length})` : ''}`, value: 'mine' },
                    ]}
                />
                {tab === 'open' ? (
                    <View style={{ marginTop: spacing.sm }}>
                        <FilterChips
                            value={day}
                            onChange={setDay}
                            options={[
                                { label: t('filter.any'), value: null },
                                { label: t('filter.today'), value: 0 },
                                { label: t('filter.tomorrow'), value: 1 },
                                ...[2, 3, 4, 5, 6].map((n) => {
                                    const d = new Date();
                                    d.setDate(d.getDate() + n);
                                    return { label: formatDay(d), value: n };
                                }),
                            ]}
                        />
                        <View style={styles.row}>
                            {canLocate() ? <Chip label={t('filter.near')} selected={!!near} onPress={toggleNear} style={styles.chip} /> : null}
                            <Chip label={t('filter.openOnly')} selected={openOnly} onPress={() => setOpenOnly((v) => !v)} style={styles.chip} />
                        </View>
                        <FilterChips value={size} onChange={setSize} options={['5v5', '6v6', '7v7', '8v8', '9v9', '11v11'].map((v) => ({ label: v, value: v }))} />
                    </View>
                ) : null}
            </View>
            <FlatList
                data={data}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                    <MatchCard match={item} joined={myIds.has(String(item.id))} onPress={() => navigation.navigate('MatchDetails', { id: item.id })} />
                )}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchMatches(); }} tintColor={colors.primary} colors={[colors.primary]} />}
                ListEmptyComponent={
                    tab === 'open' ? (
                        <EmptyState
                            icon="ball"
                            title="No open games right now"
                            message="Be the first — book a pitch and let other players join and split the cost."
                            actionLabel="Host a game"
                            onAction={() => navigation.navigate('CreateMatch')}
                        />
                    ) : (
                        <EmptyState
                            icon="calendar"
                            title="You haven't joined any games"
                            message="Pick an open game to see it here."
                            actionLabel="See open games"
                            onAction={() => setTab('open')}
                        />
                    )
                }
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    row: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.xs },
    chip: { marginRight: spacing.xs },
    tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, width: '100%', maxWidth: 720, alignSelf: 'center' },
    list: { padding: spacing.lg, paddingTop: spacing.sm, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    headerAction: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.lg, minHeight: 44 },
    headerActionText: { color: colors.primary, fontWeight: '600', fontSize: 16, marginLeft: 2 },
});

export default MatchesListScreen;
