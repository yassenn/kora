import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, ScrollView, Modal, Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Badge, Avatar, Icon, EmptyState, LoadingState, ErrorState } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { getSuspiciousUsers, getUserSuspiciousActivity } from '../services/api';
import { formatDateTime } from '../utils/format';

// metadata / attempted_data arrive as JSON strings (or already-parsed objects); never crash on bad data.
const parse = (v) => {
    if (v && typeof v === 'object') return v;
    try {
        return JSON.parse(v || '{}') || {};
    } catch {
        return { raw: String(v) };
    }
};

const Meta = ({ label, value }) =>
    value ? (
        <View style={styles.meta}>
            <Text style={[type.caption, styles.metaLabel]}>{label}</Text>
            <Text style={[type.body, { flex: 1 }]} selectable>{value}</Text>
        </View>
    ) : null;

const AdminSuspiciousScreen = () => {
    const [users, setUsers] = useState(null);
    const [error, setError] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [selected, setSelected] = useState(null);
    const [activity, setActivity] = useState(null);
    const [activityError, setActivityError] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await getSuspiciousUsers();
            setUsers(res?.data || []);
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const open = async (user) => {
        setSelected(user);
        setActivity(null);
        setActivityError(null);
        try {
            const res = await getUserSuspiciousActivity(user.id);
            setActivity(res?.data || []);
        } catch (err) {
            setActivityError(err.message);
        }
    };

    if (error && !users) return <ErrorState message={error} onRetry={load} />;
    if (!users) return <LoadingState />;

    return (
        <View style={styles.container}>
            <FlatList
                data={users}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
                ListHeaderComponent={<Text style={[type.caption, { marginBottom: spacing.md }]}>Accounts flagged for invalid or tampered requests. Tap one to see what they sent.</Text>}
                renderItem={({ item }) => (
                    <Card onPress={() => open(item)} accessibilityLabel={`${item.username}, flagged`}>
                        <View style={styles.row}>
                            <Avatar name={item.username} size={40} />
                            <View style={{ flex: 1, marginLeft: spacing.md }}>
                                <Text style={type.bodyStrong} numberOfLines={1}>{item.username}</Text>
                                <Text style={type.caption} numberOfLines={1}>{item.email}</Text>
                            </View>
                            <Badge label="Flagged" tone="danger" icon="warning" />
                        </View>
                    </Card>
                )}
                ListEmptyComponent={<EmptyState icon="shield" title="All clear" message="No accounts are flagged right now." />}
            />

            <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
                <SafeAreaView style={styles.container}>
                    <View style={styles.modalHeader}>
                        <Text style={[type.headline, { flex: 1 }]} numberOfLines={1}>{selected?.username}</Text>
                        <Pressable onPress={() => setSelected(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
                            <Icon name="close" size={20} color={colors.text} />
                        </Pressable>
                    </View>
                    {activityError ? (
                        <ErrorState message={activityError} onRetry={() => open(selected)} />
                    ) : !activity ? (
                        <LoadingState />
                    ) : (
                        <ScrollView contentContainerStyle={styles.list}>
                            {activity.length ? null : <EmptyState icon="shield" title="No activity recorded" />}
                            {activity.map((a) => {
                                const meta = parse(a.metadata);
                                const attempted = parse(a.attempted_data);
                                return (
                                    <Card key={a.id} style={styles.activity}>
                                        <Text style={[type.bodyStrong, { color: colors.danger }]}>{a.activity_type}</Text>
                                        <Text style={[type.caption, { marginBottom: spacing.sm }]}>{formatDateTime(a.created_at)}</Text>
                                        <Meta label="Location" value={meta.geo_location} />
                                        <Meta label="IP" value={a.ip_address} />
                                        <Meta label="Device" value={[meta.phone_model, meta.os, meta.android_version].filter(Boolean).join(' · ')} />
                                        <Text style={[type.caption, { marginTop: spacing.sm, marginBottom: spacing.xs }]}>Attempted data</Text>
                                        <Text style={styles.code} selectable>{JSON.stringify(attempted, null, 2)}</Text>
                                    </Card>
                                );
                            })}
                        </ScrollView>
                    )}
                </SafeAreaView>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    row: { flexDirection: 'row', alignItems: 'center' },
    modalHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
    close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    activity: { borderLeftWidth: 3, borderLeftColor: colors.danger },
    meta: { flexDirection: 'row', marginBottom: 2 },
    metaLabel: { width: 72 },
    code: { fontFamily: 'Courier', fontSize: 12, color: colors.textSecondary, backgroundColor: colors.surfaceMuted, padding: spacing.sm, borderRadius: radius.sm },
});

export default AdminSuspiciousScreen;
