import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Image, Linking, Platform, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Badge, InfoRow, TextField, LoadingState, ErrorState, SectionHeader, Avatar, Icon } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { getPitchDetails, getPitchReviews, submitReview } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { formatPrice, computeBooking, formatDay, formatHours } from '../utils/format';
import { t } from '../i18n';

const SURFACE_LABEL = { artificial: 'Artificial turf', natural: 'Natural grass', indoor: 'Indoor', concrete: 'Concrete' };
const COVER_W = Math.min(Dimensions.get('window').width, 720);

const StarInput = ({ value, onChange }) => (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`Rating ${value} of 5`}>
        {[1, 2, 3, 4, 5].map((s) => (
            <Pressable key={s} onPress={() => onChange(s)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${s} star${s > 1 ? 's' : ''}`} style={styles.starBtn}>
                <Icon name={s <= value ? 'star' : 'starEmpty'} size={28} color={s <= value ? colors.accent : colors.borderStrong} />
            </Pressable>
        ))}
    </View>
);

const PitchDetailsScreen = ({ route, navigation }) => {
    const pitchId = route.params?.id || route.params?.pitchId;
    const { user } = useAuth();
    const { showFeedback } = useFeedback();
    const [pitch, setPitch] = useState(null);
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchData = useCallback(async () => {
        try {
            const [p, r] = await Promise.allSettled([getPitchDetails(pitchId), getPitchReviews(pitchId)]);
            if (p.status !== 'fulfilled' || !p.value?.success) throw new Error(p.reason?.message || 'Pitch not found');
            setPitch(p.value.data);
            if (r.status === 'fulfilled' && r.value?.success) setReviews(r.value.data || []);
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [pitchId]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const handleReview = async () => {
        if (comment.trim().length < 3) return;
        setSubmitting(true);
        try {
            await submitReview({ pitch_id: pitchId, player_id: user.id, rating, comment: comment.trim() });
            setComment('');
            showFeedback('Thanks for your review', null, 'success');
            fetchData();
        } catch (err) {
            showFeedback('Could not post review', err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <LoadingState />;
    if (error || !pitch) return <ErrorState message={error} onRetry={() => { setLoading(true); fetchData(); }} />;

    const avg = reviews.length ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length : null;
    const example = computeBooking(pitch.price_per_hour, 60, '5v5');
    const isAdmin = user?.user_type === 'admin';
    const isOwner = String(pitch.owner_id) === String(user?.id);
    const images = pitch.images || [];
    const openDirections = () => {
        const q = `${pitch.latitude},${pitch.longitude}`;
        Linking.openURL(Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`).catch(() => {});
    };

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
                {images.length ? (
                    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.gallery}>
                        {images.map((img, i) => (
                            <Image key={img.id} source={{ uri: img.image_url }} style={{ width: COVER_W, height: 220 }} accessibilityLabel={`${pitch.name} photo ${i + 1} of ${images.length}`} />
                        ))}
                    </ScrollView>
                ) : (
                    <View style={styles.cover}>
                        <View style={styles.coverCircle} />
                        <View style={styles.coverLine} />
                        <Icon name="ball" size={36} color={colors.textOnPrimary} />
                    </View>
                )}

                <View style={styles.content}>
                    <Text style={type.display}>{pitch.name}</Text>
                    <View style={styles.metaRow}>
                        <Icon name="pin" size={14} color={colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={type.caption}>{pitch.location}</Text>
                        {avg ? <Badge label={`${avg.toFixed(1)} ★ (${reviews.length})`} tone="accent" style={{ marginLeft: spacing.sm }} /> : null}
                    </View>
                    <View style={[styles.metaRow, { marginTop: spacing.sm, gap: spacing.xs }]}>
                        {pitch.surface ? <Badge label={SURFACE_LABEL[pitch.surface] || pitch.surface} tone="primary" /> : null}
                        {Number(pitch.is_indoor) ? <Badge label={t('filter.indoor')} tone="info" /> : null}
                        {pitch.status && pitch.status !== 'approved' ? <Badge label={pitch.status} tone="warning" /> : null}
                    </View>
                    {pitch.description ? <Text style={[type.body, { marginTop: spacing.md }]}>{pitch.description}</Text> : null}
                    {pitch.latitude != null ? (
                        <Button title={t('filter.directions')} icon="navigation" variant="secondary" size="sm" fullWidth={false} onPress={openDirections} style={{ alignSelf: 'flex-start', marginTop: spacing.md }} />
                    ) : null}

                    <Card style={{ marginTop: spacing.lg }}>
                        <InfoRow icon="euro" label="Price" value={`${formatPrice(pitch.price_per_hour)} / hour`} />
                        <InfoRow icon="clock" label="Opening hours" value={formatHours(pitch.opening_hours) || 'Ask the venue'} last={!(isAdmin || isOwner)} />
                        {isAdmin || isOwner ? <InfoRow icon="info" label="Contact (owner & admins only)" value={pitch.contact_number || '—'} last /> : null}
                    </Card>

                    {isOwner || isAdmin ? (
                        <View style={styles.ownerRow}>
                            <Button title={t('title.photos')} icon="camera" variant="secondary" onPress={() => navigation.navigate('PitchPhotos', { pitchId: pitch.id, pitchName: pitch.name })} style={{ flex: 1 }} />
                            <Button title={t('title.blocks')} icon="calendarOff" variant="secondary" onPress={() => navigation.navigate('PitchBlocks', { pitchId: pitch.id, pitchName: pitch.name })} style={{ flex: 1 }} />
                        </View>
                    ) : null}

                    <Card style={styles.splitCard}>
                        <Text style={type.headline}>Split it with your crew</Text>
                        <Text style={[type.caption, { marginTop: 4 }]}>
                            A 1-hour 5v5 here works out to about{' '}
                            <Text style={{ fontWeight: '700', color: colors.primaryDeep }}>{formatPrice(example.perPlayer)} per player</Text>
                            {' '}(incl. {formatPrice(example.fee)} Kora fee).
                        </Text>
                    </Card>

                    <Button
                        title="Host a game here"
                        size="lg"
                        onPress={() => navigation.navigate('Matches', { screen: 'CreateMatch', params: { pitchId: pitch.id, pitchName: pitch.name, pricePerHour: pitch.price_per_hour } })}
                        style={{ marginTop: spacing.sm }}
                    />

                    <SectionHeader title={`Reviews${reviews.length ? ` (${reviews.length})` : ''}`} />
                    <Card>
                        <Text style={[type.bodyStrong, { marginBottom: spacing.xs }]}>Rate this pitch</Text>
                        <StarInput value={rating} onChange={setRating} />
                        <TextField
                            value={comment}
                            onChangeText={setComment}
                            placeholder="How was the surface, changing rooms, lighting…?"
                            multiline
                            maxLength={500}
                            style={{ marginTop: spacing.md, marginBottom: spacing.md }}
                        />
                        <Button title="Post review" variant="tonal" onPress={handleReview} loading={submitting} disabled={comment.trim().length < 3} />
                    </Card>

                    {reviews.map((r) => (
                        <Card key={r.id}>
                            <View style={styles.reviewHead}>
                                <Avatar name={r.username} size={32} />
                                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                                    <Text style={type.bodyStrong}>{r.username}</Text>
                                    <Text style={type.caption}>{formatDay(r.created_at)}</Text>
                                </View>
                                <Text style={{ color: colors.accent, fontSize: 14 }} accessibilityLabel={`${r.rating} stars`}>
                                    {'★'.repeat(Math.max(0, Math.min(5, Number(r.rating) || 0)))}
                                </Text>
                            </View>
                            {r.comment ? <Text style={[type.body, { marginTop: spacing.sm }]}>{r.comment}</Text> : null}
                        </Card>
                    ))}
                    {!reviews.length ? <Text style={[type.caption, { textAlign: 'center', marginTop: spacing.sm }]}>No reviews yet — be the first.</Text> : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    gallery: { height: 220, backgroundColor: colors.surfaceMuted, alignSelf: 'center', width: COVER_W },
    ownerRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    cover: { height: 160, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    coverCircle: { position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
    coverLine: { position: 'absolute', width: 2, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.25)' },
    content: { padding: spacing.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs, flexWrap: 'wrap' },
    splitCard: { backgroundColor: colors.primarySoft, borderColor: colors.primaryMuted, borderRadius: radius.lg },
    stars: { flexDirection: 'row' },
    starBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    reviewHead: { flexDirection: 'row', alignItems: 'center' },
});

export default PitchDetailsScreen;
