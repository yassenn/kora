import { Appearance } from 'react-native';

// Kora design tokens — single source of truth for colour, type, spacing and shape.
// Contrast: every text/background pair below meets WCAG AA (4.5:1) on `surface` and `background`.

export const palette = {
    green900: '#063D2B',
    green700: '#0B5E43',
    green600: '#12805C',
    green100: '#DDF1E7',
    green50: '#EEF8F3',
    amber500: '#F5B700',
    amber50: '#FFF8E1',
    red600: '#C8261B',
    red50: '#FDECEA',
    orange700: '#A84A06',
    orange50: '#FFF3E6',
    blue700: '#1D4ED8',
    blue50: '#EAF1FF',
    gray900: '#101828',
    gray700: '#344054',
    gray600: '#475467',
    gray500: '#667085',
    gray300: '#D0D5DD',
    gray200: '#E4E7EC',
    gray100: '#F2F4F7',
    gray50: '#F7F8FA',
    white: '#FFFFFF',
};

const lightColors = {
    primary: palette.green600,
    primaryPressed: palette.green700,
    primaryDeep: palette.green900,
    primarySoft: palette.green50,
    primaryMuted: palette.green100,
    accent: palette.amber500,
    accentSoft: palette.amber50,

    background: palette.gray50,
    surface: palette.white,
    surfaceMuted: palette.gray100,

    text: palette.gray900,
    textSecondary: palette.gray600,
    textTertiary: palette.gray500,
    textOnPrimary: palette.white,

    border: palette.gray200,
    borderStrong: palette.gray300,

    success: palette.green600,
    successSoft: palette.green50,
    danger: palette.red600,
    dangerSoft: palette.red50,
    warning: palette.orange700,
    warningSoft: palette.orange50,
    info: palette.blue700,
    infoSoft: palette.blue50,

    overlay: 'rgba(16, 24, 40, 0.55)',

    // Legacy aliases kept so older screens keep rendering with the new palette.
    secondary: palette.blue700,
    white: palette.white,
    gray: palette.gray500,
    lightGray: palette.gray200,
    accentText: '#7A5A00',
    heroBg: palette.green900,
    dangerPressed: '#F9D7D3',
};

// Dark mode: follows the device setting at launch. Same token names, so every screen adapts.
// Pairs were picked for AA contrast on the dark surfaces (text on primary uses a dark ink).
const darkColors = {
    primary: '#2EAD7A',
    primaryPressed: '#5CCB9C',
    primaryDeep: '#A7E8CB',
    primarySoft: '#11382A',
    primaryMuted: '#1A4D3A',
    accent: '#F5B700',
    accentSoft: '#3A2E05',
    accentText: '#F5C842',
    heroBg: '#123D2D',
    background: '#0E1116',
    surface: '#171B22',
    surfaceMuted: '#222833',
    text: '#F2F4F7',
    textSecondary: '#B4BCC8',
    textTertiary: '#8B95A3',
    textOnPrimary: '#04140D',
    border: '#2A313C',
    borderStrong: '#3A4250',
    success: '#4CC38A',
    successSoft: '#12301F',
    danger: '#FF6B5F',
    dangerSoft: '#3A1714',
    dangerPressed: '#4A1D19',
    warning: '#FFA157',
    warningSoft: '#3A2410',
    info: '#7AA7FF',
    infoSoft: '#14223D',
    overlay: 'rgba(0, 0, 0, 0.6)',
    secondary: '#7AA7FF',
    gray: '#8B95A3',
    lightGray: '#2A313C',
};

const scheme = (Appearance.getColorScheme && Appearance.getColorScheme()) === 'dark' ? 'dark' : 'light';
export const isDark = scheme === 'dark';
export const colors = isDark ? { ...lightColors, ...darkColors } : lightColors;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

export const type = {
    display: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text, letterSpacing: -0.4 },
    title: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
    headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: colors.text },
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: colors.text },
    bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: colors.text },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.textSecondary },
    overline: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: colors.textTertiary, letterSpacing: 0.8, textTransform: 'uppercase' },
};

export const shadow = {
    card: {
        shadowColor: '#101828',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
        elevation: 1,
    },
    raised: {
        shadowColor: '#101828',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
        elevation: 6,
    },
};

// Minimum touch target (Apple HIG 44pt / Material 48dp).
export const touchTarget = 48;

export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 };

export default { palette, colors, spacing, radius, type, shadow, touchTarget, hitSlop };
