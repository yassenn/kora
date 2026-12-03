import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import secureStorage from '../services/secureStorage';
import STRINGS from './strings';
import { getLanguage, setCurrentLanguage } from './locale';


export { getLanguage, getLocale } from './locale';

export const LANGUAGES = [
    { code: 'ca', label: 'Català' },
    { code: 'es', label: 'Español' },
    { code: 'en', label: 'English' },
];

export const t = (key, vars) => {
    const lang = getLanguage();
    const raw = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
};

const I18nContext = createContext({ language: getLanguage(), setLanguage: () => {}, t });

export const I18nProvider = ({ children }) => {
    const [language, setLang] = useState(getLanguage());

    useEffect(() => {
        secureStorage
            .getItem('language')
            .then((saved) => {
                if (saved && STRINGS[saved] && saved !== getLanguage()) {
                    setCurrentLanguage(saved);
                    setLang(saved);
                }
            })
            .catch(() => {});
    }, []);

    const setLanguage = useCallback((code) => {
        if (!STRINGS[code]) return;
        setCurrentLanguage(code);
        setLang(code);
        secureStorage.setItem('language', code).catch(() => {});
    }, []);

    return <I18nContext.Provider value={{ language, setLanguage, t }}>{children}</I18nContext.Provider>;
};

// Components that call useI18n() re-render when the language changes.
export const useI18n = () => useContext(I18nContext);
