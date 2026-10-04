import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DICTIONARIES, STORAGE_KEY, LANGUAGES, getStoredLang, interpolate, pickField, translate } from './i18nCore';

// Re-exported so callers only need one import path.
export { LANGUAGES, getStoredLang, translate, pickField };

const LangContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (text, vars) => interpolate(text, vars),
  tf: (item, field) => pickField('en', item, field),
});

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(getStoredLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next) => {
    if (!DICTIONARIES[next]) return;
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode / blocked storage: the choice just lasts for this visit.
    }
  }, []);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (text, vars) => translate(lang, text, vars),
      tf: (item, field) => pickField(lang, item, field),
    }),
    [lang, setLang],
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useLang = () => useContext(LangContext);
