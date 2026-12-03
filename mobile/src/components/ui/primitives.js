import React, { useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { colors, spacing, radius, type, shadow, hitSlop } from '../../theme';
import { initials } from '../../utils/format';
import Icon from './Icon';
import Button from './Button';

/* ---------- Card ---------- */
export const Card = ({ children, onPress, style, accessibilityLabel, padded = true }) => {
    const content = [styles.card, padded && { padding: spacing.lg }, style];
    if (!onPress) return <View style={content}>{children}</View>;
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            style={({ pressed }) => [content, pressed && styles.cardPressed]}
        >
            {children}
        </Pressable>
    );
};

/* ---------- Section header ---------- */
export const SectionHeader = ({ title, actionLabel, onAction, style }) => (
    <View style={[styles.sectionHeader, style]}>
        <Text style={type.headline} accessibilityRole="header">{title}</Text>
        {actionLabel ? (
            <Pressable onPress={onAction} hitSlop={hitSlop} accessibilityRole="link">
                <Text style={styles.sectionAction}>{actionLabel}</Text>
            </Pressable>
        ) : null}
    </View>
);

/* ---------- Badge ---------- */
const TONES = {
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
    primary: { bg: colors.primarySoft, fg: colors.primaryPressed },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.infoSoft, fg: colors.info },
    accent: { bg: colors.accentSoft, fg: colors.accentText },
};

export const Badge = ({ label, tone = 'neutral', icon, style }) => {
    const t = TONES[tone] || TONES.neutral;
    return (
        <View style={[styles.badge, { backgroundColor: t.bg }, style]}>
            {icon ? <Icon name={icon} size={11} color={t.fg} style={{ marginRight: 4 }} /> : null}
            <Text style={[styles.badgeText, { color: t.fg }]}>{label}</Text>
        </View>
    );
};

/* ---------- Avatar ---------- */
export const Avatar = ({ name, uri, size = 40, style }) => (
    <View
        style={[
            styles.avatar,
            { width: size, height: size, borderRadius: size / 2 },
            style,
        ]}
        accessibilityLabel={name ? `${name} avatar` : 'avatar'}
    >
        {uri ? (
            <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
            <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials(name)}</Text>
        )}
    </View>
);

/* ---------- Text field ---------- */
export const TextField = ({ label, error, helper, secureTextEntry, style, inputStyle, multiline, ...props }) => {
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(!!secureTextEntry);
    return (
        <View style={[styles.field, style]}>
            {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
            <View
                style={[
                    styles.inputWrap,
                    multiline && { alignItems: 'flex-start', paddingVertical: spacing.sm },
                    focused && styles.inputFocused,
                    !!error && styles.inputError,
                ]}
            >
                <TextInput
                    {...props}
                    multiline={multiline}
                    secureTextEntry={hidden}
                    accessibilityLabel={label || props.placeholder}
                    placeholderTextColor={colors.textTertiary}
                    onFocus={(e) => { setFocused(true); props.onFocus && props.onFocus(e); }}
                    onBlur={(e) => { setFocused(false); props.onBlur && props.onBlur(e); }}
                    style={[styles.input, multiline && { minHeight: 88, textAlignVertical: 'top' }, inputStyle]}
                />
                {secureTextEntry ? (
                    <Pressable
                        onPress={() => setHidden((h) => !h)}
                        hitSlop={hitSlop}
                        accessibilityRole="button"
                        accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
                    >
                        <Text style={styles.reveal}>{hidden ? 'Show' : 'Hide'}</Text>
                    </Pressable>
                ) : null}
            </View>
            {error ? (
                <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text>
            ) : helper ? (
                <Text style={styles.helperText}>{helper}</Text>
            ) : null}
        </View>
    );
};

/* ---------- Chip / segmented choice ---------- */
export const Chip = ({ label, selected, onPress, disabled, sublabel, style }) => (
    <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: !!selected, disabled: !!disabled }}
        style={({ pressed }) => [
            styles.chip,
            selected && styles.chipSelected,
            pressed && !selected && { backgroundColor: colors.surfaceMuted },
            disabled && { opacity: 0.4 },
            style,
        ]}
    >
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
        {sublabel ? <Text style={[styles.chipSub, selected && { color: colors.primaryPressed }]}>{sublabel}</Text> : null}
    </Pressable>
);

export const Segmented = ({ options, value, onChange }) => (
    <View style={styles.segmented} accessibilityRole="tablist">
        {options.map((o) => {
            const active = o.value === value;
            return (
                <Pressable
                    key={o.value}
                    onPress={() => onChange(o.value)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.segment, active && styles.segmentActive]}
                >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
                </Pressable>
            );
        })}
    </View>
);

