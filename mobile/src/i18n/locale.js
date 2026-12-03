// Current UI language, kept outside React so plain helpers (utils/format.js) can use it
// without pulling in storage or native modules.
const LOCALES = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' };

const detect = () => {
    try {
        const code = (Intl.DateTimeFormat().resolvedOptions().locale || 'en').slice(0, 2).toLowerCase();
        return LOCALES[code] ? code : 'en';
    } catch {
        return 'en';
    }
};

let current = detect();
export const getLanguage = () => current;
export const setCurrentLanguage = (code) => {
    if (LOCALES[code]) current = code;
};
export const getLocale = () => LOCALES[current] || 'en-GB';
