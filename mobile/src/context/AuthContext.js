import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import secureStorage from '../services/secureStorage';
import {
    login as apiLogin,
    setAuthTokens,
    setOnTokenRefresh,
    setOnAuthExpired,
    verifyOTP as apiVerifyOTP,
    me as apiMe,
} from '../services/api';
import { setupNotifications } from '../services/notifications';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const tokens = useRef({ token: null, refresh: null });
    const userRef = useRef(null);
    userRef.current = user;

    const persist = useCallback(async (u, t, rt) => {
        try {
            await secureStorage.setItem('auth', { user: u, token: t, refresh_token: rt });
        } catch (err) {
            if (__DEV__) console.warn('Failed to persist auth', err);
        }
    }, []);

    const applySession = useCallback(
        async (u, t, rt) => {
            tokens.current = { token: t, refresh: rt };
            setAuthTokens(t, rt);
            setUser(u);
            await persist(u, t, rt);
        },
        [persist],
    );

    const logout = useCallback(async () => {
        tokens.current = { token: null, refresh: null };
        setAuthTokens(null, null);
        setUser(null);
        try {
            await secureStorage.removeItem('auth');
        } catch (err) {
            if (__DEV__) console.warn('Failed to remove auth', err);
        }
    }, []);

    // Wire API-layer callbacks once.
    useEffect(() => {
        setOnTokenRefresh((t, rt) => {
            tokens.current = { token: t, refresh: rt };
            if (userRef.current) persist(userRef.current, t, rt);
        });
        setOnAuthExpired(() => logout());
    }, [persist, logout]);

    // Push notifications (native only; web resolves to a no-op).
    useEffect(() => {
        let unsubscribe;
        if (user) {
            setupNotifications()
                .then((unsub) => { unsubscribe = unsub; })
                .catch((err) => __DEV__ && console.warn('Notification setup failed', err));
        }
        return () => { if (typeof unsubscribe === 'function') unsubscribe(); };
    }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Restore session.
    useEffect(() => {
        let mounted = true;
        (async () => {
            try {
                const stored = await secureStorage.getItem('auth');
                if (!mounted || !stored?.user) return;
                if (stored.token) {
                    tokens.current = { token: stored.token, refresh: stored.refresh_token || null };
                    setAuthTokens(stored.token, stored.refresh_token || null);
                    setUser(stored.user);
                } else if (Platform.OS === 'web') {
                    try {
                        const res = await apiMe();
                        if (res.success && res.data?.user) setUser(res.data.user);
                    } catch {
                        /* cookie session gone — stay logged out */
                    }
                }
            } catch (err) {
                if (__DEV__) console.warn('Auth restore failed', err);
            } finally {
                if (mounted) setLoading(false);
            }
        })();
        return () => { mounted = false; };
    }, []);

    /**
     * Returns the user on success, or { needsVerification: true, userId } when the
     * account still has to confirm the e-mailed code.
     */
    const login = async (email, password) => {
        try {
            const res = await apiLogin(email.trim(), password);
            const data = res?.data;
            if (res?.success && data?.user) {
                await applySession(data.user, data.token || null, data.refresh_token || null);
                return data.user;
            }
            throw new Error(res?.message || 'Invalid email or password');
        } catch (err) {
            if (err?.data?.needs_verification) {
                return { needsVerification: true, userId: err.data.user_id };
            }
            throw err;
        }
    };

    const verify = async (userId, code) => {
        const res = await apiVerifyOTP(userId, code.trim());
        const data = res?.success ? res.data : null;
        if (data?.user && data?.token) {
            await applySession(data.user, data.token, data.refresh_token || null);
            return data.user;
        }
        throw new Error(res?.message || 'Verification failed');
    };

    const updateUser = async (updated) => {
        setUser(updated);
        await persist(updated, tokens.current.token, tokens.current.refresh);
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout, verify, updateUser, setUser }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