/* ---------- Progress ---------- */
export const ProgressBar = ({ value = 0, max = 1, tone = colors.primary, style }) => {
    const pct = Math.max(0, Math.min(1, max ? value / max : 0));
    return (
        <View
            style={[styles.progressTrack, style]}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max, now: value }}
        >
            <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: tone }]} />
        </View>
    );
};

/* ---------- States ---------- */
export const EmptyState = ({ icon = 'ball', title, message, actionLabel, onAction, style }) => (
    <View style={[styles.empty, style]}>
        <View style={styles.emptyIcon}>
            <Icon name={icon} size={26} color={colors.primary} />
        </View>
        {title ? <Text style={[type.headline, { textAlign: 'center' }]}>{title}</Text> : null}
        {message ? <Text style={[type.caption, styles.emptyMessage]}>{message}</Text> : null}
        {actionLabel ? (
            <Button title={actionLabel} onPress={onAction} variant="tonal" fullWidth={false} style={{ marginTop: spacing.lg }} />
        ) : null}
    </View>
);

export const LoadingState = ({ label }) => (
    <View style={styles.loading} accessibilityLabel={label || 'Loading'}>
        <ActivityIndicator size="large" color={colors.primary} />
        {label ? <Text style={[type.caption, { marginTop: spacing.md }]}>{label}</Text> : null}
    </View>
);

export const ErrorState = ({ message, onRetry }) => (
    <EmptyState icon="warning" title="Something went wrong" message={message} actionLabel={onRetry ? 'Try again' : undefined} onAction={onRetry} />
);

/* ---------- Info row ---------- */
export const InfoRow = ({ icon, label, value, last }) => (
    <View style={[styles.infoRow, !last && styles.infoRowDivider]}>
        <View style={styles.infoIcon}><Icon name={icon} size={16} color={colors.textSecondary} /></View>
        <Text style={[type.caption, { flex: 1 }]}>{label}</Text>
        <Text style={[type.bodyStrong, { textAlign: 'right', flexShrink: 1 }]}>{value}</Text>
    </View>
);

/* ---------- Menu row ---------- */
export const MenuRow = ({ icon, label, onPress, tone, last, trailing }) => (
    <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [styles.menuRow, !last && styles.infoRowDivider, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
        <View style={[styles.menuIcon, tone === 'danger' && { backgroundColor: colors.dangerSoft }]}>
            <Icon name={icon} size={16} color={tone === 'danger' ? colors.danger : colors.primaryPressed} />
        </View>
        <Text style={[type.body, { flex: 1 }, tone === 'danger' && { color: colors.danger }]}>{label}</Text>
        {trailing}
        {tone !== 'danger' ? <Icon name="chevronRight" size={18} color={colors.textTertiary} /> : null}
    </Pressable>
);

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        marginBottom: spacing.md,
        ...shadow.card,
    },
    cardPressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.99 }] },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: spacing.xl,
        marginBottom: spacing.md,
    },
    sectionAction: { fontSize: 14, fontWeight: '600', color: colors.primary },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        borderRadius: radius.pill,
    },
    badgeText: { fontSize: 12, fontWeight: '600' },
    avatar: { backgroundColor: colors.primaryMuted, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    avatarText: { color: colors.primaryDeep, fontWeight: '700' },
    field: { marginBottom: spacing.lg },
    fieldLabel: { ...type.caption, color: colors.text, fontWeight: '600', marginBottom: spacing.xs + 2 },
    inputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md + 2,
    },
    inputFocused: { borderColor: colors.primary, borderWidth: 1.5 },
    inputError: { borderColor: colors.danger },
    input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: spacing.sm + 2 },
    reveal: { fontSize: 14, fontWeight: '600', color: colors.primary, marginLeft: spacing.sm },
    errorText: { ...type.caption, color: colors.danger, marginTop: spacing.xs },
    helperText: { ...type.caption, color: colors.textTertiary, marginTop: spacing.xs },
    chip: {
        minHeight: 40,
        paddingHorizontal: spacing.md + 2,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
    chipTextSelected: { color: colors.primaryPressed },
    chipSub: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    segmented: {
        flexDirection: 'row',
        backgroundColor: colors.surfaceMuted,
        borderRadius: radius.md,
        padding: 3,
    },
    segment: { flex: 1, minHeight: 38, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' },
    segmentActive: { backgroundColor: colors.surface, ...shadow.card },
    segmentText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
    segmentTextActive: { color: colors.text },
    progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
    progressFill: { height: 6, borderRadius: 3 },
    empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl },
    emptyIcon: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: spacing.md,
    },
    emptyMessage: { textAlign: 'center', marginTop: spacing.xs, maxWidth: 280 },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, backgroundColor: colors.background },
    infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md },
    infoRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    infoIcon: { width: 28 },
    menuRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: spacing.lg },
    menuIcon: {
        width: 32,
        height: 32,
        borderRadius: radius.sm,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: spacing.md,
    },
});
