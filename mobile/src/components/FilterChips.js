import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Chip } from './ui';
import { spacing } from '../theme';

// One horizontal row of single-select chips. options: [{ label, value }]; value null = "any".
const FilterChips = ({ options, value, onChange, style }) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
        {options.map((o) => (
            <Chip key={String(o.value)} label={o.label} selected={value === o.value} onPress={() => onChange(value === o.value && o.value !== null ? null : o.value)} style={styles.chip} />
        ))}
    </ScrollView>
);

const styles = StyleSheet.create({
    row: { paddingVertical: spacing.xs },
    chip: { marginRight: spacing.xs },
});

export default FilterChips;
