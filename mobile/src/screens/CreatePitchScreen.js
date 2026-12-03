import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, TextField, Chip, Card, Icon } from '../components/ui';
import { colors, spacing, type, radius } from '../theme';
import { createPitch, updatePitch } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';
import { computeBooking, formatPrice } from '../utils/format';
import { canLocate, getPosition } from '../utils/location';

const SURFACES = [['artificial', 'Artificial turf'], ['natural', 'Natural grass'], ['indoor', 'Indoor'], ['concrete', 'Concrete']];

// "41.5632, 2.0089" (as Google Maps copies it) → { lat, lng } or null
const parseCoords = (text) => {
    const m = String(text || '').trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

const DAYS = [
    ['Monday', 'Mon'], ['Tuesday', 'Tue'], ['Wednesday', 'Wed'], ['Thursday', 'Thu'],
    ['Friday', 'Fri'], ['Saturday', 'Sat'], ['Sunday', 'Sun'],
];
const HOURS = Array.from({ length: 19 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`); // 06:00–24:00

// Stored format (unchanged for backend compatibility): "Monday, Tuesday | 08:00 - 22:00"
const parseHours = (raw) => {
    const [d, t] = String(raw || '').split('|');
    const days = (d || '').split(',').map((x) => x.trim()).filter((x) => DAYS.some(([full]) => full === x));
    const [open, close] = (t || '').split('-').map((x) => x.trim());
    return { days, open: HOURS.includes(open) ? open : '08:00', close: HOURS.includes(close) ? close : '22:00' };
};

const Section = ({ title, hint, children }) => (
    <View style={styles.section}>
        <Text style={[type.headline, { marginBottom: hint ? 2 : spacing.md }]}>{title}</Text>
        {hint ? <Text style={[type.caption, { marginBottom: spacing.md }]}>{hint}</Text> : null}
        {children}
    </View>
);

const CreatePitchScreen = ({ navigation, route }) => {

    const { showFeedback } = useFeedback();
    const existing = route.params?.pitch;
    const initial = parseHours(existing?.opening_hours);

    const [name, setName] = useState(existing?.name || '');
    const [location, setLocation] = useState(existing?.location || '');
    const [price, setPrice] = useState(existing?.price_per_hour != null ? String(existing.price_per_hour) : '');
    const [contact, setContact] = useState(existing?.contact_number || '');
    const [days, setDays] = useState(initial.days.length ? initial.days : DAYS.slice(0, 5).map(([d]) => d));
    const [open, setOpen] = useState(initial.open);
    const [close, setClose] = useState(initial.close);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [description, setDescription] = useState(existing?.description || '');
    const [surface, setSurface] = useState(existing?.surface || null);
    const [indoor, setIndoor] = useState(!!Number(existing?.is_indoor));
    const [coords, setCoords] = useState(existing?.latitude != null ? `${existing.latitude}, ${existing.longitude}` : '');
    const [locating, setLocating] = useState(false);

    const useMyLocation = async () => {
        setLocating(true);
        const pos = await getPosition();
        setLocating(false);
        if (pos) setCoords(`${pos.lat}, ${pos.lng}`);
        else setErrors((e) => ({ ...e, coords: 'Could not get your location. Paste the coordinates instead.' }));
    };

    const toggleDay = (d) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
    const priceNum = parseFloat(String(price).replace(',', '.'));
    const example = computeBooking(priceNum, 60, '5v5');

    const save = async () => {
        const next = {};
        if (name.trim().length < 3) next.name = 'Give the pitch a name players will recognise';
        if (location.trim().length < 3) next.location = 'Add the address or neighbourhood';
        if (!Number.isFinite(priceNum) || priceNum <= 0) next.price = 'Enter the hourly price in euros';
        if (!days.length) next.days = 'Pick at least one day';
        if (open >= close) next.hours = 'Closing time must be after opening time';
        if (coords.trim() && !parseCoords(coords)) next.coords = 'Use the format 41.5632, 2.0089';
        setErrors(next);
        if (Object.keys(next).length) return;

        const ordered = DAYS.map(([d]) => d).filter((d) => days.includes(d));
        const payload = {
            name: name.trim(),
            location: location.trim(),
            price_per_hour: priceNum,
            contact_number: contact.trim(),
            opening_hours: `${ordered.join(', ')} | ${open} - ${close}`,
            description: description.trim(),
            surface: surface || '',
            is_indoor: indoor ? 1 : 0,
            latitude: parseCoords(coords)?.lat ?? '',
            longitude: parseCoords(coords)?.lng ?? '',
        };
        setSaving(true);
        try {
            if (existing?.id) await updatePitch(existing.id, payload);
            else await createPitch(payload);
            showFeedback(existing ? 'Pitch updated' : 'Pitch submitted', existing ? null : 'We’ll review it before players can book.', 'success');
            navigation.goBack();
        } catch (err) {
            // 422s carry field errors keyed by backend names; show them on the matching inputs.
            const d = err.data && typeof err.data === 'object' ? err.data : null;
            if (d) {
                setErrors({
                    name: d.name,
                    location: d.location,
                    price: d.price_per_hour,
                    contact: d.contact_number,
                    hours: d.opening_hours,
                    coords: d.latitude,
                    description: d.description,
                });
            }
            showFeedback('Could not save pitch', err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Section title="Basics">
                        <TextField label="Pitch name" value={name} onChangeText={setName} placeholder="e.g. Camp Municipal Can Boada" error={errors.name} />
                        <TextField label="Address" value={location} onChangeText={setLocation} placeholder="Street and neighbourhood, Terrassa" error={errors.location} />
                        <TextField
                            label="Contact phone"
                            value={contact}
                            onChangeText={setContact}
                            placeholder="+34 600 000 000"
                            keyboardType="phone-pad"
                            helper="Only visible to Kora admins, never to players."
                            error={errors.contact}
                        />
                    </Section>

                    <Section title="Details" hint="Helps players find you and pick the right pitch.">
                        <TextField
                            label="Description (optional)"
                            value={description}
                            onChangeText={setDescription}
                            placeholder="Changing rooms, floodlights, parking…"
                            multiline
                            maxLength={1000}
                            error={errors.description}
                        />
                        <Text style={styles.subLabel}>Surface</Text>
                        <View style={styles.chips}>
                            {SURFACES.map(([v, label]) => (
                                <Chip key={v} label={label} selected={surface === v} onPress={() => { setSurface(surface === v ? null : v); if (v === 'indoor') setIndoor(true); }} style={styles.chipGap} />
                            ))}
                        </View>
                        <Chip label="Covered / indoor" selected={indoor} onPress={() => setIndoor((x) => !x)} style={[styles.chipGap, { alignSelf: 'flex-start' }]} />
                        <TextField
                            label="Map location (optional)"
                            value={coords}
                            onChangeText={setCoords}
                            placeholder="41.5632, 2.0089"
                            autoCapitalize="none"
                            helper="Right-click the pitch in Google Maps and copy the coordinates. Used for “Near me” and directions."
                            error={errors.coords}
                            style={{ marginTop: spacing.md }}
                        />
                        {canLocate() ? (
                            <Button title={locating ? 'Locating…' : 'Use my current location'} icon="navigation" variant="ghost" size="sm" fullWidth={false} onPress={useMyLocation} style={{ alignSelf: 'flex-start' }} />
                        ) : null}
                    </Section>

                    <Section title="Price">
                        <TextField
                            label="Price per hour (€)"
                            value={price}
                            onChangeText={setPrice}
                            placeholder="60"
                            keyboardType="decimal-pad"
                            error={errors.price}
                        />
                        {example.pitchCost > 0 ? (
                            <View style={styles.note}>
                                <Icon name="info" size={16} color={colors.primaryPressed} style={{ marginRight: spacing.sm, marginTop: 1 }} />
                                <Text style={[type.caption, { flex: 1, color: colors.primaryDeep }]}>
                                    You receive {formatPrice(example.pitchCost)} per hour. Players also pay a Kora fee of {formatPrice(example.fee)} on top — about {formatPrice(example.perPlayer)} each for a 5v5.
                                </Text>
                            </View>
                        ) : null}
                    </Section>

                    <Section title="Opening hours" hint="Players can only book games inside these hours.">
                        <Text style={styles.label}>Days</Text>
                        <View style={styles.wrap}>
                            {DAYS.map(([full, short]) => (
                                <Chip key={full} label={short} selected={days.includes(full)} onPress={() => toggleDay(full)} style={styles.dayChip} />
                            ))}
                        </View>
                        {errors.days ? <Text style={styles.error}>{errors.days}</Text> : null}

                        <Text style={[styles.label, { marginTop: spacing.md }]}>Opens</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {HOURS.slice(0, -1).map((h) => <Chip key={h} label={h} selected={open === h} onPress={() => setOpen(h)} style={styles.timeChip} />)}
                        </ScrollView>
                        <Text style={[styles.label, { marginTop: spacing.md }]}>Closes</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {HOURS.slice(1).map((h) => <Chip key={h} label={h} selected={close === h} onPress={() => setClose(h)} disabled={h <= open} style={styles.timeChip} />)}
                        </ScrollView>
                        {errors.hours ? <Text style={styles.error}>{errors.hours}</Text> : null}
                    </Section>

                    {!existing ? (
                        <Card style={{ backgroundColor: colors.surfaceMuted }}>
                            <Text style={type.caption}>New pitches are reviewed by the Kora team, usually within a day. You’ll get a notification when it’s live.</Text>
                        </Card>
                    ) : null}
                </ScrollView>
                <View style={styles.footer}>
                    <Button title={existing ? 'Save changes' : 'Submit for review'} onPress={save} loading={saving} size="lg" />
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

// Keep the sticky CTA aligned with the 720px content column on wide (web) screens.
const FOOTER_PAD = Math.max(16, (Dimensions.get('window').width - 720) / 2 + 16);

const styles = StyleSheet.create({
    subLabel: { ...type.caption, color: colors.text, fontWeight: '600', marginTop: spacing.sm, marginBottom: spacing.xs },
    chips: { flexDirection: 'row', flexWrap: 'wrap' },
    chipGap: { marginRight: spacing.xs, marginBottom: spacing.xs },
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
    section: { marginBottom: spacing.xl },
    label: { ...type.caption, color: colors.text, fontWeight: '600', marginBottom: spacing.xs + 2 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap' },
    dayChip: { marginRight: spacing.sm, marginBottom: spacing.sm, minWidth: 52 },
    timeChip: { marginRight: spacing.sm, minWidth: 68 },
    note: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, marginTop: -spacing.xs },
    error: { ...type.caption, color: colors.danger, marginTop: spacing.xs },
    footer: { padding: spacing.lg, paddingHorizontal: FOOTER_PAD, paddingBottom: spacing.md, backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});

export default CreatePitchScreen;
