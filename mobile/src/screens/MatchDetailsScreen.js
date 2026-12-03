import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Share, Linking, Platform } from 'react-native';
import { Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import PlayerPickerModal from '../components/PlayerPickerModal';
import { Button, Card, Badge, Avatar, ProgressBar, InfoRow, LoadingState, ErrorState, SectionHeader } from '../components/ui';
import { colors, spacing, type } from '../theme';
import {
    getMatchDetails,
    getPitchDetails,
    joinMatch,
    leaveMatch,
    sendInvitation,
    getMatchInvitations,
    joinWaitlist,
    leaveWaitlist,
    cancelMatch,
    shareUrlForMatch,
} from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n } from '../i18n';
import { formatDay, formatTime, formatDateTime, formatPrice, capitalize } from '../utils/format';

const PAYMENT_BADGE = {
    authorized: { key: 'game.heldBadge', tone: 'info', icon: 'card' },
    captured: { key: 'game.charged', tone: 'success', icon: 'check' },
    refunded: { key: 'game.refunded', tone: 'neutral', icon: 'euro' },
    released: { key: 'game.released', tone: 'neutral', icon: 'euro' },
};

const MatchDetailsScreen = ({ route, navigation }) => {
    const matchId = route.params?.id || route.params?.matchId;
    const { user } = useAuth();
    const { t } = useI18n();
    const { showFeedback, confirm } = useFeedback();
    const [match, setMatch] = useState(null);
    const [pitch, setPitch] = useState(null);
    const [invitedIds, setInvitedIds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [inviteOpen, setInviteOpen] = useState(false);

    const fetchDetails = useCallback(async () => {
        setError(null);
        try {
            const matchRes = await getMatchDetails(matchId);
            if (!matchRes?.success) throw new Error(matchRes?.message || 'Game not found');
            const m = matchRes.data;
            setMatch(m);
            // Invite list is only visible to people in the game.
            const involved = String(m.creator_id) === String(user?.id) || (m.players || []).some((p) => String(p.id) === String(user?.id));
            if (involved) {
                getMatchInvitations(matchId)
                    .then((r) => setInvitedIds((r?.data || []).map((i) => i.invitee_id)))
                    .catch(() => {});
            }
            getPitchDetails(m.pitch_id).then((p) => p?.success && setPitch(p.data)).catch(() => {});
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [matchId, user?.id]);

    useEffect(() => { fetchDetails(); }, [fetchDetails]);
    // Refresh when coming back from chat/ratings.
    useFocusEffect(useCallback(() => { if (match) fetchDetails(); }, [fetchDetails])); // eslint-disable-line react-hooks/exhaustive-deps

    if (loading) return <LoadingState />;
    if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchDetails(); }} />;
    if (!match) return null;

    const players = match.players || [];
    const me = players.find((p) => String(p.id) === String(user?.id));
    const isIn = !!me;
    const isOrganizer = String(match.creator_id) === String(user?.id);
    const capacity = Number(match.capacity) || players.length;
    const minPlayers = Number(match.min_players) || capacity;
    const booking = match.booking;
    const spotsLeft = Math.max(0, capacity - players.length);
    const isFull = spotsLeft === 0;
    const isScheduled = match.status === 'scheduled';
    const isPast = new Date(String(match.match_date).replace(' ', 'T')) < new Date();
    const confirmed = booking?.status === 'confirmed' || booking?.status === 'settled';
    const toConfirm = Math.max(0, minPlayers - players.length);
    const waitPos = match.my_waitlist_position;
    const share = booking ? formatPrice(booking.per_player) : null;
    const payBadge = match.my_payment ? PAYMENT_BADGE[match.my_payment.status] : null;

    const run = async (fn, ok) => {
        setBusy(true);
        try {
            const res = await fn();
            if (ok) ok(res);
            await fetchDetails();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleJoin = () =>
        run(() => joinMatch(matchId, user.id), () => showFeedback(t('game.youreIn'), share ? t('game.held', { price: share }) : null, 'success'));

    const handleWaitlist = () =>
        waitPos
            ? run(() => leaveWaitlist(matchId, user.id), (r) => showFeedback(r?.message, null, 'info'))
            : run(() => joinWaitlist(matchId), (r) => showFeedback(r?.message, null, 'success'));

    const handleLeave = async () => {
        const ok = await confirm({
            title: t('game.leaveTitle'),
            message: confirmed ? t('game.leaveConfirmed') : t('game.leaveCollecting'),
            confirmLabel: t('game.leave'),
            destructive: true,
        });
        if (ok) run(() => leaveMatch(matchId, user.id), (r) => showFeedback(r?.message, null, 'info'));
    };

    const handleCancel = async () => {
        const ok = await confirm({ title: t('game.cancelTitle'), message: t('game.cancelMsg'), confirmLabel: t('game.cancelGame'), destructive: true });
        if (ok) run(() => cancelMatch(matchId), () => showFeedback(t('game.cancelled'), null, 'info'));
    };

    const handleInvite = async (inviteeId) => {
        try {
            await sendInvitation({ match_id: matchId, invitee_id: inviteeId });
            setInvitedIds((prev) => [...prev, inviteeId]);
            showFeedback('Invite sent', null, 'success');
        } catch (err) {
            showFeedback(err.message, null, 'error');
        }
    };

    const handleShare = async () => {
        const url = shareUrlForMatch(matchId);
        try {
            await Share.share({
                message: `${match.match_size} · ${match.pitch_name} · ${formatDay(match.match_date)} ${formatTime(match.match_date)}${share ? ` · ${share}` : ''}\n${url}`,
                url,
            });
        } catch {
            showFeedback('Could not open share sheet', null, 'error');
        }
    };

    const openDirections = () => {
        if (pitch?.latitude == null) return;
        const q = `${pitch.latitude},${pitch.longitude}`;
        const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
        Linking.openURL(url).catch(() => {});
    };

    const sortedPlayers = [...players].sort((a, b) => (a.id === match.creator_id ? -1 : b.id === match.creator_id ? 1 : 0));
    const statusBadge = match.status === 'cancelled' ? t('game.cancelled') : match.status === 'completed' ? t('game.completed') : null;

    let primary = null;
    if (isScheduled && !isPast) {
        if (isIn) primary = <Button title={t('game.leave')} variant="danger" onPress={handleLeave} loading={busy} size="lg" />;
        else if (isFull) primary = <Button title={waitPos ? t('game.leaveWaitlist', { pos: waitPos }) : t('game.joinWaitlist')} icon="hourglass" variant={waitPos ? 'secondary' : 'primary'} onPress={handleWaitlist} loading={busy} size="lg" />;
        else primary = <Button title={share ? t('game.join', { price: share }) : t('game.joinWaitlist')} onPress={handleJoin} loading={busy} size="lg" />;
    } else if (match.status === 'completed' && isIn) {
        primary = <Button title={t('game.rate')} icon="star" onPress={() => navigation.navigate('RatePlayers', { matchId, organizer: isOrganizer })} size="lg" />;
    }

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.hero}>
                    <View style={styles.badges}>
                        <Badge label={match.match_size} tone="primary" style={styles.badge} />
                        <Badge label={capitalize(match.match_type)} tone="neutral" icon={match.match_type === 'private' ? 'lock' : 'globe'} style={styles.badge} />
                        {match.series_id ? <Badge label={t('game.series')} tone="info" icon="repeat" style={styles.badge} /> : null}
                        {statusBadge ? <Badge label={statusBadge} tone="warning" style={styles.badge} /> : null}
                        {payBadge ? <Badge label={t(payBadge.key, { price: formatPrice(match.my_payment.amount - (match.my_payment.refunded || 0)) })} tone={payBadge.tone} icon={payBadge.icon} style={styles.badge} /> : null}
                    </View>
                    <Text style={type.display}>{match.pitch_name}</Text>
                    <Text style={[type.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                        {formatDay(match.match_date)} · {formatTime(match.match_date)} · {match.duration} min
                    </Text>
                    {pitch?.latitude != null ? (
                        <Button title={t('filter.directions')} icon="navigation" variant="ghost" size="sm" fullWidth={false} onPress={openDirections} style={{ alignSelf: 'flex-start', marginTop: spacing.xs, marginLeft: -spacing.md }} />
                    ) : null}
                </View>

                <Card>
                    <View style={styles.spotsHeader}>
                        <Text style={type.headline}>
                            {isFull ? t('game.full') : spotsLeft === 1 ? t('game.oneSpotLeft') : t('game.spotsLeft', { n: spotsLeft })}
                        </Text>
                        <Text style={type.caption}>{players.length}/{capacity}</Text>
                    </View>
                    <ProgressBar value={players.length} max={capacity} tone={isFull ? colors.warning : colors.primary} style={{ marginTop: spacing.sm }} />
                    {isScheduled ? (
                        <Text style={[type.caption, { marginTop: spacing.sm, color: confirmed ? colors.success : colors.textSecondary }]}>
                            {confirmed ? `✓ ${t('game.confirmed')}` : t('game.toConfirm', { n: toConfirm })}
                        </Text>
                    ) : null}
                    {isScheduled && !confirmed && match.fill_deadline ? (
                        <Text style={[type.caption, { marginTop: 2, color: colors.textTertiary }]}>
                            {t('game.deadline', { min: minPlayers, when: formatDateTime(match.fill_deadline) })}
                        </Text>
                    ) : null}
                    {match.waitlist_count > 0 ? (
                        <Text style={[type.caption, { marginTop: spacing.xs }]}>{t('game.waitlistInfo', { n: match.waitlist_count })}</Text>
                    ) : null}
                </Card>

                {booking ? (
                    <Card>
                        <Text style={[type.headline, { marginBottom: spacing.xs }]}>{t('game.cost')}</Text>
                        <InfoRow icon="stadium" label={t('game.pitchCost', { min: match.duration })} value={formatPrice(booking.pitch_cost)} />
                        <InfoRow icon="info" label={t('game.fee')} value={formatPrice(booking.fee)} />
                        <InfoRow icon="euro" label={t('game.total')} value={formatPrice(booking.total)} />
                        <InfoRow icon="users" label={`${t('game.perPlayer')} (÷${minPlayers})`} value={formatPrice(booking.per_player)} last />
                        {booking.expected_per_player != null && booking.expected_per_player < booking.per_player ? (
                            <Text style={[type.caption, { marginTop: spacing.sm, color: colors.success }]}>
                                {t('game.perPlayerNow', { n: players.length, price: formatPrice(booking.expected_per_player) })}
                            </Text>
                        ) : null}
                        <Text style={[type.caption, { marginTop: spacing.sm, color: colors.textTertiary }]}>{t('game.feeNote')}</Text>
                    </Card>
                ) : null}

                {match.can_chat ? (
                    <Button title={t('game.chat')} icon="chat" variant="tonal" onPress={() => navigation.navigate('MatchChat', { matchId, title: match.pitch_name })} style={{ marginBottom: spacing.md }} />
                ) : null}

                <SectionHeader
                    title={t('game.players', { n: players.length })}
                    actionLabel={(isIn || isOrganizer) && isScheduled && !isPast ? t('game.invite') : undefined}
                    onAction={() => setInviteOpen(true)}
                    style={{ marginTop: spacing.md }}
                />
                <Card padded={false}>
                    {sortedPlayers.length ? (
                        sortedPlayers.map((p, i) => (
                            <View key={String(p.id)} style={[styles.player, i < sortedPlayers.length - 1 && styles.playerDivider]}>
                                <Avatar name={p.username} uri={p.profile_picture_url} size={36} />
                                <Text style={[type.body, { flex: 1, marginLeft: spacing.md }]} numberOfLines={1}>{p.username}</Text>
                                {Number(p.no_show) ? <Badge label={t('game.noShow')} tone="danger" style={styles.rowBadge} /> : null}
                                {p.id === match.creator_id ? <Badge label={t('common.organizer')} tone="accent" style={styles.rowBadge} /> : null}
                                {String(p.id) === String(user?.id) ? <Badge label={t('common.you')} tone="primary" style={styles.rowBadge} /> : null}
                            </View>
                        ))
                    ) : (
                        <Text style={[type.caption, { padding: spacing.lg, textAlign: 'center' }]}>{t('game.noPlayers')}</Text>
                    )}
                </Card>

                {isScheduled ? <Button title={t('common.share')} icon="share" variant="secondary" onPress={handleShare} style={{ marginTop: spacing.sm }} /> : null}
                {isOrganizer && isScheduled && !isPast ? (
                    <Button title={t('game.cancelGame')} icon="ban" variant="ghost" onPress={handleCancel} style={{ marginTop: spacing.xs }} />
                ) : null}
            </ScrollView>

            {primary ? <View style={styles.footer}>{primary}</View> : null}

            <PlayerPickerModal
                visible={inviteOpen}
                onClose={() => setInviteOpen(false)}
                onInvitePlayer={handleInvite}
                alreadyInvitedIds={[...players.map((p) => p.id), ...invitedIds]}
            />
        </SafeAreaView>
    );
};

// Keep the sticky CTA aligned with the 720px content column on wide (web) screens.
const FOOTER_PAD = Math.max(16, (Dimensions.get('window').width - 720) / 2 + 16);

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    hero: { marginBottom: spacing.lg },
    badges: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm, gap: spacing.xs },
    badge: { marginRight: 2 },
    spotsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    player: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: 56 },
    rowBadge: { marginLeft: spacing.xs, alignSelf: 'center' },
    playerDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    footer: {
        padding: spacing.lg, paddingHorizontal: FOOTER_PAD,
        paddingBottom: spacing.md,
        backgroundColor: colors.surface,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
    },
});

export default MatchDetailsScreen;
