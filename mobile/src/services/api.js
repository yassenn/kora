import { Platform } from 'react-native';
import { CONFIG } from '../config';

const API_URL = CONFIG.API_URL;

let AUTH_TOKEN = null;
let REFRESH_TOKEN = null;
let onTokenRefresh = null;
let onAuthExpired = null;
let refreshInFlight = null;

export const setAuthTokens = (accessToken, refreshToken) => {
    AUTH_TOKEN = accessToken;
    REFRESH_TOKEN = refreshToken;
};

export const setOnTokenRefresh = (callback) => {
    onTokenRefresh = callback;
};

// Called once when the refresh token is rejected, so the app can sign the user out.
export const setOnAuthExpired = (callback) => {
    onAuthExpired = callback;
};

/**
 * Error thrown for any non-2xx response. `message` is the human-readable server message;
 * `status` and `data` carry the details (e.g. data.needs_verification).
 */
export class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

const buildHeaders = (isJson = false) => {
    const headers = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (AUTH_TOKEN) headers.Authorization = `Bearer ${AUTH_TOKEN}`;
    headers['X-OS'] = Platform.OS;
    headers['X-ANDROID-VERSION'] = Platform.Version?.toString() || 'N/A';
    return headers;
};

const doRefresh = async () => {
    if (!REFRESH_TOKEN) throw new ApiError('No refresh token available', 401);
    const response = await fetch(`${API_URL}/refresh.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: REFRESH_TOKEN }),
    });
    const res = await response.json().catch(() => ({}));
    if (!res.success) throw new ApiError(res.message || 'Refresh failed', response.status);
    const { token, refresh_token } = res.data;
    setAuthTokens(token, refresh_token);
    if (onTokenRefresh) onTokenRefresh(token, refresh_token);
    return token;
};

// De-duplicates concurrent refreshes: N parallel 401s trigger exactly one refresh call.
export const refreshToken = () => {
    if (!refreshInFlight) {
        refreshInFlight = doRefresh().finally(() => {
            refreshInFlight = null;
        });
    }
    return refreshInFlight;
};

const parseBody = (text) => {
    try {
        return text ? JSON.parse(text) : null;
    } catch {
        return null;
    }
};

const fetchJson = async (url, options = {}, retry = true) => {
    if (Platform.OS === 'web') options = { ...options, credentials: 'include' };

    let response;
    try {
        response = await fetch(url, options);
    } catch (networkErr) {
        throw new ApiError('Can’t reach Kora right now. Check your connection and try again.', 0);
    }

    if (response.status === 401 && retry && REFRESH_TOKEN) {
        try {
            const newToken = await refreshToken();
            return fetchJson(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${newToken}` } }, false);
        } catch {
            if (onAuthExpired) onAuthExpired();
            throw new ApiError('Your session expired. Please log in again.', 401, { code: 'AUTH_EXPIRED' });
        }
    }

    const text = await response.text();
    const body = parseBody(text);

    if (!response.ok) {
        const message =
            (body && body.message) ||
            (response.status === 429 ? 'Too many requests. Please wait a moment.' : `Request failed (${response.status})`);
        throw new ApiError(message, response.status, body ? body.data : null);
    }
    if (body === null) throw new ApiError('Unexpected response from server', response.status);
    return body;
};

const get = (path) => fetchJson(`${API_URL}${path}`, { headers: buildHeaders() });
const send = (method, path, payload) =>
    fetchJson(`${API_URL}${path}`, { method, headers: buildHeaders(true), body: JSON.stringify(payload) });
const q = encodeURIComponent;

// Users / auth
export const me = () => get('/me.php');
export const login = (email, password) => send('POST', '/users.php', { type: 'login', email, password });
export const register = (userData) => send('POST', '/users.php', { type: 'register', ...userData });
export const verifyOTP = (userId, code) => send('POST', '/verify.php', { user_id: userId, code });
export const getUserStats = (userId) => get(`/users.php?stats_for_user_id=${q(userId)}`);
export const switchUserRole = (userId, role) => send('PUT', '/users.php', { id: userId, user_type: role });
export const updateFcmToken = (fcmToken) => send('POST', '/users.php', { type: 'update_fcm_token', fcm_token: fcmToken });
export const getUsers = (search = '') => get(search ? `/users.php?search=${q(search)}` : '/users.php');

