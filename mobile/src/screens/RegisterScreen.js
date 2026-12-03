import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Logo from '../components/Logo';
import { Button, TextField, Segmented } from '../components/ui';
import { colors, spacing, type } from '../theme';
import { register } from '../services/api';
import { useFeedback } from '../context/FeedbackContext';

// Players and pitch owners can sign up themselves. Owners' pitches go live only after an admin approves them.
const ROLES = [
    { label: 'Play football', value: 'player' },
    { label: 'List my pitch', value: 'pitch_owner' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RegisterScreen = ({ navigation }) => {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('player');
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const { showFeedback } = useFeedback();

    const validate = () => {
        const next = {};
        // Mirrors backend rules in models/User.php.
        if (!/^[A-Za-z0-9_]{3,}$/.test(username.trim())) next.username = '3+ characters: letters, numbers or _';
        if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid email address';
        if (password.length < 6) next.password = 'At least 6 characters';
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleRegister = async () => {
        if (!validate()) return;
        setLoading(true);
        try {
            const res = await register({ username: username.trim(), email: email.trim(), password, user_type: role });
            if (res?.success) {
                showFeedback('Account created', 'Log in to get your verification code.', 'success');
                navigation.navigate('Login', { email: email.trim() });
            }
        } catch (err) {
            // Server returns field-level errors on 422.
            if (err.data && typeof err.data === 'object') setErrors(err.data);
            else setErrors({ form: err.message });
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                    <View style={styles.brand}>
                        <Logo size={56} />
                        <Text style={[type.display, styles.heading]}>Join Kora</Text>
                        <Text style={[type.body, styles.sub]}>Find a game near you and split the pitch with other players.</Text>
                    </View>

                    {errors.form ? (
                        <View style={styles.formError} accessibilityRole="alert">
                            <Text style={[type.caption, { color: colors.danger }]}>{errors.form}</Text>
                        </View>
                    ) : null}

                    <Text style={[type.caption, styles.roleLabel]}>I want to</Text>
                    <Segmented value={role} onChange={setRole} options={ROLES} />
                    {role === 'pitch_owner' ? (
                        <Text style={[type.caption, styles.roleHint]}>You can add your pitches after logging in. The Kora team reviews each pitch before players can book it.</Text>
                    ) : null}
                    <View style={{ height: spacing.lg }} />

                    <TextField label="Username" value={username} onChangeText={setUsername} placeholder="How players will see you" autoCapitalize="none" autoComplete="username" error={errors.username} />
                    <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={errors.email} />
                    <TextField label="Password" value={password} onChangeText={setPassword} placeholder="At least 6 characters" secureTextEntry autoComplete="password-new" textContentType="newPassword" error={errors.password} helper="Longer is stronger — mix letters and numbers." />

                    <Button title="Create account" onPress={handleRegister} loading={loading} size="lg" style={{ marginTop: spacing.sm }} />

                    <View style={styles.footer}>
                        <Text style={type.caption}>Already have an account? </Text>
                        <Pressable onPress={() => navigation.navigate('Login')} hitSlop={10} accessibilityRole="link">
                            <Text style={styles.link}>Log in</Text>
                        </Pressable>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
    brand: { alignItems: 'center', marginBottom: spacing.xxl },
    heading: { marginTop: spacing.lg, textAlign: 'center' },
    sub: { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
    formError: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: spacing.md, marginBottom: spacing.lg },
    roleLabel: { marginBottom: spacing.sm, color: colors.textSecondary },
    roleHint: { marginTop: spacing.sm, color: colors.textTertiary },
    footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: spacing.xl },
    link: { fontSize: 14, fontWeight: '600', color: colors.primary },
});

export default RegisterScreen;
