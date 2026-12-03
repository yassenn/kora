import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { View, Text, Modal, StyleSheet, Pressable, Animated, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radius, type, shadow } from '../theme';
import Icon from '../components/ui/Icon';
import Button from '../components/ui/Button';

// Non-blocking toasts for status messages + an accessible confirm dialog.
// Both work on web, where react-native's Alert.alert is a no-op.

const FeedbackContext = createContext(null);

const TONE = {
    success: { icon: 'check', fg: colors.success, bg: colors.successSoft },
    error: { icon: 'warning', fg: colors.danger, bg: colors.dangerSoft },
    warning: { icon: 'warning', fg: colors.warning, bg: colors.warningSoft },
    info: { icon: 'info', fg: colors.info, bg: colors.infoSoft },
};

export const FeedbackProvider = ({ children }) => {
    const insets = useSafeAreaInsets();
    const [toast, setToast] = useState(null);
    const [dialog, setDialog] = useState(null);
    const anim = useRef(new Animated.Value(0)).current;
    const timer = useRef(null);
    const useNative = Platform.OS !== 'web';

    const hideToast = useCallback(() => {
        Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: useNative }).start(() => setToast(null));
    }, [anim, useNative]);

    const showFeedback = useCallback(
        (title, message, kind = 'success', onDone = null) => {
            clearTimeout(timer.current);
            setToast({ title, message, kind });
            Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: useNative }).start();
            timer.current = setTimeout(hideToast, kind === 'error' ? 5000 : 3000);
            if (typeof onDone === 'function') onDone();
        },
        [anim, hideToast, useNative],
    );

    useEffect(() => () => clearTimeout(timer.current), []);

    const confirm = useCallback(
        ({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive = false }) =>
            new Promise((resolve) => setDialog({ title, message, confirmLabel, cancelLabel, destructive, resolve })),
        [],
    );

    const closeDialog = (result) => {
        if (dialog) dialog.resolve(result);
        setDialog(null);
    };

    const tone = TONE[toast?.kind] || TONE.info;

    return (
        <FeedbackContext.Provider value={{ showFeedback, confirm }}>
            {children}

            {toast ? (
                <Animated.View
                    pointerEvents="box-none"
                    style={[
                        styles.toastWrap,
                        { top: insets.top + spacing.sm },
                        {
                            opacity: anim,
                            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }],
                        },
                    ]}
                >
                    <Pressable
                        onPress={hideToast}
                        style={styles.toast}
                        accessibilityRole="alert"
                        accessibilityLiveRegion="polite"
                        accessibilityHint="Tap to dismiss"
                    >
                        <View style={[styles.toastIcon, { backgroundColor: tone.bg }]}>
                            <Icon name={tone.icon} size={14} color={tone.fg} />
                        </View>
                        <View style={{ flex: 1 }}>
                            {toast.title ? <Text style={type.bodyStrong}>{toast.title}</Text> : null}
                            {toast.message ? <Text style={type.caption} numberOfLines={3}>{toast.message}</Text> : null}
                        </View>
                    </Pressable>
                </Animated.View>
            ) : null}

            <Modal transparent visible={!!dialog} animationType="fade" onRequestClose={() => closeDialog(false)}>
                <View style={styles.overlay}>
                    <View style={styles.dialog} accessibilityViewIsModal>
                        <Text style={[type.title, { marginBottom: spacing.sm }]} accessibilityRole="header">{dialog?.title}</Text>
                        {dialog?.message ? <Text style={[type.body, { color: colors.textSecondary }]}>{dialog.message}</Text> : null}
                        <View style={styles.dialogActions}>
                            <Button title={dialog?.cancelLabel || 'Cancel'} variant="secondary" onPress={() => closeDialog(false)} style={{ flex: 1 }} />
                            <View style={{ width: spacing.md }} />
                            <Button
                                title={dialog?.confirmLabel || 'Confirm'}
                                variant={dialog?.destructive ? 'danger' : 'primary'}
                                onPress={() => closeDialog(true)}
                                style={{ flex: 1 }}
                            />
                        </View>
                    </View>
                </View>
            </Modal>
        </FeedbackContext.Provider>
    );
};

export const useFeedback = () => {
    const ctx = useContext(FeedbackContext);
    if (!ctx) throw new Error('useFeedback must be used within a FeedbackProvider');
    return ctx;
};

const styles = StyleSheet.create({
    toastWrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 1000, alignItems: 'center' },
    toast: {
        width: '100%',
        maxWidth: 480,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        ...shadow.raised,
    },
    toastIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
    overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
    dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl, ...shadow.raised },
    dialogActions: { flexDirection: 'row', marginTop: spacing.xl },
});
