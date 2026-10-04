import { useLang, LANGUAGES } from '../../lib/i18n';

// Two-state switch (English / हिन्दी). Shows the language you will switch TO,
// the same convention most bilingual Indian apps use.
export default function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useLang();
  const next = LANGUAGES.find((l) => l.code !== lang);
  return (
    <button
      type="button"
      onClick={() => setLang(next.code)}
      className={`h-9 px-3 rounded-full border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors ${className}`}
      title={t('Language')}
      aria-label={`${t('Language')}: ${next.label}`}
      lang={next.code}
    >
      {next.label}
    </button>
  );
}
