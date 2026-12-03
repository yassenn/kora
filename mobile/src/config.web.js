// Web build: react-native-config is native-only (it calls require() at load and crashes the bundle).
// Set VITE_API_URL in mobile/.env.* for web deployments.
const fromEnv = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL;

export const CONFIG = {
    API_URL: fromEnv || 'http://localhost:8000/api/v1',
};
