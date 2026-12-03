import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Path } from 'react-native-svg';
import { colors } from '../theme';

// Kora mark: a ball split into two halves (two teams, one shared cost). See the "Kora logo" design canvas.
// Same geometry as the app icons in ios/ and android/res, on a 100×100 grid.
export const LogoMark = ({ size = 64, tile = '#12805C', left = '#FFFFFF', right = '#F5B700' }) => (
    <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" rx="24" fill={tile} />
        <Path d="M47 21 A29 29 0 0 0 47 79 Z" fill={left} />
        <Path d="M53 21 A29 29 0 0 1 53 79 Z" fill={right} />
    </Svg>
);

const Logo = ({ size = 64, withWordmark = false }) => (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel="Kora">
        <LogoMark size={size} />
        {withWordmark ? (
            <Text style={[styles.word, { fontSize: size * 0.9, lineHeight: size, marginLeft: size * 0.2, letterSpacing: -size * 0.05 }]}>kora</Text>
        ) : null}
    </View>
);

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    word: { color: colors.primaryDeep, fontWeight: '800' },
});

export default Logo;
