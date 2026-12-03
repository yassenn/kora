import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chip, Segmented, InfoRow, Icon } from '../components/ui';
import PitchPickerModal from '../components/PitchPickerModal';
import { colors, spacing, type, radius } from '../theme';
import { createMatch, createSeries, checkAvailability, getPitchDetails } from '../services/api';
import { useI18n } from '../i18n';
import { useFeedback } from '../context/FeedbackContext';
import { formatPrice, computeBooking, toLocalDateString, parseOpeningHours, playersForSize } from '../utils/format';

const MATCH_SIZES = ['5v5', '6v6', '7v7', '8v8', '9v9', '11v11'];
const DURATIONS = [
    { label: '60 min', value: '60' },
    { label: '90 min', value: '90' },
    { label: '120 min', value: '120' },
];
// Fallback when a pitch has no structured opening hours.
const DEFAULT_OPEN_MIN = 8 * 60;
const DEFAULT_CLOSE_MIN = 22 * 60;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_AHEAD = 14;

const Step = ({ n, title, children, hint }) => (
    <View style={styles.step}>
        <View style={styles.stepHead}>
            <View style={styles.stepNum}><Text style={styles.stepNumText}>{n}</Text></View>
            <Text style={type.headline}>{title}</Text>
        </View>
        {hint ? <Text style={[type.caption, { marginBottom: spacing.sm }]}>{hint}</Text> : null}
        {children}
    </View>
);

