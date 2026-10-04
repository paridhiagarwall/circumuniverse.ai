import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { useLang } from '../lib/i18n';

// Terms of Service / Privacy Policy (issue #97). The text is owner-supplied
// in Business Settings; nothing is invented here. Blank means unpublished.
export default function LegalPage({ doc }) {
  const { t } = useLang();
  const [text, setText] = useState(undefined);
  const title = doc === 'terms' ? 'Terms of Service' : 'Privacy Policy';

  useEffect(() => {
    apiFetch(`/settings/legal/${doc}`).then((d) => setText(d.text)).catch(() => setText(''));
  }, [doc]);

  return (
    <div className="py-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-4">{title}</h1>
      {text === undefined ? (
        <p className="text-slate-500">{t('Loading...')}</p>
      ) : text ? (
        <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{text}</div>
      ) : (
        <p className="text-slate-500">{t('This document has not been published yet.')}</p>
      )}
    </div>
  );
}
