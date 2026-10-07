import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../lib/i18n';
import { apiFetch } from '../lib/api';

const BANNER_HEIGHT = '36px';

// Plan state for the business team only. Shows nothing for a healthy paid
// plan, for customers, and for logged-out visitors.
export default function PlanBanner() {
  const { t } = useLang();
  const { user } = useAuth();
  const workspaceId = user?.workspace?.id;
  const isStaff = !!user?.workspace && user.role !== 'customer';
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!isStaff) { setInfo(null); return undefined; }
    let cancelled = false;
    apiFetch('/workspaces/current').then((d) => { if (!cancelled) setInfo(d); }).catch(() => { if (!cancelled) setInfo(null); });
    return () => { cancelled = true; };
  }, [isStaff, workspaceId]);

  const sub = info?.subscription;
  let message = '';
  let tone = 'bg-amber-50 text-amber-900 border-amber-200';
  if (sub?.state === 'trial' && sub.trialEndsAt) {
    const days = Math.max(0, Math.ceil((new Date(sub.trialEndsAt) - Date.now()) / 86400000));
    message = t('Free trial: {n} days left', { n: days });
  } else if (sub?.state === 'grace') {
    message = t('Your plan has ended. Renew soon to keep all features.');
  } else if (sub?.state === 'restricted') {
    message = t('Your plan has ended. Some features are limited.');
    tone = 'bg-orange-50 text-orange-900 border-orange-200';
  } else if (sub?.state === 'suspended') {
    message = t('This workspace is suspended. Contact support.');
    tone = 'bg-red-50 text-red-800 border-red-200';
  }

  useEffect(() => {
    document.documentElement.style.setProperty('--plan-banner-height', message ? BANNER_HEIGHT : '0px');
    return () => document.documentElement.style.removeProperty('--plan-banner-height');
  }, [message]);

  if (!message) return null;
  return (
    <div
      role="status"
      style={{ top: 'var(--topbar-height)', height: BANNER_HEIGHT }}
      className={`fixed left-0 right-0 z-40 flex items-center justify-center px-4 text-xs font-semibold border-b ${tone}`}
    >
      {message}
    </div>
  );
}
