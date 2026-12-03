import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet, Platform } from 'react-native';
import { colors, radius, spacing, shadow } from '../../theme';

// Skeletons for loads that may take >1 s: they keep layout stable and show what's coming.
export const Skeleton = ({ width = '100%', height = 14, r = 6, style }) => {
    const pulse = useRef(new Animated.Value(0.5)).current;
    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
                Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.surfaceMuted, opacity: pulse }, style]} />;
};

export const SkeletonCard = ({ lines = 2, leading = true }) => (
    <View style={styles.card} accessibilityLabel="Loading">
        {leading ? <Skeleton width={56} height={56} r={radius.md} style={{ marginRight: spacing.md }} /> : null}
        <View style={{ flex: 1 }}>
            <Skeleton width="65%" height={16} />
            {Array.from({ length: lines }).map((_, i) => (
                <Skeleton key={i} width={i % 2 ? '35%' : '50%'} height={12} style={{ marginTop: spacing.sm }} />
            ))}
        </View>
    </View>
);

export const SkeletonList = ({ count = 4, ...props }) => (
    <View style={{ padding: spacing.lg }}>
        {Array.from({ length: count }).map((_, i) => <SkeletonCard key={i} {...props} />)}
    </View>
);

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadow.card,
    },
});
