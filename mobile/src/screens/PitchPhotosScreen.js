import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Image, Pressable, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Icon, EmptyState, LoadingState } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { getPitchImages, uploadPitchImage, deletePitchImage } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';
import { useI18n } from '../i18n';
import { canPickImage, pickImage } from '../utils/pickImage';

const COLS = 3;
const TILE = Math.floor((Math.min(Dimensions.get('window').width, 720) - spacing.lg * 2 - spacing.sm * (COLS - 1)) / COLS);

const PitchPhotosScreen = ({ route, navigation }) => {
    const { pitchId, pitchName } = route.params || {};
    const { t } = useI18n();
    const { showFeedback, confirm } = useFeedback();
    const [images, setImages] = useState(null);
    const [uploading, setUploading] = useState(false);

    React.useEffect(() => {
        if (pitchName) navigation.setOptions({ title: `${t('title.photos')} · ${pitchName}` });
    }, [navigation, pitchName, t]);

    const load = useCallback(async () => {
        try {
            const res = await getPitchImages(pitchId);
            setImages(res.data || []);
        } catch (err) {
            showFeedback(err.message, null, 'error');
            setImages([]);
        }
    }, [pitchId, showFeedback]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const add = async () => {
        const dataUrl = await pickImage();
        if (!dataUrl) return;
        setUploading(true);
        try {
            await uploadPitchImage(pitchId, dataUrl);
            load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        } finally {
            setUploading(false);
        }
    };

    const remove = async (img) => {
        const ok = await confirm({ title: t('common.delete'), message: null, confirmLabel: t('common.delete'), destructive: true });
        if (!ok) return;
        try {
            await deletePitchImage(img.id);
            load();
        } catch (err) {
            showFeedback(err.message, null, 'error');
        }
    };

    if (!images) return <LoadingState />;

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <ScrollView contentContainerStyle={styles.content}>
                {canPickImage() ? (
                    <Button title={t('photos.add')} icon="camera" onPress={add} loading={uploading} disabled={images.length >= 8} style={{ marginBottom: spacing.lg }} />
                ) : (
                    <Text style={[type.caption, styles.note]}>{t('photos.webOnly')}</Text>
                )}
                {images.length ? (
                    <View style={styles.grid}>
                        {images.map((img, i) => (
                            <View key={img.id} style={styles.tile}>
                                <Image source={{ uri: img.image_url }} style={styles.img} accessibilityLabel={`${pitchName || ''} ${i + 1}`} />
                                <Pressable onPress={() => remove(img)} style={styles.del} accessibilityRole="button" accessibilityLabel={t('common.delete')} hitSlop={8}>
                                    <Icon name="trash" size={14} color={colors.textOnPrimary} />
                                </Pressable>
                                {i === 0 ? <Text style={styles.cover}>Cover</Text> : null}
                            </View>
                        ))}
                        {uploading ? <View style={[styles.tile, styles.loading]}><ActivityIndicator color={colors.primary} /></View> : null}
                    </View>
                ) : (
                    <EmptyState icon="image" title={t('title.photos')} message={t('photos.empty')} />
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
    note: { backgroundColor: colors.infoSoft, color: colors.info, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.lg },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: { width: TILE, height: TILE, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
    img: { width: '100%', height: '100%' },
    del: { position: 'absolute', top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(16,24,40,0.6)', alignItems: 'center', justifyContent: 'center' },
    cover: { position: 'absolute', left: 6, bottom: 6, fontSize: 11, fontWeight: '700', color: colors.textOnPrimary, backgroundColor: 'rgba(16,24,40,0.6)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
    loading: { alignItems: 'center', justifyContent: 'center' },
});

export default PitchPhotosScreen;
