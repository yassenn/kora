import Config from 'react-native-config';

// API_URL comes from mobile/.env.* (react-native-config). The fallback is the local PHP dev server.
// Never hard-code a production IP here — set API_URL in .env.production instead.
const fromEnv = Config && typeof Config.API_URL === 'string' && Config.API_URL.length > 0 ? Config.API_URL : null;

export const CONFIG = {
    API_URL: fromEnv || 'http://localhost:8000/api/v1',
};
