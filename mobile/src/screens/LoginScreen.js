import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Logo from '../components/Logo';
import { Button, TextField } from '../components/ui';
import { colors, spacing, type } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LoginScreen = ({ navigation, route }) => {
    const [email, setEmail] = useState(route?.params?.email || '');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [pendingUserId, setPendingUserId] = useState(null);
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const { login, verify } = useAuth();
    const { showFeedback } = useFeedback();

    const handleLogin = async () => {
        const next = {};
        if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid email address';
        if (!password) next.password = 'Enter your password';
        setErrors(next);
        if (Object.keys(next).length) return;

        setLoading(true);
        try {
            const result = await login(email, password);
            if (result?.needsVerification) {
                setPendingUserId(result.userId);
                showFeedback('Check your inbox', `We sent a 6-digit code to ${email.trim()}.`, 'info');
            }
        } catch (err) {
            setErrors({ form: err.message || 'Invalid email or password' });
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async () => {
        if (!/^\d{6}$/.test(code.trim())) {
            setErrors({ code: 'The code has 6 digits' });
            return;
        }
        setLoading(true);
        try {
            await verify(pendingUserId, code);
        } catch (err) {
            setErrors({ code: err.message || 'That code didn’t work. Try again.' });
        } finally {
            setLoading(false);
        }
    };

    const verifying = pendingUserId !== null;

    return (
        <SafeAreaView style={styles.safe}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                    <View style={styles.brand}>
                        <Logo size={64} />
                        <Text style={[type.display, styles.heading]}>{verifying ? 'Verify your email' : 'Welcome back'}</Text>
                        <Text style={[type.body, styles.sub]}>
                            {verifying
                                ? `Enter the 6-digit code we sent to ${email.trim()}. It expires in 15 minutes.`
                                : 'Book pitches and find players in your city.'}
                        </Text>
                    </View>

                    {errors.form ? (
                        <View style={styles.formError} accessibilityRole="alert">
                            <Text style={[type.caption, { color: colors.danger }]}>{errors.form}</Text>
                        </View>
                    ) : null}

                    {verifying ? (
                        <>
                            <TextField
                                label="Verification code"
                                value={code}
                                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                                keyboardType="number-pad"
                                textContentType="oneTimeCode"
                                autoComplete="one-time-code"
                                placeholder="123456"
                                maxLength={6}
                                error={errors.code}
                                inputStyle={styles.codeInput}
                                onSubmitEditing={handleVerify}
                            />
                            <Button title="Verify and continue" onPress={handleVerify} loading={loading} size="lg" />
                            <Button
                                title="Use a different account"
                                variant="ghost"
                                onPress={() => { setPendingUserId(null); setCode(''); setErrors({}); }}
                                style={{ marginTop: spacing.sm }}
                            />
                        </>
                    ) : (
                        <>
                            <TextField
                                label="Email"
                                value={email}
                                onChangeText={setEmail}
                                placeholder="you@example.com"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoComplete="email"
                                textContentType="emailAddress"
                                returnKeyType="next"
                                error={errors.email}
                            />
                            <TextField
                                label="Password"
                                value={password}
                                onChangeText={setPassword}
                                placeholder="Your password"
                                secureTextEntry
                                autoComplete="password"
                                textContentType="password"
                                returnKeyType="go"
                                onSubmitEditing={handleLogin}
                                error={errors.password}
                            />
                            <Button title="Log in" onPress={handleLogin} loading={loading} size="lg" style={{ marginTop: spacing.sm }} />

                            <View style={styles.footer}>
                                <Text style={type.caption}>New to Kora? </Text>
                                <Pressable onPress={() => navigation.navigate('Register')} hitSlop={10} accessibilityRole="link">
                                    <Text style={styles.link}>Create an account</Text>
                                </Pressable>
                            </View>
                        </>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
    brand: { alignItems: 'center', marginBottom: spacing.xxl },
    heading: { marginTop: spacing.xl, textAlign: 'center' },
    sub: { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
    formError: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: spacing.md, marginBottom: spacing.lg },
    codeInput: { fontSize: 22, letterSpacing: 8, fontWeight: '600' },
    footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: spacing.xl },
    link: { fontSize: 14, fontWeight: '600', color: colors.primary },
});

export default LoginScreen;
