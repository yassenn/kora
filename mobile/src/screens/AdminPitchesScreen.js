import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing } from '../theme';
import { Card, Button, Segmented, MenuRow, EmptyState, ErrorState } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import PitchCard from '../components/PitchCard';
import { getPitches, updatePitchStatus } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';

// Admin = a review queue first. The old dashboard called getUsers() without a search term,
// which the API rejects (400), so it never loaded; platform stats need a dedicated endpoint.

const AdminPitchesScreen = ({ navigation }) => {
    const { showFeedback, confirm } = useFeedback();
    const [pitches, setPitches] = useState([]);
    const [tab, setTab] = useState('pending');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await getPitches();
            setPitches(res?.data || []);
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const counts = useMemo(() => ({
        pending: pitches.filter((p) => p.status === 'pending').length,
        approved: pitches.filter((p) => p.status === 'approved').length,
        denied: pitches.filter((p) => p.status === 'denied').length,
    }), [pitches]);

    const setStatus = async (pitch, status) => {
        if (status === 'denied') {
            const ok = await confirm({
                title: pitch.status === 'approved' ? `Unlist ${pitch.name}?` : `Reject ${pitch.name}?`,
                message: 'Players won’t see it or be able to book it. The owner can edit and resubmit.',
                confirmLabel: pitch.status === 'approved' ? 'Unlist pitch' : 'Reject pitch',
                destructive: true,
            });
            if (!ok) return;
        }
        setBusy(`${pitch.id}:${status}`);
        try {
            await updatePitchStatus(pitch.id, status);
            setPitches((prev) => prev.map((p) => (p.id === pitch.id ? { ...p, status } : p)));
            showFeedback(status === 'approved' ? `${pitch.name} is live` : `${pitch.name} rejected`, null, status === 'approved' ? 'success' : 'info');
        } catch (err) {
            showFeedback('Could not update pitch', err.message, 'error');
        } finally {
            setBusy(null);
        }
    };

    if (loading) return <SkeletonList count={4} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); load(); }} />;

    const data = pitches.filter((p) => p.status === tab);

    return (
        <FlatList
            style={styles.container}
            contentContainerStyle={styles.list}
            data={data}
            keyExtractor={(p) => String(p.id)}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
            ListHeaderComponent={
                <View>
                    <Card padded={false} style={{ marginBottom: spacing.lg }}>
                        <MenuRow icon="shield" label="Security audit" onPress={() => navigation.navigate('AdminSuspicious')} last />
                    </Card>
                    <Segmented
                        value={tab}
                        onChange={setTab}
                        options={[
                            { label: `To review (${counts.pending})`, value: 'pending' },
                            { label: `Live (${counts.approved})`, value: 'approved' },
                            { label: `Rejected (${counts.denied})`, value: 'denied' },
                        ]}
                    />
                    <View style={{ height: spacing.lg }} />
                </View>
            }
            renderItem={({ item }) => (
                <View>
                    <PitchCard pitch={item} onPress={() => navigation.navigate('Pitches', { screen: 'PitchDetails', params: { id: item.id } })} />
                    <View style={styles.actions}>
                        {item.status !== 'denied' ? (
                            <Button
                                title={item.status === 'approved' ? 'Unlist' : 'Reject'}
                                variant="danger"
                                size="sm"
                                onPress={() => setStatus(item, 'denied')}
                                loading={busy === `${item.id}:denied`}
                                disabled={!!busy}
                                style={{ flex: 1 }}
                            />
                        ) : null}
                        {item.status !== 'approved' ? (
                            <Button
                                title="Approve"
                                size="sm"
                                onPress={() => setStatus(item, 'approved')}
                                loading={busy === `${item.id}:approved`}
                                disabled={!!busy}
                                style={{ flex: 1, marginLeft: item.status !== 'denied' ? spacing.sm : 0 }}
                            />
                        ) : null}
                    </View>
                </View>
            )}
            ListEmptyComponent={
                <EmptyState
                    icon={tab === 'pending' ? 'check' : 'stadium'}
                    title={tab === 'pending' ? 'Review queue is empty' : tab === 'approved' ? 'No live pitches' : 'No rejected pitches'}
                    message={tab === 'pending' ? 'New pitch submissions from owners will appear here.' : undefined}
                />
            }
        />
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    actions: { flexDirection: 'row', marginTop: -spacing.xs, marginBottom: spacing.lg },
});

export default AdminPitchesScreen;
