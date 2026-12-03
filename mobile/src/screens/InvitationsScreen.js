import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type } from '../theme';
import { Card, Button, Avatar, Badge, EmptyState, ErrorState } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import { getInvitations, respondToInvitation } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { relativeDay, formatTime } from '../utils/format';

const InvitationsScreen = ({ navigation }) => {
    const { user } = useAuth();
    const { showFeedback } = useFeedback();
    const [invites, setInvites] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null);

    const fetchInvites = useCallback(async () => {
        if (!user) return;
        try {
            const res = await getInvitations(user.id);
            setInvites((res?.data || []).filter((i) => !i.status || i.status === 'pending'));
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useFocusEffect(useCallback(() => { fetchInvites(); }, [fetchInvites]));

    const respond = async (invite, status) => {
        setBusy(`${invite.id}:${status}`);
        try {
            await respondToInvitation(invite.id, status);
            setInvites((prev) => prev.filter((i) => i.id !== invite.id));
            if (status === 'accepted') {
                showFeedback("You're in", `See you at ${invite.pitch_name}.`, 'success');
            } else {
                showFeedback('Invite declined', null, 'info');
            }
        } catch (err) {
            showFeedback('Could not respond', err.message, 'error');
        } finally {
            setBusy(null);
        }
    };

    if (loading) return <SkeletonList count={3} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchInvites(); }} />;

    return (
        <FlatList
            style={styles.container}
            contentContainerStyle={styles.list}
            data={invites}
            keyExtractor={(item) => String(item.id)}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchInvites(); }} tintColor={colors.primary} colors={[colors.primary]} />}
            renderItem={({ item }) => (
                <Card>
                    <View style={styles.row}>
                        <Avatar name={item.inviter_name} size={40} />
                        <View style={{ flex: 1, marginLeft: spacing.md }}>
                            <Text style={type.body}>
                                <Text style={{ fontWeight: '700' }}>{item.inviter_name}</Text> invited you to play
                            </Text>
                            <Text style={type.caption}>{relativeDay(item.match_date)} · {formatTime(item.match_date)}</Text>
                        </View>
                    </View>
                    <View style={styles.match}>
                        <Text style={type.headline} numberOfLines={1}>{item.pitch_name}</Text>
                        {item.match_size ? <Badge label={item.match_size} tone="primary" style={{ marginTop: spacing.xs }} /> : null}
                    </View>
                    <View style={styles.actions}>
                        <Button
                            title="Decline"
                            variant="secondary"
                            onPress={() => respond(item, 'declined')}
                            loading={busy === `${item.id}:declined`}
                            disabled={!!busy}
                            style={{ flex: 1 }}
                        />
                        <View style={{ width: spacing.md }} />
                        <Button
                            title="Accept"
                            onPress={() => respond(item, 'accepted')}
                            loading={busy === `${item.id}:accepted`}
                            disabled={!!busy}
                            style={{ flex: 1 }}
                        />
                    </View>
                </Card>
            )}
            ListEmptyComponent={
                <EmptyState
                    icon="mail"
                    title="No invites right now"
                    message="When a friend invites you to a game, it shows up here."
                    actionLabel="Browse open games"
                    onAction={() => navigation.navigate('Matches')}
                />
            }
        />
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    row: { flexDirection: 'row', alignItems: 'center' },
    match: { marginTop: spacing.md, padding: spacing.md, borderRadius: 12, backgroundColor: colors.surfaceMuted },
    actions: { flexDirection: 'row', marginTop: spacing.lg },
});

export default InvitationsScreen;
