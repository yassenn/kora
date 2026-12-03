import React, { useState, useCallback, useLayoutEffect } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, type, radius } from '../theme';
import { Card, Icon, EmptyState, ErrorState } from '../components/ui';
import { SkeletonList } from '../components/ui/Skeleton';
import { getNotifications, markNotificationRead, getInvitations } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { timeAgo } from '../utils/format';

const NotificationsScreen = ({ navigation }) => {
    const { user } = useAuth();
    const [items, setItems] = useState([]);
    const [inviteCount, setInviteCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);

    const unread = items.filter((n) => !Number(n.is_read));

    const markAll = useCallback(async () => {
        const ids = items.filter((n) => !Number(n.is_read)).map((n) => n.id);
        setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
        await Promise.allSettled(ids.map((id) => markNotificationRead(id)));
    }, [items]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: unread.length
                ? () => (
                    <Pressable onPress={markAll} accessibilityRole="button" hitSlop={8} style={styles.headerAction}>
                        <Text style={styles.headerActionText}>Mark all read</Text>
                    </Pressable>
                )
                : undefined,
        });
    }, [navigation, unread.length, markAll]);

    const fetchData = useCallback(async () => {
        if (!user) return;
        const [n, i] = await Promise.allSettled([getNotifications(user.id), getInvitations(user.id)]);
        if (n.status === 'fulfilled' && n.value?.success) {
            setItems([...(n.value.data || [])].sort((a, b) => new Date(String(b.created_at).replace(' ', 'T')) - new Date(String(a.created_at).replace(' ', 'T'))));
            setError(null);
        } else if (n.status === 'rejected') {
            setError(n.reason?.message);
        }
        if (i.status === 'fulfilled' && i.value?.success) setInviteCount((i.value.data || []).length);
        setLoading(false);
        setRefreshing(false);
    }, [user]);

    useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

    const open = async (item) => {
        if (!Number(item.is_read)) {
            setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)));
            markNotificationRead(item.id).catch(() => {});
        }
    };

    if (loading) return <SkeletonList count={5} lines={1} />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchData(); }} />;

    return (
        <FlatList
            style={styles.container}
            contentContainerStyle={styles.list}
            data={items}
            keyExtractor={(item) => String(item.id)}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={colors.primary} colors={[colors.primary]} />}
            ListHeaderComponent={
                inviteCount ? (
                    <Card onPress={() => navigation.navigate('Invitations')} style={styles.banner} accessibilityLabel={`${inviteCount} pending match invites`}>
                        <View style={styles.row}>
                            <View style={[styles.lead, { backgroundColor: colors.accentSoft }]}>
                                <Icon name="mail" size={18} color="#7A5A00" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={type.bodyStrong}>{inviteCount} match invite{inviteCount > 1 ? 's' : ''} waiting</Text>
                                <Text style={type.caption}>Accept or decline before the game fills up</Text>
                            </View>
                            <Icon name="chevronRight" size={18} color={colors.textTertiary} />
                        </View>
                    </Card>
                ) : null
            }
            renderItem={({ item, index }) => {
                const isUnread = !Number(item.is_read);
                const first = index === 0;
                const last = index === items.length - 1;
                return (
                    <Pressable
                        onPress={() => open(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`${isUnread ? 'Unread. ' : ''}${item.message}`}
                        style={({ pressed }) => [
                            styles.item,
                            first && styles.itemFirst,
                            last && styles.itemLast,
                            !last && styles.divider,
                            pressed && { backgroundColor: colors.surfaceMuted },
                        ]}
                    >
                        <View style={[styles.lead, isUnread && { backgroundColor: colors.primarySoft }]}>
                            <Icon name="bell" size={16} color={isUnread ? colors.primaryPressed : colors.textTertiary} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[type.body, isUnread && { fontWeight: '600' }]}>{item.message}</Text>
                            <Text style={[type.caption, { marginTop: 2 }]}>{timeAgo(item.created_at)}</Text>
                        </View>
                        {isUnread ? <View style={styles.dot} accessibilityElementsHidden /> : null}
                    </Pressable>
                );
            }}
            ListEmptyComponent={<EmptyState icon="bell" title="You're all caught up" message="Game updates, invites and friend requests will show up here." />}
        />
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    banner: { marginBottom: spacing.lg },
    row: { flexDirection: 'row', alignItems: 'center' },
    item: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 64 },
    itemFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
    itemLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    lead: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginLeft: spacing.sm },
    headerAction: { marginRight: spacing.lg, minHeight: 44, justifyContent: 'center' },
    headerActionText: { color: colors.primary, fontWeight: '600', fontSize: 15 },
});

export default NotificationsScreen;
