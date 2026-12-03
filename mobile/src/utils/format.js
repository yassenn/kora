// Formatting + pricing helpers shared by every screen. Dates follow the app language.
import { getLocale, getLanguage } from '../i18n/locale';

const LOCALE = 'es-ES'; // prices always use the euro format people in Spain expect

export const formatPrice = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(n);
};

const toDate = (value) => {
    if (value instanceof Date) return value;
    if (typeof value === 'string') return new Date(value.replace(' ', 'T'));
    return new Date(value);
};

export const formatDay = (value) =>
    toDate(value).toLocaleDateString(getLocale(), { weekday: 'short', day: 'numeric', month: 'short' });

export const formatTime = (value) =>
    toDate(value).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });

export const formatDateTime = (value) => `${formatDay(value)} · ${formatTime(value)}`;

export const relativeDay = (value) => {
    const d = toDate(value);
    const today = new Date();
    const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((startOf(d) - startOf(today)) / 86400000);
    const words = { en: ['Today', 'Tomorrow'], es: ['Hoy', 'Mañana'], ca: ['Avui', 'Demà'] }[getLanguage()] || ['Today', 'Tomorrow'];
    if (diff === 0) return words[0];
    if (diff === 1) return words[1];
    return formatDay(d);
};

export const toLocalDateString = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

// "7v7" -> 14 players
export const playersForSize = (size) => {
    const n = parseInt(String(size || '').split('v')[0], 10);
    return Number.isFinite(n) ? n * 2 : 10;
};

// Business rule: platform fee is 10% of the booking, never less than 5 €.
export const PLATFORM_FEE_RATE = 0.10;
export const PLATFORM_FEE_MIN = 5;

// Fee rule can be refreshed from the server (/config.php) so the app never drifts from the backend.
let feeRule = { rate: PLATFORM_FEE_RATE, min: PLATFORM_FEE_MIN };
export const setFeeRule = (rate, min) => {
    if (Number.isFinite(Number(rate)) && Number.isFinite(Number(min))) feeRule = { rate: Number(rate), min: Number(min) };
};

const round2 = (n) => Math.round(n * 100) / 100;

// Preview of what the server will charge. `minPlayers` (optional) is the organiser's minimum —
// the share is split over that number, like the backend does.
export const computeBooking = (pricePerHour, durationMinutes, matchSize, minPlayers) => {
    const hourly = Number(pricePerHour) || 0;
    const minutes = Number(durationMinutes) || 60;
    const pitchCost = round2(hourly * (minutes / 60));
    const fee = pitchCost > 0 ? round2(Math.max(feeRule.min, pitchCost * feeRule.rate)) : 0;
    const total = round2(pitchCost + fee);
    const players = Number(minPlayers) > 0 ? Number(minPlayers) : playersForSize(matchSize);
    return {
        pitchCost,
        fee,
        total,
        players,
        perPlayer: players > 0 ? Math.ceil((total / players) * 100) / 100 : total,
    };
};

export const initials = (name = '') =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join('') || '?';

export const capitalize = (s = '') => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_SHORT = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };

// "Monday, Tuesday | 08:00 - 22:00" -> "Mon–Tue · 08:00–22:00"; free text is passed through.
export const formatHours = (raw) => {
    if (!raw) return null;
    const [daysPart, timePart] = String(raw).split('|').map((s) => s.trim());
    if (!timePart) return String(raw).replace(/\s*-\s*/g, '–');
    const days = daysPart.split(',').map((d) => d.trim()).filter((d) => DAY_SHORT[d]);
    const idx = days.map((d) => DAY_ORDER.indexOf(d)).sort((a, b) => a - b);
    let label;
    if (idx.length === 7) label = 'Every day';
    else if (idx.length > 2 && idx[idx.length - 1] - idx[0] === idx.length - 1) label = `${DAY_SHORT[DAY_ORDER[idx[0]]]}–${DAY_SHORT[DAY_ORDER[idx[idx.length - 1]]]}`;
    else label = idx.map((i) => DAY_SHORT[DAY_ORDER[i]]).join(', ');
    return `${label} · ${timePart.replace(/\s*-\s*/g, '–')}`;
};

// Same format the backend validates: "Monday, Tuesday | 08:00 - 22:00". Returns null if unstructured.
export const parseOpeningHours = (raw) => {
    if (!raw || !String(raw).includes('|')) return null;
    const [daysPart, timePart] = String(raw).split('|').map((x) => x.trim());
    const days = daysPart.split(',').map((d) => d.trim()).filter((d) => DAY_SHORT[d]);
    const m = /^([01]\d|2[0-4]):([0-5]\d)\s*-\s*([01]\d|2[0-4]):([0-5]\d)$/.exec(timePart || '');
    if (!days.length || !m) return null;
    const openMin = Number(m[1]) * 60 + Number(m[2]);
    const closeMin = Number(m[3]) * 60 + Number(m[4]);
    return openMin < closeMin ? { days, openMin, closeMin } : null;
};

export const timeAgo = (value) => {
    const d = typeof value === 'string' ? new Date(value.replace(' ', 'T')) : new Date(value);
    const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
    if (s < 60) return 'Just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
    return d.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
};
