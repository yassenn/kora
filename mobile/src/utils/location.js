// Current position, when the platform offers one.
// Web: the browser Geolocation API. Native: uses navigator.geolocation only if a geolocation
// package has installed it (e.g. @react-native-community/geolocation) — otherwise resolves null
// and screens hide "Near me".
export const canLocate = () => typeof navigator !== 'undefined' && !!navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function';

export const getPosition = () =>
    new Promise((resolve) => {
        if (!canLocate()) return resolve(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) }),
            () => resolve(null),
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
        );
    });
