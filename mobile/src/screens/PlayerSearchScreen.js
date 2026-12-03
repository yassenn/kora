import React, { useState, useEffect, useRef } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { colors, spacing, type, radius } from '../theme';
import { TextField, Avatar, Button, Badge, EmptyState } from '../components/ui';
import { getUsers, sendFriendRequest, getFriends } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { capitalize } from '../utils/format';

// Search-as-you-type (debounced) instead of a separate Search button.
const PlayerSearchScreen = () => {
    const { user } = useAuth();
    const { showFeedback } = useFeedback();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [friendIds, setFriendIds] = useState(new Set());
    const [sent, setSent] = useState(new Set());
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(null);
    const timer = useRef(null);

    useEffect(() => {
        getFriends().then((r) => setFriendIds(new Set((r?.data || []).map((f) => f.id)))).catch(() => {});
    }, []);

    useEffect(() => {
        clearTimeout(timer.current);
        const q = query.trim();
        if (q.length < 2) {
            setResults([]);
            setLoading(false);
            return undefined;
        }
        setLoading(true);
        timer.current = setTimeout(async () => {
            try {
                const res = await getUsers(q);
                setResults((res?.data || []).filter((u) => u.id !== user.id));
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        }, 300);
        return () => clearTimeout(timer.current);
    }, [query, user.id]);

    const add = async (person) => {
        setBusy(person.id);
        try {
            await sendFriendRequest(person.id);
            setSent((prev) => new Set(prev).add(person.id));
            showFeedback('Request sent', `${person.username} will see it in their friends list.`, 'success');
        } catch (err) {
            showFeedback('Could not send request', err.message, 'error');
        } finally {
            setBusy(null);
        }
    };

    const q = query.trim();

    return (
        <View style={styles.container}>
            <View style={styles.search}>
                <TextField
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search by username"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    autoFocus
                    style={{ marginBottom: 0 }}
                    accessibilityLabel="Search players by username"
                />
            </View>
            <FlatList
                data={results}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.list}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={loading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.md }} /> : null}
                renderItem={({ item, index }) => {
                    const last = index === results.length - 1;
                    const isFriend = friendIds.has(item.id);
                    const isSent = sent.has(item.id);
                    return (
                        <View style={[styles.row, index === 0 && styles.first, last && styles.last, !last && styles.divider]}>
                            <Avatar name={item.username} uri={item.profile_picture_url} size={40} />
                            <View style={{ flex: 1, marginLeft: spacing.md }}>
                                <Text style={type.bodyStrong} numberOfLines={1}>{item.username}</Text>
                                <Text style={type.caption}>{capitalize(item.user_type || 'player')}</Text>
                            </View>
                            {isFriend ? (
                                <Badge label="Friends" tone="primary" icon="check" style={{ alignSelf: 'center' }} />
                            ) : isSent ? (
                                <Badge label="Requested" tone="neutral" style={{ alignSelf: 'center' }} />
                            ) : (
                                <Button title="Add" size="sm" variant="tonal" icon="plus" fullWidth={false} loading={busy === item.id} onPress={() => add(item)} />
                            )}
                        </View>
                    );
                }}
                ListEmptyComponent={
                    loading ? null : q.length < 2 ? (
                        <EmptyState icon="search" title="Find players" message="Type at least 2 letters of a username." />
                    ) : (
                        <EmptyState icon="users" title="No players found" message={`Nobody matches “${q}”. Check the spelling or try fewer letters.`} />
                    )
                }
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    search: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, width: '100%', maxWidth: 720, alignSelf: 'center' },
    list: { padding: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingHorizontal: spacing.lg, minHeight: 64, paddingVertical: spacing.sm },
    first: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
    last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});

export default PlayerSearchScreen;
