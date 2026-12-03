import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, StyleSheet, KeyboardAvoidingView, Platform, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Icon, ErrorState } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { getMessages, sendMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n } from '../i18n';
import { formatTime, relativeDay } from '../utils/format';

const POLL_MS = 4000;

const MatchChatScreen = ({ route, navigation }) => {
    const { matchId, title } = route.params || {};
    const { user } = useAuth();
    const { t } = useI18n();
    const { showFeedback } = useFeedback();
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const lastId = useRef(0);
    const listRef = useRef(null);

    useEffect(() => {
        if (title) navigation.setOptions({ title });
    }, [navigation, title]);

    const load = useCallback(async () => {
        try {
            const res = await getMessages(matchId, lastId.current);
            const fresh = res?.data || [];
            if (fresh.length) {
                lastId.current = fresh[fresh.length - 1].id;
                setMessages((prev) => [...prev, ...fresh]);
            }
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [matchId]);

    // Poll only while the screen is visible.
    useFocusEffect(
        useCallback(() => {
            load();
            const id = setInterval(load, POLL_MS);
            return () => clearInterval(id);
        }, [load]),
    );

    const send = async () => {
        const body = text.trim();
        if (!body || sending) return;
        setSending(true);
        try {
            await sendMessage(matchId, body);
            setText('');
            await load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        } finally {
            setSending(false);
        }
    };

    if (error && !messages.length) return <ErrorState message={error} onRetry={load} />;

    const renderItem = ({ item, index }) => {
        const mine = String(item.user_id) === String(user?.id);
        const prev = messages[index - 1];
        const showName = !mine && (!prev || prev.user_id !== item.user_id);
        const newDay = !prev || String(prev.created_at).slice(0, 10) !== String(item.created_at).slice(0, 10);
        return (
            <View>
                {newDay ? <Text style={styles.day}>{relativeDay(item.created_at)}</Text> : null}
                <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    {showName ? <Text style={styles.name}>{item.username}</Text> : null}
                    <Text style={[type.body, mine && { color: colors.textOnPrimary }]}>{item.body}</Text>
                    <Text style={[styles.time, mine && { color: colors.primaryMuted }]}>{formatTime(item.created_at)}</Text>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
                {loading ? (
                    <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
                ) : (
                    <FlatList
                        ref={listRef}
                        data={messages}
                        keyExtractor={(m) => String(m.id)}
                        renderItem={renderItem}
                        contentContainerStyle={styles.list}
                        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
                        ListEmptyComponent={<Text style={[type.caption, styles.empty]}>{t('chat.empty')}</Text>}
                    />
                )}
                <View style={styles.composer}>
                    <TextInput
                        value={text}
                        onChangeText={setText}
                        placeholder={t('chat.placeholder')}
                        placeholderTextColor={colors.textTertiary}
                        style={styles.input}
                        multiline
                        maxLength={500}
                        accessibilityLabel={t('chat.placeholder')}
                        onSubmitEditing={send}
                        blurOnSubmit={false}
                    />
                    <Pressable
                        onPress={send}
                        disabled={!text.trim() || sending}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.send')}
                        style={[styles.send, (!text.trim() || sending) && { opacity: 0.4 }]}
                    >
                        {sending ? <ActivityIndicator color={colors.textOnPrimary} /> : <Icon name="send" color={colors.textOnPrimary} size={18} />}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    list: { padding: spacing.lg, paddingBottom: spacing.md, width: '100%', maxWidth: 720, alignSelf: 'center', flexGrow: 1 },
    empty: { textAlign: 'center', marginTop: spacing.xxl, paddingHorizontal: spacing.xl },
    day: { ...type.caption, textAlign: 'center', marginVertical: spacing.md, color: colors.textTertiary },
    bubble: { maxWidth: '80%', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.xs },
    mine: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 4 },
    theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
    name: { fontSize: 12, fontWeight: '600', color: colors.primaryPressed, marginBottom: 2 },
    time: { fontSize: 11, color: colors.textTertiary, marginTop: 2, alignSelf: 'flex-end' },
    composer: {
        flexDirection: 'row', alignItems: 'flex-end', padding: spacing.sm, paddingHorizontal: spacing.md,
        backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
    },
    input: {
        flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 12,
        backgroundColor: colors.surfaceMuted, color: colors.text, fontSize: 16,
    },
    send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
});

export default MatchChatScreen;
