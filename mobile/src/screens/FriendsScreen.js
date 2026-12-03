import React, { useState, useCallback, useLayoutEffect } from 'react';
import { View, Text, SectionList, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type, radius } from '../theme';
import { Avatar, Button, Icon, EmptyState, ErrorState } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import { getFriends, getPendingFriends, acceptFriendRequest, declineFriendRequest } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';
import { timeAgo, capitalize } from '../utils/format';

const FriendsScreen = ({ navigation }) => {
    const { showFeedback } = useFeedback();
    const [friends, setFriends] = useState([]);
    const [pending, setPending] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <Pressable onPress={() => navigation.navigate('PlayerSearch')} accessibilityRole="button" accessibilityLabel="Find players" hitSlop={8} style={styles.headerAction}>
                    <Icon name="plus" size={18} color={colors.primary} />
                    <Text style={styles.headerActionText}>Add</Text>
                </Pressable>
            ),
        });
    }, [navigation]);

    const load = useCallback(async () => {
        const [f, p] = await Promise.allSettled([getFriends(), getPendingFriends()]);
        if (f.status === 'rejected' && p.status === 'rejected') setError(f.reason?.message);
        else {
            setError(null);
            if (f.status === 'fulfilled') setFriends(f.value?.data || []);
            if (p.status === 'fulfilled') setPending(p.value?.data || []);
        }
        setLoading(false);
        setRefreshing(false);
    }, []);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const act = async (person, accept) => {
        setBusy(`${person.id}:${accept}`);
        try {
            await (accept ? acceptFriendRequest(person.id) : declineFriendRequest(person.id));
            setPending((prev) => prev.filter((p) => p.id !== person.id));
            if (accept) {
                setFriends((prev) => [...prev, person]);
                showFeedback(`You and ${person.username} are friends`, null, 'success');
            }
        } catch (err) {
            showFeedback('Something went wrong', err.message, 'error');
        } finally {
            setBusy(null);
        }
    };

    if (loading) return <SkeletonList count={4} lines={1} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); load(); }} />;

    const sections = [
        ...(pending.length ? [{ key: 'pending', title: `Requests (${pending.length})`, data: pending }] : []),
        { key: 'friends', title: `Friends${friends.length ? ` (${friends.length})` : ''}`, data: friends },
    ];

    return (
        <SectionList
            style={styles.container}
            contentContainerStyle={styles.list}
            sections={sections}
            keyExtractor={(item, i) => `${item.id}-${i}`}
            stickySectionHeadersEnabled={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
            renderSectionHeader={({ section }) => <Text style={[type.overline, styles.sectionTitle]}>{section.title}</Text>}
            renderSectionFooter={({ section }) =>
                section.key === 'friends' && !friends.length ? (
                    <EmptyState
                        icon="users"
                        title="Play with people you know"
                        message="Add friends to invite them to your games in one tap."
                        actionLabel="Find players"
                        onAction={() => navigation.navigate('PlayerSearch')}
                    />
                ) : null
            }
            renderItem={({ item, index, section }) => {
                const last = index === section.data.length - 1;
                const isPending = section.key === 'pending';
                return (
                    <View style={[styles.row, index === 0 && styles.first, last && styles.last, !last && styles.divider]}>
                        <Avatar name={item.username} uri={item.profile_picture_url} size={40} />
                        <View style={{ flex: 1, marginLeft: spacing.md }}>
                            <Text style={type.bodyStrong} numberOfLines={1}>{item.username}</Text>
                            <Text style={type.caption}>
                                {isPending ? `Sent ${timeAgo(item.created_at)}` : capitalize(item.user_type || 'player')}
                            </Text>
                        </View>
                        {isPending ? (
                            <View style={{ flexDirection: 'row' }}>
                                <Button title="Decline" size="sm" variant="ghost" fullWidth={false} onPress={() => act(item, false)} loading={busy === `${item.id}:false`} disabled={!!busy} />
                                <Button title="Accept" size="sm" fullWidth={false} onPress={() => act(item, true)} loading={busy === `${item.id}:true`} disabled={!!busy} style={{ marginLeft: spacing.xs }} />
                            </View>
                        ) : null}
                    </View>
                );
            }}
        />
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    sectionTitle: { marginTop: spacing.md, marginBottom: spacing.sm, marginLeft: spacing.xs },
    row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingHorizontal: spacing.lg, minHeight: 64, paddingVertical: spacing.sm },
    first: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
    last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg, marginBottom: spacing.md },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    headerAction: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.lg, minHeight: 44 },
    headerActionText: { color: colors.primary, fontWeight: '600', fontSize: 16, marginLeft: 2 },
});

export default FriendsScreen;