const CreateMatchScreen = ({ navigation, route }) => {
    const { showFeedback } = useFeedback();
    const [pitch, setPitch] = useState(
        route?.params?.pitchId
            ? { id: String(route.params.pitchId), name: route.params.pitchName, price_per_hour: route.params.pricePerHour }
            : null,
    );
    const [matchType, setMatchType] = useState('public');
    const [matchSize, setMatchSize] = useState('5v5');
    const [duration, setDuration] = useState('60');
    const [date, setDate] = useState(() => new Date());
    const [time, setTime] = useState(null);
    const [occupied, setOccupied] = useState([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [minPlayers, setMinPlayers] = useState(null); // null = full capacity
    const [repeat, setRepeat] = useState(false);
    const [weeks, setWeeks] = useState(8);
    const { t } = useI18n();

    // Price / opening hours weren't passed → fetch them.
    useEffect(() => {
        if (pitch?.id && (pitch.price_per_hour == null || pitch.opening_hours === undefined)) {
            getPitchDetails(pitch.id).then((r) => r?.success && setPitch((p) => ({ ...p, ...r.data, id: String(r.data.id) }))).catch(() => {});
        }
    }, [pitch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const days = useMemo(() => {
        const out = [];
        const base = new Date();
        base.setHours(0, 0, 0, 0);
        for (let i = 0; i < DAYS_AHEAD; i++) {
            const d = new Date(base);
            d.setDate(base.getDate() + i);
            out.push(d);
        }
        return out;
    }, []);

    const fetchAvailability = useCallback(async () => {
        if (!pitch?.id) return;
        setLoadingSlots(true);
        try {
            const res = await checkAvailability(pitch.id, toLocalDateString(date));
            setOccupied(res?.data || []);
        } catch {
            setOccupied([]);
        } finally {
            setLoadingSlots(false);
        }
    }, [pitch?.id, date]);

    useEffect(() => { fetchAvailability(); }, [fetchAvailability]);

    const hours = useMemo(() => parseOpeningHours(pitch?.opening_hours), [pitch?.opening_hours]);
    const closedThatDay = !!hours && !hours.days.includes(WEEKDAYS[date.getDay()]);

    // Hourly start times that fit fully inside the pitch's opening hours (mirrors the server rule).
    const slots = useMemo(() => {
        if (closedThatDay) return [];
        const dur = parseInt(duration, 10);
        const openMin = hours ? hours.openMin : DEFAULT_OPEN_MIN;
        const closeMin = hours ? hours.closeMin : DEFAULT_CLOSE_MIN;
        const minStart = Date.now() + 60 * 60 * 1000;
        const list = [];
        for (let m = Math.ceil(openMin / 60) * 60; m + dur <= closeMin; m += 60) {
            const h = m / 60;
            const start = new Date(date);
            start.setHours(h, 0, 0, 0);
            const end = new Date(start.getTime() + dur * 60000);
            const past = start.getTime() < minStart;
            const taken = occupied.some((o) => {
                const os = new Date(String(o.match_date).replace(' ', 'T'));
                const oe = new Date(os.getTime() + Number(o.duration) * 60000);
                return start < oe && end > os;
            });
            list.push({ value: `${String(h).padStart(2, '0')}:00:00`, label: `${String(h).padStart(2, '0')}:00`, disabled: past || taken, taken });
        }
        return list;
    }, [date, duration, occupied, hours, closedThatDay]);

    const capacity = playersForSize(matchSize);
    const minOptions = useMemo(() => {
        const lo = Math.max(2, Math.ceil(capacity / 2));
        return Array.from({ length: capacity - lo + 1 }, (_, i) => lo + i);
    }, [capacity]);
    const effectiveMin = minPlayers && minPlayers <= capacity ? minPlayers : capacity;
    const booking = computeBooking(pitch?.price_per_hour, duration, matchSize, effectiveMin);
    const canSubmit = !!pitch?.id && !!time && !submitting;

    const submit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        try {
            const payload = {
                pitch_id: String(pitch.id),
                match_type: matchType,
                match_size: matchSize,
                duration: parseInt(duration, 10),
                match_date: `${toLocalDateString(date)} ${time}`,
                min_players: effectiveMin,
            };
            if (repeat) {
                const res = await createSeries({ ...payload, weeks });
                showFeedback('Weekly game created', res?.message, 'success');
            } else {
                await createMatch(payload);
                showFeedback('Game created', 'Share it so players can join.', 'success');
            }
            navigation.goBack();
        } catch (err) {
            showFeedback('Could not create game', err.message, 'error');
            fetchAvailability();
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <Step n={1} title="Pitch">
                    <Pressable onPress={() => setPickerOpen(true)} accessibilityRole="button" accessibilityLabel={pitch?.name ? `Pitch: ${pitch.name}. Change` : 'Choose a pitch'} style={({ pressed }) => [styles.picker, pressed && { backgroundColor: colors.surfaceMuted }]}>
                        <Icon name="stadium" size={18} color={colors.primary} style={{ marginRight: spacing.md }} />
                        <View style={{ flex: 1 }}>
                            <Text style={pitch?.name ? type.bodyStrong : [type.body, { color: colors.textTertiary }]} numberOfLines={1}>
                                {pitch?.name || 'Choose a pitch'}
                            </Text>
                            {pitch?.price_per_hour != null ? <Text style={type.caption}>{formatPrice(pitch.price_per_hour)} / hour</Text> : null}
                        </View>
                        <Text style={styles.change}>{pitch ? 'Change' : 'Select'}</Text>
                    </Pressable>
                </Step>

                <Step n={2} title="Format">
                    <Text style={styles.label}>Visibility</Text>
                    <Segmented
                        value={matchType}
                        onChange={setMatchType}
                        options={[{ label: 'Public', value: 'public' }, { label: 'Private', value: 'private' }]}
                    />
                    <Text style={[type.caption, { marginTop: spacing.xs }]}>
                        {matchType === 'public' ? 'Anyone can find and join this game.' : 'Only players you invite can join.'}
                    </Text>

                    <Text style={[styles.label, { marginTop: spacing.lg }]}>Team size</Text>
                    <View style={styles.wrap}>
                        {MATCH_SIZES.map((s) => (
                            <Chip key={s} label={s} selected={s === matchSize} onPress={() => setMatchSize(s)} style={styles.chip} />
                        ))}
                    </View>

                    <Text style={[styles.label, { marginTop: spacing.md }]}>Duration</Text>
                    <Segmented value={duration} onChange={(v) => { setDuration(v); setTime(null); }} options={DURATIONS} />

                    <Text style={[styles.label, { marginTop: spacing.lg }]}>{t('game.minPlayers')}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {minOptions.map((n) => (
                            <Chip key={n} label={String(n)} selected={n === effectiveMin} onPress={() => setMinPlayers(n)} style={styles.chip} />
                        ))}
                    </ScrollView>
                    <Text style={[type.caption, { marginTop: spacing.xs }]}>{t('game.minPlayersHint')}</Text>

                    <Pressable
                        onPress={() => setRepeat((r) => !r)}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: repeat }}
                        style={styles.repeatRow}
                    >
                        <View style={[styles.check, repeat && styles.checkOn]}>{repeat ? <Icon name="check" size={14} color={colors.textOnPrimary} /> : null}</View>
                        <Text style={[type.bodyStrong, { flex: 1 }]}>{t('game.repeatWeekly')}</Text>
                        <Icon name="repeat" size={16} color={colors.textTertiary} />
                    </Pressable>
                    {repeat ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {[4, 8, 12, 26].map((w) => (
                                <Chip key={w} label={t('game.weeks', { n: w })} selected={weeks === w} onPress={() => setWeeks(w)} style={styles.chip} />
                            ))}
                        </ScrollView>
                    ) : null}
                </Step>

                <Step n={3} title="Date & time" hint={pitch ? 'Greyed-out times are booked or too soon.' : 'Choose a pitch to see free times.'}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: spacing.xs }}>
                        {days.map((d) => {
                            const selected = toLocalDateString(d) === toLocalDateString(date);
                            return (
                                <Pressable
                                    key={d.toISOString()}
                                    onPress={() => { setDate(d); setTime(null); }}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    accessibilityLabel={d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
                                    style={[styles.day, selected && styles.daySelected]}
                                >
                                    <Text style={[styles.dayWeek, selected && styles.dayTextSelected]}>
                                        {d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')}
                                    </Text>
                                    <Text style={[styles.dayNum, selected && styles.dayTextSelected]}>{d.getDate()}</Text>
                                </Pressable>
                            );
                        })}
                    </ScrollView>

                    {pitch ? (
                        loadingSlots ? (
                            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
                        ) : slots.some((s) => !s.disabled) ? (
                            <View style={[styles.wrap, { marginTop: spacing.md }]}>
                                {slots.map((s) => (
                                    <Chip
                                        key={s.value}
                                        label={s.label}
                                        sublabel={s.taken ? 'Booked' : undefined}
                                        selected={time === s.value}
                                        disabled={s.disabled}
                                        onPress={() => setTime(s.value)}
                                        style={styles.timeChip}
                                    />
                                ))}
                            </View>
                        ) : (
                            <Text style={[type.caption, { marginTop: spacing.md }]}>
                                {closedThatDay ? 'The pitch is closed this day. Pick another date.' : 'No free slots this day. Try another date.'}
                            </Text>
                        )
                    ) : null}
                </Step>

                {pitch?.price_per_hour != null ? (
                    <Card style={{ marginTop: spacing.sm }}>
                        <Text style={[type.headline, { marginBottom: spacing.xs }]}>Price estimate</Text>
                        <InfoRow icon="stadium" label={`Pitch · ${duration} min`} value={formatPrice(booking.pitchCost)} />
                        <InfoRow icon="info" label="Kora fee (10%, min 5 €)" value={formatPrice(booking.fee)} />
                        <InfoRow icon="euro" label="Total" value={formatPrice(booking.total)} />
                        <InfoRow icon="users" label={`${t('game.perPlayer')} (÷${booking.players})`} value={formatPrice(booking.perPlayer)} last />
                        <Text style={[type.caption, { marginTop: spacing.sm, color: colors.textTertiary }]}>{t('game.feeNote')}</Text>
                    </Card>
                ) : null}
            </ScrollView>

            <View style={styles.footer}>
                <Button
                    title={time ? 'Create game' : 'Pick a time to continue'}
                    onPress={submit}
                    disabled={!canSubmit}
                    loading={submitting}
                    size="lg"
                />
            </View>

            <PitchPickerModal
                visible={pickerOpen}
                onClose={() => setPickerOpen(false)}
                onSelectPitch={(p) => { setPitch({ ...p, id: String(p.id) }); setTime(null); }}
                selectedValue={pitch?.id}
            />
        </SafeAreaView>
    );
};

// Keep the sticky CTA aligned with the 720px content column on wide (web) screens.
const FOOTER_PAD = Math.max(16, (Dimensions.get('window').width - 720) / 2 + 16);

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    step: { marginBottom: spacing.xl },
    stepHead: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
    stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
    stepNumText: { color: colors.textOnPrimary, fontSize: 13, fontWeight: '700' },
    label: { ...type.caption, color: colors.text, fontWeight: '600', marginBottom: spacing.xs + 2 },
    picker: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 56,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
    },
    repeatRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, minHeight: 44 },
    check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, marginRight: spacing.sm, alignItems: 'center', justifyContent: 'center' },
    checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    change: { color: colors.primary, fontWeight: '600', fontSize: 14 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', marginRight: -spacing.sm },
    chip: { marginRight: spacing.sm, marginBottom: spacing.sm, minWidth: 64 },
    timeChip: { marginRight: spacing.sm, marginBottom: spacing.sm, width: 76 },
    day: {
        width: 56,
        height: 64,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: spacing.sm,
    },
    daySelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    dayWeek: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, textTransform: 'capitalize' },
    dayNum: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 2 },
    dayTextSelected: { color: colors.textOnPrimary },
    footer: {
        padding: spacing.lg, paddingHorizontal: FOOTER_PAD,
        paddingBottom: spacing.md,
        backgroundColor: colors.surface,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
    },
});

export default CreateMatchScreen;
