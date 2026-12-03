import React from 'react';
import { Pressable, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors, radius, spacing, touchTarget } from '../../theme';
import Icon from './Icon';

const VARIANTS = {
    primary: { bg: colors.primary, bgPressed: colors.primaryPressed, fg: colors.textOnPrimary, border: 'transparent' },
    secondary: { bg: colors.surface, bgPressed: colors.surfaceMuted, fg: colors.text, border: colors.borderStrong },
    tonal: { bg: colors.primarySoft, bgPressed: colors.primaryMuted, fg: colors.primaryPressed, border: 'transparent' },
    ghost: { bg: 'transparent', bgPressed: colors.surfaceMuted, fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.dangerSoft, bgPressed: colors.dangerPressed, fg: colors.danger, border: 'transparent' },
};

const SIZES = {
    lg: { height: 52, font: 16, padH: spacing.xl },
    md: { height: touchTarget, font: 15, padH: spacing.lg },
    sm: { height: 36, font: 14, padH: spacing.md },
};

const Button = ({
    title,
    onPress,
    disabled = false,
    loading = false,
    variant = 'primary',
    size = 'md',
    icon,
    fullWidth = true,
    style,
    accessibilityLabel,
}) => {
    const v = VARIANTS[variant] || VARIANTS.primary;
    const s = SIZES[size] || SIZES.md;
    const isDisabled = disabled || loading;

    return (
        <Pressable
            onPress={onPress}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel || title}
            accessibilityState={{ disabled: isDisabled, busy: loading }}
            hitSlop={size === 'sm' ? 6 : 0}
            style={({ pressed }) => [
                styles.base,
                {
                    minHeight: s.height,
                    paddingHorizontal: s.padH,
                    backgroundColor: pressed ? v.bgPressed : v.bg,
                    borderColor: v.border,
                    alignSelf: fullWidth ? 'stretch' : 'flex-start',
                },
                isDisabled && styles.disabled,
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={v.fg} />
            ) : (
                <View style={styles.row}>
                    {icon ? <Icon name={icon} size={s.font + 1} color={v.fg} style={{ marginRight: spacing.xs + 2 }} /> : null}
                    <Text style={[styles.label, { color: v.fg, fontSize: s.font }]} numberOfLines={1}>
                        {title}
                    </Text>
                </View>
            )}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    base: {
        borderRadius: radius.md,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    row: { flexDirection: 'row', alignItems: 'center' },
    label: { fontWeight: '600' },
    disabled: { opacity: 0.45 },
});

export default Button;
