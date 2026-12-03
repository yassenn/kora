// Web build: Firebase Cloud Messaging (react-native-firebase) is native-only.
// Vite resolves *.web.js first, so this stub keeps the web bundle buildable.
export const requestUserPermission = async () => false;
export const getFcmToken = async () => null;
export const saveFcmToken = async () => {};
export const notificationListener = () => () => {};
export const setupNotifications = async () => () => {};
