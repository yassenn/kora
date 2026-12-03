import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type } from '../theme';
import { TextField, EmptyState, ErrorState, Chip } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import FilterChips from '../components/FilterChips';
import PitchCard from '../components/PitchCard';
import { getPitches } from '../services/api';
import { useI18n } from '../i18n';
import { canLocate, getPosition } from '../utils/location';

const SURFACES = ['artificial', 'natural', 'indoor', 'concrete'];
const SURFACE_LABEL = { artificial: 'Artificial', natural: 'Grass', indoor: 'Indoor', concrete: 'Concrete' };

const PitchesListScreen = ({ navigation }) => {
    const { t } = useI18n();
    const [pitches, setPitches] = useState([]);
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [surface, setSurface] = useState(null);
    const [maxPrice, setMaxPrice] = useState(null);
    const [sort, setSort] = useState(null);
    const [near, setNear] = useState(null);
    const [locating, setLocating] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [locError, setLocError] = useState(null);

    // Search on the server, but wait until the user stops typing.
    useEffect(() => {
        const id = setTimeout(() => setDebounced(query.trim()), 300);
        return () => clearTimeout(id);
    }, [query]);

    const filters = useMemo(() => {
        const f = { q: debounced || undefined, surface: surface || undefined, max_price: maxPrice || undefined, sort: sort || undefined };
        if (near) Object.assign(f, { lat: near.lat, lng: near.lng, sort: sort || 'distance' });
        return f;
    }, [debounced, surface, maxPrice, sort, near]);

    const fetchPitches = useCallback(async () => {
        try {
            const res = await getPitches(filters);
            // Owners also get their own pending pitches back; the public list shows approved ones only.
            setPitches((res?.data || []).filter((p) => p.status === 'approved'));
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [filters]);

    useFocusEffect(useCallback(() => { fetchPitches(); }, [fetchPitches]));

    const toggleNear = async () => {
        if (near) return setNear(null);
        setLocating(true);
        setLocError(null);
        const pos = await getPosition();
        setLocating(false);
        if (pos) setNear(pos);
        else setLocError(t('filter.noLocation'));
    };

    const hasFilters = !!(debounced || surface || maxPrice || sort || near);
    const reset = () => { setQuery(''); setSurface(null); setMaxPrice(null); setSort(null); setNear(null); };

    if (loading) return <SkeletonList count={5} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchPitches(); }} />;

    return (
        <View style={styles.container}>
            <FlatList
                data={pitches}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.list}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={
                    <View style={{ marginBottom: spacing.sm }}>
                        <TextField
                            value={query}
                            onChangeText={setQuery}
                            placeholder={t('filter.search')}
                            returnKeyType="search"
                            autoCorrect={false}
                            accessibilityLabel={t('filter.search')}
                        />
                        <View style={styles.row}>
                            {canLocate() ? <Chip label={locating ? t('filter.locating') : t('filter.near')} selected={!!near} onPress={toggleNear} style={styles.chip} /> : null}
                            <Chip label="Cheapest" selected={sort === 'price'} onPress={() => setSort(sort === 'price' ? null : 'price')} style={styles.chip} />
                            <Chip label="Top rated" selected={sort === 'rating'} onPress={() => setSort(sort === 'rating' ? null : 'rating')} style={styles.chip} />
                            {hasFilters ? <Chip label={t('filter.reset')} onPress={reset} style={styles.chip} /> : null}
                        </View>
                        {locError ? <Text style={[type.caption, { color: colors.danger }]}>{locError}</Text> : null}
                        <FilterChips value={surface} onChange={setSurface} options={SURFACES.map((s) => ({ label: SURFACE_LABEL[s], value: s }))} />
                        <FilterChips value={maxPrice} onChange={setMaxPrice} options={[40, 60, 80, 100].map((p) => ({ label: `≤ ${p} €/h`, value: p }))} />
                    </View>
                }
                renderItem={({ item }) => <PitchCard pitch={item} onPress={() => navigation.navigate('PitchDetails', { id: item.id })} />}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchPitches(); }} tintColor={colors.primary} colors={[colors.primary]} />}
                ListEmptyComponent={
                    hasFilters ? (
                        <EmptyState icon="search" title="No matches" message="Try fewer filters or another area." actionLabel={t('filter.reset')} onAction={reset} />
                    ) : (
                        <EmptyState icon="stadium" title="No pitches yet" message="New venues are added every week. Pull to refresh." />
                    )
                }
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    row: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.xs },
    chip: { marginRight: spacing.xs, marginBottom: spacing.xs },
});

export default PitchesListScreen;
