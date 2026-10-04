import { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { getPushState, enablePush, disablePush } from '../lib/push';
import { useLang } from '../lib/i18n';

// Rendered inside Account Settings > Notifications. Shows nothing at all when
// push is unavailable (unsupported browser, dev build, or keys not configured).
export default function BrowserNotificationsRow() {
  const { t } = useLang();
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPushState().then(setState).catch(() => setState(null));
  }, []);

  if (!state) return null;
  const on = Boolean(state.subscription);

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      if (on) {
        await disablePush(state.subscription);
        setState({ ...state, subscription: null });
      } else {
        setState({ ...state, subscription: await enablePush(state) });
      }
    } catch (err) {
      setError(err.message || 'Could not change this setting.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-color)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Bell size={18} color="var(--text-muted)" />
          <span style={{ fontWeight: '500', fontSize: '0.95rem' }}>{t('Browser notifications')}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t('Browser notifications')}
          disabled={busy}
          onClick={toggle}
          style={{
            width: '44px', height: '24px', borderRadius: '999px', border: 'none', position: 'relative', padding: 0,
            backgroundColor: on ? 'var(--primary-color)' : '#d1d5db', cursor: busy ? 'wait' : 'pointer', flexShrink: 0,
          }}
        >
          <span style={{ position: 'absolute', top: '3px', left: on ? '23px' : '3px', width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white', transition: 'left 0.2s' }} />
        </button>
      </div>
      {error && <p style={{ color: '#dc2626', fontSize: '0.8rem', margin: '8px 0 0' }} role="alert">{error}</p>}
    </div>
  );
}
