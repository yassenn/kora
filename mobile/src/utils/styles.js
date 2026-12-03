// Compatibility layer: screens that still import { globalStyles, colors } get the new design tokens.
// New code should import from '../theme' and the components in '../components/ui'.
import { StyleSheet } from 'react-native';
import { colors, spacing, radius, type, shadow } from '../theme';

export { colors };

export const globalStyles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl },
    title: { ...type.display, marginBottom: spacing.lg },
    subtitle: { ...type.headline, marginBottom: spacing.sm },
    body: type.body,
    caption: type.caption,
    card: {
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        ...shadow.card,
    },
    formCard: { marginBottom: spacing.lg },
    inputContainer: { marginBottom: spacing.lg },
    inputLabel: { ...type.caption, color: colors.text, fontWeight: '600', marginBottom: spacing.xs },
    input: {
        minHeight: 48,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        paddingHorizontal: spacing.lg,
        fontSize: 16,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.borderStrong,
    },
    button: {
        minHeight: 48,
        backgroundColor: colors.primary,
        borderRadius: radius.md,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: spacing.xl,
        marginVertical: spacing.sm,
    },
    buttonSecondary: {
        minHeight: 48,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: spacing.xl,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        marginVertical: spacing.sm,
    },
    buttonText: { fontSize: 16, fontWeight: '600', color: colors.textOnPrimary },
    buttonTextSecondary: { fontSize: 16, fontWeight: '600', color: colors.text },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
    row: { flexDirection: 'row', alignItems: 'center' },
    justifyBetween: { justifyContent: 'space-between' },
    alignCenter: { alignItems: 'center' },
    justifyCenter: { justifyContent: 'center' },
    badge: {
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        borderRadius: radius.pill,
        justifyContent: 'center',
        alignItems: 'center',
        alignSelf: 'flex-start',
    },
    badgeText: { fontSize: 11, fontWeight: '700', color: colors.white, letterSpacing: 0.4 },
});
