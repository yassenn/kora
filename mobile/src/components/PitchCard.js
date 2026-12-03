import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { Card, Icon, Badge } from './ui';
import { colors, spacing, type, radius } from '../theme';
import { formatPrice, formatHours } from '../utils/format';
import { t } from '../i18n';

// Compact list row: thumbnail tile, name + area + hours, price trailing.
// (Replaces the repeated full-width green covers, which read as template filler.)
const STATUS_TONE = { approved: 'success', pending: 'warning', denied: 'danger' };

const PitchCard = ({ pitch, onPress, showStatus, trailing }) => {
    const hours = formatHours(pitch.opening_hours);
    return (
        <Card onPress={onPress} accessibilityLabel={`${pitch.name}, ${pitch.location}, ${formatPrice(pitch.price_per_hour)} per hour`}>
            <View style={styles.row}>
                <View style={styles.thumb}>
                    {pitch.cover_image ? (
                        <Image source={{ uri: pitch.cover_image }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                    ) : (
                        <Icon name="stadium" size={22} color={colors.primaryPressed} />
                    )}
                </View>
                <View style={styles.body}>
                    <Text style={type.headline} numberOfLines={2}>{pitch.name}</Text>
                    <View style={styles.meta}>
                        <Icon name="pin" size={13} color={colors.textTertiary} style={styles.metaIcon} />
                        <Text style={type.caption} numberOfLines={1}>{pitch.location}</Text>
                    </View>
                    {pitch.avg_rating != null || pitch.distance_km != null ? (
                        <View style={styles.meta}>
                            {pitch.avg_rating != null ? (
                                <>
                                    <Icon name="star" size={13} color={colors.accent} style={styles.metaIcon} />
                                    <Text style={[type.caption, { marginRight: spacing.sm }]}>{Number(pitch.avg_rating).toFixed(1)} ({pitch.review_count})</Text>
                                </>
                            ) : null}
                            {pitch.distance_km != null ? <Text style={type.caption}>{t('filter.distance', { km: pitch.distance_km })}</Text> : null}
                        </View>
                    ) : null}
                    {hours ? (
                        <View style={styles.meta}>
                            <Icon name="clock" size={13} color={colors.textTertiary} style={styles.metaIcon} />
                            <Text style={type.caption} numberOfLines={1}>{hours}</Text>
                        </View>
                    ) : null}
                    {showStatus && pitch.status ? (
                        <Badge label={pitch.status.charAt(0).toUpperCase() + pitch.status.slice(1)} tone={STATUS_TONE[pitch.status] || 'neutral'} style={{ marginTop: spacing.sm }} />
                    ) : null}
                </View>
                {trailing !== undefined ? trailing : (
                    <View style={styles.price}>
                        <Text style={styles.priceValue}>{formatPrice(pitch.price_per_hour)}</Text>
                        <Text style={styles.priceUnit}>/ hour</Text>
                    </View>
                )}
            </View>
        </Card>
    );
};

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    thumb: {
        width: 56,
        height: 56,
        borderRadius: radius.md,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: spacing.md,
        overflow: 'hidden',
    },
    body: { flex: 1, marginRight: spacing.sm },
    meta: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
    metaIcon: { marginRight: 4 },
    price: { alignItems: 'flex-end' },
    priceValue: { fontSize: 17, fontWeight: '700', color: colors.text },
    priceUnit: { fontSize: 12, color: colors.textTertiary },
});

export default PitchCard;