// Matches
// Builds ?a=1&b=2 from an object, skipping empty values.
const qs = (params = {}) => {
    const parts = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${q(k)}=${q(v)}`);
    return parts.length ? `?${parts.join('&')}` : '';
};

// Filters: { date, size, q, max_price, lat, lng, radius_km, open_only, page, limit }
export const getPublicMatches = (filters) => get(`/matches.php${qs(filters)}`);
export const getMatches = () => get('/matches.php?all=true');
export const getMatchDetails = (matchId) => get(`/matches.php?id=${q(matchId)}`);
export const createMatch = (matchData) => send('POST', '/matches.php', matchData);
export const joinMatch = (matchId, playerId) => send('PATCH', '/matches.php', { match_id: matchId, player_id: playerId });
export const leaveMatch = (matchId, playerId) => send('DELETE', '/matches.php', { match_id: matchId, player_id: playerId });
export const updatePlayerStats = (statsData) => send('PUT', '/matches.php', { type: 'update_stats', ...statsData });
export const getUpcomingMatches = (userId) => get(`/matches.php?upcoming_for_user_id=${q(userId)}`);
export const checkAvailability = (pitchId, date) =>
    get(`/matches.php?check_availability=true&pitch_id=${q(pitchId)}&date=${q(date)}`);

// Pitches
// Filters: { q, surface, indoor, max_price, lat, lng, radius_km, sort, page, limit }
export const getPitches = (filters) => get(`/pitches.php${qs(filters)}`);
export const getPitchDetails = (pitchId) => get(`/pitches.php?id=${q(pitchId)}`);
export const getRecentPitches = (limit = 5) => get(`/pitches.php?recent=true&limit=${q(limit)}`);
export const createPitch = (pitchData) => send('POST', '/pitches.php', pitchData);
export const updatePitch = (pitchId, pitchData) => send('PUT', '/pitches.php', { id: pitchId, ...pitchData });
export const updatePitchStatus = (pitchId, status) => send('PUT', '/pitches.php', { id: pitchId, status });

// Notifications
export const getNotifications = (userId) => get(`/notifications.php?user_id=${q(userId)}`);
export const markNotificationRead = (id) => send('PATCH', '/notifications.php', { id });

// Admin
export const getSuspiciousUsers = () => get('/admin/suspicious.php');
export const getUserSuspiciousActivity = (userId) => get(`/admin/suspicious.php?user_id=${q(userId)}`);

// Reviews
export const getPitchReviews = (pitchId) => get(`/reviews.php?pitch_id=${q(pitchId)}`);
export const submitReview = (reviewData) => send('POST', '/reviews.php', reviewData);

// Invitations
export const getInvitations = (userId) => get(`/invitations.php?user_id=${q(userId)}`);
export const getMatchInvitations = (matchId) => get(`/invitations.php?match_id=${q(matchId)}`);
export const sendInvitation = (invitationData) => send('POST', '/invitations.php', invitationData);
export const respondToInvitation = (invitationId, status) => send('PATCH', '/invitations.php', { id: invitationId, status });

// Friends
export const getFriends = () => get('/friends.php');
export const getPendingFriends = () => get('/friends.php?pending=true');
export const sendFriendRequest = (friendId) => send('POST', '/friends.php', { friend_id: friendId });
export const acceptFriendRequest = (friendId) => send('PATCH', '/friends.php', { friend_id: friendId, action: 'accept' });
export const declineFriendRequest = (friendId) => send('PATCH', '/friends.php', { friend_id: friendId, action: 'decline' });

// App config (pricing rule from the server)
export const getConfig = () => get('/config.php');

// Waitlist
export const joinWaitlist = (matchId) => send('PATCH', '/matches.php', { match_id: matchId, waitlist: true });
export const leaveWaitlist = (matchId, playerId) => send('DELETE', '/matches.php', { match_id: matchId, player_id: playerId, waitlist: true });
export const cancelMatch = (matchId) => send('PUT', '/matches.php', { id: matchId, status: 'cancelled' });
export const getRecentCompleted = (userId) => get(`/matches.php?recent_for_user_id=${q(userId)}`);

// Chat
export const getMessages = (matchId, afterId = 0) => get(`/messages.php${qs({ match_id: matchId, after_id: afterId })}`);
export const sendMessage = (matchId, body) => send('POST', '/messages.php', { match_id: matchId, body });

// Recurring games
export const getSeries = () => get('/series.php');
export const createSeries = (data) => send('POST', '/series.php', data);
export const stopSeries = (id) => send('DELETE', `/series.php${qs({ id })}`, {});

// Owner tools
export const getEarnings = () => get('/earnings.php');
export const getBlocks = (pitchId) => get(`/blocks.php${qs({ pitch_id: pitchId })}`);
export const createBlock = (data) => send('POST', '/blocks.php', data);
export const deleteBlock = (id) => send('DELETE', `/blocks.php${qs({ id })}`, {});
export const getPitchImages = (pitchId) => get(`/pitch_images.php${qs({ pitch_id: pitchId })}`);
export const uploadPitchImage = (pitchId, dataUrl) => send('POST', '/pitch_images.php', { pitch_id: pitchId, image_base64: dataUrl });
export const deletePitchImage = (id) => send('DELETE', `/pitch_images.php${qs({ id })}`, {});

// Ratings & attendance
export const getMyRatings = (matchId) => get(`/ratings.php${qs({ match_id: matchId })}`);
export const ratePlayers = (matchId, ratings) => send('POST', '/ratings.php', { match_id: matchId, ratings });
export const markAttendance = (matchId, playerId, noShow) => send('PUT', '/ratings.php', { match_id: matchId, player_id: playerId, no_show: noShow });
export const getReputation = (userId) => get(`/ratings.php${qs({ user_id: userId })}`);

// Preferences
export const saveLanguage = (language) => send('PUT', '/users.php', { language });

// Public link to a game (share page served by the API host).
export const shareUrlForMatch = (matchId) => `${API_URL.replace(/\/api\/v1\/?$/, '')}/share/match.php?id=${q(matchId)}`;
