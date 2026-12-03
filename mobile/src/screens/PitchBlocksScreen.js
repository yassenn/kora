import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Chip, TextField, LoadingState, EmptyState, SectionHeader } from '../components/ui';
import { colors, spacing, type } from '../theme';
import { getBlocks, createBlock, deleteBlock } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n } from '../i18n';
import { formatDay, formatTime, toLocalDateString } from '../utils/format';

const HOURS = Array.from({ length: 19 }, (_, i) => i + 6); // 06–24

const PitchBlocksScreen = ({ route, navigation }) => {
    const { pitchId, pitchName } = route.params || {};
    const { t } = useI18n();
    const { showFeedback, confirm } = useFeedback();
    const [blocks, setBlocks] = useState(null);
    const [day, setDay] = useState(() => new Date());
    const [from, setFrom] = useState(9);
    const [to, setTo] = useState(12);
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    React.useEffect(() => {
        if (pitchName) navigation.setOptions({ title: `${t('title.blocks')} · ${pitchName}` });
    }, [navigation, pitchName, t]);

    const days = useMemo(() => Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; }), []);

    const load = useCallback(async () => {
        try {
            const res = await getBlocks(pitchId);
            setBlocks(res.data || []);
        } catch (err) {
            showFeedback(err.message, null, 'error');
            setBlocks([]);
        }
    }, [pitchId, showFeedback]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const add = async () => {
        if (to <= from) return showFeedback(t('blocks.to'), '>', 'error');
        const date = toLocalDateString(day);
        const pad = (h) => `${String(h === 24 ? 23 : h).padStart(2, '0')}:${h === 24 ? '59:59' : '00:00'}`;
        setSaving(true);
        try {
            await createBlock({ pitch_id: pitchId, starts_at: `${date} ${pad(from)}`, ends_at: `${date} ${pad(to)}`, reason: reason.trim() });
            setReason('');
            showFeedback(t('blocks.add'), `${formatDay(day)} ${from}:00–${to}:00`, 'success');
            load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        } finally {
            setSaving(false);
        }
    };

    const remove = async (b) => {
        const ok = await confirm({ title: t('common.delete'), message: `${formatDay(b.starts_at)} ${formatTime(b.starts_at)}–${formatTime(b.ends_at)}`, confirmLabel: t('common.delete'), destructive: true });
        if (!ok) return;
        try {
            await deleteBlock(b.id);
            load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        }
    };

    if (!blocks) return <LoadingState />;

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <Card>
                    <Text style={[type.headline, { marginBottom: spacing.sm }]}>{t('blocks.add')}</Text>
                    <Text style={styles.label}>{t('blocks.day')}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {days.map((d) => (
                            <Chip key={d.toISOString()} label={formatDay(d)} selected={toLocalDateString(d) === toLocalDateString(day)} onPress={() => setDay(d)} style={styles.chip} />
                        ))}
                    </ScrollView>
                    <Text style={styles.label}>{t('blocks.from')}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {HOURS.slice(0, -1).map((h) => <Chip key={h} label={`${h}:00`} selected={from === h} onPress={() => { setFrom(h); if (to <= h) setTo(h + 1); }} style={styles.chip} />)}
                    </ScrollView>
                    <Text style={styles.label}>{t('blocks.to')}</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {HOURS.filter((h) => h > from).map((h) => <Chip key={h} label={`${h}:00`} selected={to === h} onPress={() => setTo(h)} style={styles.chip} />)}
                    </ScrollView>
                    <TextField label={t('blocks.reason')} value={reason} onChangeText={setReason} maxLength={120} style={{ marginTop: spacing.md }} />
                    <Button title={t('blocks.add')} icon="calendarOff" onPress={add} loading={saving} />
                </Card>

                <SectionHeader title={t('title.blocks')} style={{ marginTop: spacing.md }} />
                {blocks.length ? (
                    <Card padded={false}>
                        {blocks.map((b, i) => (
                            <View key={b.id} style={[styles.row, i < blocks.length - 1 && styles.divider]}>
                                <View style={{ flex: 1 }}>
                                    <Text style={type.bodyStrong}>{formatDay(b.starts_at)} · {formatTime(b.starts_at)}–{formatTime(b.ends_at)}</Text>
                                    {b.reason ? <Text style={type.caption}>{b.reason}</Text> : null}
                                </View>
                                <Button title={t('common.delete')} variant="ghost" size="sm" fullWidth={false} onPress={() => remove(b)} />
                            </View>
                        ))}
                    </Card>
                ) : (
                    <EmptyState icon="calendarOff" title={t('title.blocks')} message={t('blocks.empty')} />
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    label: { ...type.caption, marginTop: spacing.md, marginBottom: spacing.xs },
    chip: { marginRight: spacing.xs },
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 56 },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});

export default PitchBlocksScreen;
