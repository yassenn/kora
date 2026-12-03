import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Avatar, Icon, LoadingState, ErrorState } from '../components/ui';
import { colors, spacing, type } from '../theme';
import { getMatchDetails, getMyRatings, ratePlayers, markAttendance } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n } from '../i18n';

const Stars = ({ value, onChange, label }) => (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 5, now: value || 0 }}>
        {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => onChange(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n}/5`} style={styles.star}>
                <Icon name="star" size={24} color={n <= (value || 0) ? colors.accent : colors.border} />
            </Pressable>
        ))}
    </View>
);

const RatePlayersScreen = ({ route, navigation }) => {
    const { matchId, organizer } = route.params || {};
    const { user } = useAuth();
    const { t } = useI18n();
    const { showFeedback } = useFeedback();
    const [players, setPlayers] = useState([]);
    const [ratings, setRatings] = useState({});
    const [noShow, setNoShow] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        Promise.all([getMatchDetails(matchId), getMyRatings(matchId).catch(() => ({ data: {} }))])
            .then(([m, r]) => {
                const list = m?.data?.players || [];
                setPlayers(list.filter((p) => String(p.id) !== String(user?.id)));
                setRatings(r?.data || {});
                setNoShow(Object.fromEntries(list.map((p) => [p.id, !!Number(p.no_show)])));
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [matchId, user?.id]);

    const toggleNoShow = async (playerId) => {
        const next = !noShow[playerId];
        setNoShow((s) => ({ ...s, [playerId]: next }));
        try {
            await markAttendance(matchId, playerId, next);
        } catch (err) {
            setNoShow((s) => ({ ...s, [playerId]: !next }));
            showFeedback(err.message, null, 'error');
        }
    };

    const save = async () => {
        if (!Object.keys(ratings).length) return navigation.goBack();
        setSaving(true);
        try {
            const res = await ratePlayers(matchId, ratings);
            showFeedback(res?.message, null, 'success');
            navigation.goBack();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <LoadingState />;
    if (error) return <ErrorState message={error} />;

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={[type.body, { color: colors.textSecondary, marginBottom: spacing.md }]}>{t('rate.intro')}</Text>
                {organizer ? <Text style={[type.caption, { marginBottom: spacing.md }]}>{t('rate.organizerHint')}</Text> : null}
                <Card padded={false}>
                    {players.map((p, i) => (
                        <View key={String(p.id)} style={[styles.row, i < players.length - 1 && styles.divider]}>
                            <View style={styles.who}>
                                <Avatar name={p.username} uri={p.profile_picture_url} size={36} />
                                <Text style={[type.bodyStrong, { marginLeft: spacing.md, flex: 1 }]} numberOfLines={1}>{p.username}</Text>
                            </View>
                            <Stars value={ratings[p.id]} onChange={(v) => setRatings((r) => ({ ...r, [p.id]: v }))} label={p.username} />
                            {organizer ? (
                                <Pressable onPress={() => toggleNoShow(p.id)} accessibilityRole="checkbox" accessibilityState={{ checked: !!noShow[p.id] }} style={styles.noShow} hitSlop={6}>
                                    <View style={[styles.box, noShow[p.id] && styles.boxOn]}>{noShow[p.id] ? <Icon name="check" size={14} color={colors.textOnPrimary} /> : null}</View>
                                    <Text style={type.caption}>{t('rate.markNoShow')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    ))}
                </Card>
                <Button title={t('rate.submit')} onPress={save} loading={saving} size="lg" style={{ marginTop: spacing.lg }} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
    row: { padding: spacing.lg },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    who: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
    stars: { flexDirection: 'row' },
    star: { padding: 4 },
    noShow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, minHeight: 32 },
    box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, marginRight: spacing.sm, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: colors.danger, borderColor: colors.danger },
});

export default RatePlayersScreen;
