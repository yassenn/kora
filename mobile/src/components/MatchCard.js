import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Badge, ProgressBar } from './ui';
import { colors, spacing, type } from '../theme';
import { relativeDay, formatTime, playersForSize, formatPrice } from '../utils/format';
import { t } from '../i18n';

const MatchCard = ({ match, onPress, joined }) => {
    const needed = Number(match.capacity) || playersForSize(match.match_size);
    const count = match.player_count != null ? Number(match.player_count) : null;
    const spotsLeft = count != null ? Math.max(0, needed - count) : null;
    const isFull = spotsLeft === 0;
    const dateLabel = relativeDay(match.match_date);

    return (
        <Card onPress={onPress} accessibilityLabel={`${match.pitch_name}, ${dateLabel} at ${formatTime(match.match_date)}, ${match.match_size}`}>
            <View style={styles.top}>
                <View style={styles.dateBlock}>
                    <Text style={styles.dateDay} numberOfLines={1}>{dateLabel}</Text>
                    <Text style={styles.dateTime}>{formatTime(match.match_date)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={type.headline} numberOfLines={1}>{match.pitch_name}</Text>
                    <Text style={[type.caption, { marginTop: 2 }]}>
                        {match.match_size} · {match.duration} min
                        {match.per_player != null ? ` · ${formatPrice(match.per_player)}` : ''}
                        {match.distance_km != null ? ` · ${t('filter.distance', { km: match.distance_km })}` : ''}
                    </Text>
                    <View style={styles.badges}>
                        {joined ? <Badge label="You're in" tone="primary" icon="check" style={styles.badge} /> : null}
                        {match.match_type === 'private' ? <Badge label="Private" tone="neutral" icon="lock" style={styles.badge} /> : null}
                        {isFull ? <Badge label="Full" tone="warning" style={styles.badge} /> : null}
                        {match.booking_status === 'confirmed' ? <Badge label="Confirmed" tone="success" icon="check" style={styles.badge} /> : null}
                        {match.series_id ? <Badge label={t('game.series')} tone="info" icon="repeat" style={styles.badge} /> : null}
                    </View>
                </View>
            </View>
            {count != null ? (
                <View style={styles.spots}>
                    <ProgressBar value={count} max={needed} tone={isFull ? colors.warning : colors.primary} />
                    <Text style={[type.caption, { marginTop: spacing.xs }]}>
                        {isFull ? `${count}/${needed} players · full` : `${count}/${needed} players · ${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`}
                    </Text>
                </View>
            ) : null}
        </Card>
    );
};

const styles = StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'flex-start' },
    dateBlock: {
        width: 72,
        paddingVertical: spacing.sm,
        marginRight: spacing.md,
        borderRadius: 12,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
    },
    dateDay: { fontSize: 12, fontWeight: '600', color: colors.primaryPressed },
    dateTime: { fontSize: 17, fontWeight: '700', color: colors.primaryDeep, marginTop: 2 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
    badge: { marginRight: spacing.xs + 2, marginBottom: spacing.xs },
    spots: { marginTop: spacing.md },
});

export default MatchCard;
