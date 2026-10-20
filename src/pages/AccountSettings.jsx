import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Country, State, City } from 'country-state-city';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, openAttachment } from '../lib/api';
import { THEMES, getStoredTheme, applyTheme } from '../lib/themes';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { User, Lock, Bell, ChevronRight, Eye, EyeOff, CheckCircle2, ClipboardList, Paperclip, Download, X as XIcon, Smartphone, ShieldCheck, Palette, Check } from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatIST, getISTDateString } from '../lib/dateFormat';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import DeleteAccountDialog from '../components/DeleteAccountDialog';
import BrowserNotificationsRow from '../components/BrowserNotificationsRow';
import { loadPublicSettings } from '../lib/publicSettings';
import PasswordStrengthMeter from '../components/ui/PasswordStrengthMeter';
import { useLang } from '../lib/i18n';

const THEME_GROUPS = [...new Set(THEMES.map((t) => t.group || 'Professional'))];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mirrors the shape of Checkout.jsx's makeValidators — same rules, same
// country-aware PIN code check, kept separate because this form has no
// mobile/address-line/gst fields to validate.
function makeProfileValidators(countryIso) {
  return {
    name: v => {
      const t = (v || '').trim();
      if (!t) return 'Name is required';
      if (t.length < 2) return 'Min 2 characters required';
      if (t.length > 100) return 'Max 100 characters allowed';
      return '';
    },
    email: v => {
      const t = (v || '').trim();
      if (!t) return 'Email is required';
      return EMAIL_REGEX.test(t) ? '' : 'Enter a valid email address';
    },
    country: v => !v ? 'Please select your country' : '',
    stateCode: v => !v ? 'Please select your state' : '',
    city: v => !v ? 'Please select your city' : '',
    pincode: v => {
      const d = (v || '').replace(/\D/g, '');
      if (!d) return 'PIN code is required';
      if (countryIso === 'IN' && d.length !== 6) return 'PIN code must be 6 digits';
      if (d.length < 4) return 'Must be at least 4 digits';
      return '';
    },
    // Optional field — empty passes. Same 15-char GSTIN pattern Checkout
    // validates against, so a GSTIN saved here (and auto-filled at checkout)
    // can't reach checkout already malformed.
    gstNumber: v => {
      if (!v) return '';
      const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
      if (v.length < 15) return `${15 - v.length} more characters needed`;
      if (!gstRegex.test(v.toUpperCase())) return 'Invalid GST format (e.g. 27AAPFU0939F1ZV)';
      return '';
    },
  };
}

// Keep in sync with BUSINESS_TYPES in backend/utils/profileFields.js (Circumly
// onboarding saves one of these values).
const BUSINESS_TYPES = ['Garage / Workshop', 'Dealer / Retailer', 'Fleet / Transport', 'Manufacturer', 'Distributor / Wholesaler', 'Other'];

function Select({ label, value, onChange, onBlur, options, placeholder, error, touched, required, disabled, note }) {
  const isError = touched && error;
  return (
    <div style={{ marginBottom: '16px' }}>
      {label && (
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: 'var(--text-main)', fontSize: '0.9rem' }}>
          {label} {required && <span style={{ color: 'var(--danger-color)' }}>*</span>}
          {note && <span style={{ marginLeft: '6px', fontWeight: '500', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{note}</span>}
        </label>
      )}
      <select
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        style={{
          width: '100%', padding: '12px 16px', borderRadius: 'var(--radius-md)',
          border: isError ? '1px solid var(--danger-color)' : '1px solid var(--border-color)',
          fontSize: '1rem', backgroundColor: disabled ? 'var(--border-subtle, #f3f4f6)' : 'var(--surface-color)',
          color: disabled ? 'var(--text-muted)' : undefined, cursor: disabled ? 'not-allowed' : 'pointer', outline: 'none',
        }}
      >
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {isError && <div style={{ marginTop: '4px', fontSize: '0.8rem', fontWeight: '500', color: 'var(--danger-color)' }}>{error}</div>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', marginBottom: '16px', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-color)', backgroundColor: '#f9fafb' }}>
        <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>{title}</h3>
      </div>
      <div style={{ padding: '4px 0' }}>{children}</div>
    </div>
  );
}

function RowItem({ icon: Icon, label, value, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '14px 20px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'transparent',
        cursor: onClick ? 'pointer' : 'default', textAlign: 'left'
      }}
      onMouseOver={e => { if (onClick) e.currentTarget.style.backgroundColor = '#f9fafb'; }}
      onMouseOut={e => e.currentTarget.style.backgroundColor = 'transparent'}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {Icon && <Icon size={18} color={danger ? '#dc2626' : 'var(--text-muted)'} />}
        <span style={{ fontWeight: '500', fontSize: '0.95rem', color: danger ? '#dc2626' : 'var(--text-main)' }}>{label}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {value && <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{value}</span>}
        {onClick && <ChevronRight size={16} color="var(--text-muted)" />}
      </div>
    </button>
  );
}

function EyeToggle({ shown, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={shown}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', color: 'var(--text-muted)', background: 'transparent' }}
    >
      {shown ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <div
      onClick={() => onChange(!checked)}
      style={{
        width: '44px', height: '24px', borderRadius: '999px',
        backgroundColor: checked ? 'var(--primary-color)' : '#d1d5db',
        position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0
      }}
    >
      <div style={{
        position: 'absolute', top: '3px', left: checked ? '23px' : '3px',
        width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white',
        boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s'
      }} />
    </div>
  );
}

// Good-enough "Browser on OS" label from a raw User-Agent string without
// pulling in a parsing library — order matters (Edge/Chrome UAs also match
// "Safari", so more specific tokens must be checked first).
function describeUserAgent(ua) {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'Unknown OS';
  return `${browser} on ${os}`;
}

const thStyle = {
  textAlign: 'left', padding: '10px 16px', fontSize: '0.75rem', fontWeight: '700',
  textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', whiteSpace: 'nowrap'
};
const tdStyle = { padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-main)', verticalAlign: 'top' };

// CRM-style read-only history of submitted custom requirements: a filterable,
// exportable table. `items` is already flattened + sorted newest-first by the
// caller (one row per custom OrderItem, across every order the user has placed).
function RequirementsSection({ items, loading }) {
  const { t } = useLang();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  // IST calendar date, not the browser's local/UTC date — this app is
  // India-only, so "today" always means today in IST regardless of the
  // viewer's own system timezone. Using the browser's local date (or UTC)
  // here would be off by a full day during the ~5.5hr window right after
  // IST midnight, since IST is UTC+5:30 with no daylight-saving shift.
  const todayStr = getISTDateString();
  // The native `max` attribute stops the calendar picker offering future dates,
  // but some browsers still let a future date through if typed directly —
  // clamp on change too so the filter itself never ends up in the future.
  const clampToToday = (v) => (v && v > todayStr ? todayStr : v);

  const filtered = items.filter(item => {
    // Comparing IST calendar-date strings directly (yyyy-mm-dd sorts
    // correctly as a string) rather than Date objects, so the filter
    // boundaries are unambiguously "that day in IST" for every item,
    // regardless of what timezone produced item.orderDate or what timezone
    // the viewer's browser is in.
    const itemDateStr = getISTDateString(item.orderDate);
    if (fromDate && itemDateStr < fromDate) return false;
    if (toDate && itemDateStr > toDate) return false;
    return true;
  });

  const hasFilter = Boolean(fromDate || toDate);

  // Excel can't fetch a remote image into a cell on its own, and embedding the
  // binary would mean downloading every attachment just to build the file — a
  // clickable hyperlink (absolute, so it still resolves outside this session)
  // is the simple, reliable way to make the attachment "viewable" from the sheet.
  const handleExport = () => {
    const rows = filtered.map(item => ({
      Date: formatIST(item.orderDate),
      Requirement: item.nameEn || item.name || '',
      Quantity: item.qty,
      Attachment: item.attachmentUrl ? 'View attachment' : ''
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    filtered.forEach((item, idx) => {
      if (!item.attachmentUrl) return;
      const cellRef = XLSX.utils.encode_cell({ r: idx + 1, c: 3 });
      // Not the storage URL itself: it stops working if the bucket is private
      // (issue #141). The app page lists the attachment and opens a fresh link.
      const absoluteUrl = new URL('/account?section=requirements', window.location.origin).href;
      if (ws[cellRef]) {
        ws[cellRef].l = { Target: absoluteUrl, Tooltip: 'Open attachment' };
      }
    });
    ws['!cols'] = [{ wch: 14 }, { wch: 34 }, { wch: 10 }, { wch: 18 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Requirements');
    XLSX.writeFile(wb, `submitted-requirements-${getISTDateString()}.xlsx`);
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px', marginBottom: '4px' }}>
        <div style={{ minWidth: '160px' }}>
          <Input type="date" label={t('From')} value={fromDate} max={todayStr} onChange={e => setFromDate(clampToToday(e.target.value))} />
        </div>
        <div style={{ minWidth: '160px' }}>
          <Input type="date" label={t('To')} value={toDate} max={todayStr} onChange={e => setToDate(clampToToday(e.target.value))} />
        </div>
        {hasFilter && (
          <button
            onClick={() => { setFromDate(''); setToDate(''); }}
            style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '16px', fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}
          >
            <XIcon size={14} /> {t('Clear')}
          </button>
        )}
        <button
          onClick={handleExport}
          disabled={filtered.length === 0}
          style={{
            marginLeft: 'auto', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px',
            padding: '10px 16px', borderRadius: 'var(--radius-md)', fontWeight: '700', fontSize: '0.85rem',
            backgroundColor: filtered.length === 0 ? 'var(--border-subtle, #f3f4f6)' : 'var(--primary-color)',
            color: filtered.length === 0 ? 'var(--text-muted)' : 'white',
            cursor: filtered.length === 0 ? 'not-allowed' : 'pointer'
          }}
        >
          <Download size={16} /> {t('Export to Excel')}
        </button>
      </div>

      {loading ? (
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px 0' }}>
          {t('Loading...')}
        </p>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 20px', backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
          <ClipboardList size={40} color="var(--text-light)" style={{ marginBottom: '12px' }} />
          <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: '500' }}>
            {items.length === 0
              ? (t("You haven't submitted any custom requirements yet."))
              : (t('No requirements in this date range.'))}
          </p>
        </div>
      ) : (
        <div style={{ overflowX: 'auto', backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb', borderBottom: '1px solid var(--border-color)' }}>
                <th style={thStyle}>{t('Date')}</th>
                <th style={thStyle}>{t('Requirement')}</th>
                <th style={thStyle}>{t('Qty')}</th>
                <th style={thStyle}>{t('Attachment')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr key={item.id || idx} style={{ borderBottom: idx !== filtered.length - 1 ? '1px solid var(--border-color)' : 'none' }}>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                    {formatIST(item.orderDate)}
                  </td>
                  <td style={{ ...tdStyle, fontWeight: '700' }}>{item.nameEn || item.name}</td>
                  <td style={tdStyle}>{item.qty}</td>
                  <td style={tdStyle}>
                    {item.attachmentUrl ? (
                      <a
                        href={item.attachmentUrl}
                        onClick={(e) => { e.preventDefault(); openAttachment(item.attachmentUrl); }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '700', color: 'var(--primary-color)', whiteSpace: 'nowrap', cursor: 'pointer' }}
                      >
                        <Paperclip size={12} /> {t('View')}
                      </a>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function AccountSettings() {
  const { t } = useLang();
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  // Which sub-section is open lives in the URL (?section=...), not plain
  // component state — a hard refresh loses in-memory state (and React
  // Router's own location.state) but keeps the URL, so this is what makes
  // "still on Edit Profile / Change Password / My Submitted Requirements
  // after a refresh" actually work instead of silently dropping back to the
  // main settings list.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('section');
  const [theme, setTheme] = useState(getStoredTheme);
  const setActiveSection = (section) => {
    setSearchParams(section ? { section } : {}, { replace: true });
  };
  const [showPw, setShowPw] = useState({ current: false, newPw: false, confirm: false });
  const [saved, setSaved] = useState(false);

  const [profile, setProfile] = useState({
    name: '', mobile: '', businessName: '', businessType: '', email: '', gstNumber: '', addressLine: '',
    village: '', district: '', country: 'IN', stateCode: '', city: '', pincode: ''
  });
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [pincodeStatus, setPincodeStatus] = useState({ loading: false, message: '' });

  // Profile values as last copied from `user`, so a later change to `user` (for
  // example Circumly saving a detail from the chat widget) only replaces the
  // fields the customer has not touched. Without this, the whole form reset to
  // the server copy and any unsaved typing was lost.
  const syncedProfile = useRef(null);

  useEffect(() => {
    if (user) {
      const fromUser = {
        name: user.name || '',
        mobile: user.phone || '',
        businessName: user.companyName || '',
        businessType: user.businessType || '',
        email: user.email || '',
        gstNumber: user.gstNumber || '',
        addressLine: user.address?.addressLine || '',
        village: user.address?.village || '',
        district: user.address?.district || '',
        country: user.address?.country || user.phoneCountry || 'IN',
        stateCode: user.address?.stateCode || '',
        city: user.address?.city || '',
        pincode: user.address?.pincode || ''
      };
      const lastSynced = syncedProfile.current;
      syncedProfile.current = fromUser;
      setProfile(p => {
        if (!lastSynced) return { ...p, ...fromUser };
        const next = { ...p };
        Object.keys(fromUser).forEach(k => {
          // Untouched since the last sync -> take the newer server value.
          if (p[k] === lastSynced[k]) next[k] = fromUser[k];
        });
        return next;
      });
      // Was frontend-only local state with no backend persistence at all —
      // every toggle silently reset to these defaults on next login/reload.
      // Fall back to the same defaults for a user who never saved a
      // preference yet (existing accounts, notificationPrefs still null).
      setNotifications(n => ({
        orderUpdates: user.notificationPrefs?.orderUpdates ?? true,
        paymentAlerts: user.notificationPrefs?.paymentAlerts ?? true,
        smsAlerts: user.notificationPrefs?.smsAlerts ?? true
      }));
    }
  }, [user]);

  const validators = makeProfileValidators(profile.country);
  const allCountries = Country.getAllCountries();
  const stateOptions = State.getStatesOfCountry(profile.country).map(s => ({ value: s.isoCode, label: s.name }));
  const cityOptions = profile.stateCode
    ? City.getCitiesOfState(profile.country, profile.stateCode).map(c => ({ value: c.name, label: c.name }))
    : [];

  const setField = (field, val) => {
    setProfile(p => ({ ...p, [field]: val }));
    if (touched[field] && validators[field]) {
      setErrors(p => ({ ...p, [field]: validators[field](val) }));
    }
  };

  const blurField = (field) => {
    setTouched(p => ({ ...p, [field]: true }));
    setErrors(p => ({ ...p, [field]: validators[field] ? validators[field](profile[field]) : '' }));
  };

  // Auto-fills district + state from a 6-digit Indian PIN using the free
  // India Post lookup, and also pre-selects City when the district/post-office
  // name matches an entry in country-state-city's list for that state (e.g.
  // "Bhilwara" is both the district and a valid city) — otherwise city is
  // left for the user to pick. State/city names are matched case-insensitively
  // since India Post's casing doesn't always match country-state-city's.
  const lookupPincode = async (digits) => {
    setPincodeStatus({ loading: true, message: '' });
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${digits}`);
      const data = await res.json();
      const po = data?.[0]?.PostOffice?.[0];
      if (data?.[0]?.Status !== 'Success' || !po) {
        setPincodeStatus({ loading: false, message: "Couldn't find this PIN code — fill district/state manually." });
        return;
      }
      const matchedState = State.getStatesOfCountry('IN').find(s => s.name.toLowerCase() === po.State.toLowerCase());
      // Match City against District only — a PIN's PostOffice.Name/Block is
      // whichever small locality happens to be first in the API's list (e.g.
      // "Asind", a village), not the actual city. District is stable per PIN
      // and, for most Indian PINs, is also the nearest town/city.
      let matchedCity = '';
      if (matchedState && po.District) {
        const cities = City.getCitiesOfState('IN', matchedState.isoCode);
        const found = cities.find(c => c.name.toLowerCase() === po.District.toLowerCase());
        matchedCity = found ? found.name : '';
      }
      setProfile(p => ({
        ...p,
        country: 'IN',
        district: po.District || p.district,
        stateCode: matchedState ? matchedState.isoCode : p.stateCode,
        city: matchedCity
      }));
      setErrors(p => ({ ...p, country: '', stateCode: matchedState ? '' : p.stateCode, city: matchedCity ? '' : p.city }));
      setPincodeStatus({
        loading: false,
        message: matchedCity
          ? ('District, state & city auto-filled.')
          : ('District & state auto-filled — please pick your city.')
      });
    } catch {
      setPincodeStatus({ loading: false, message: 'Auto-fill failed — fill manually.' });
    }
  };

  const [passwords, setPasswords] = useState({ current: '', newPw: '', confirm: '' });
  const [notifications, setNotifications] = useState({ orderUpdates: true, paymentAlerts: true, smsAlerts: true });
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  // Self-service deletion exists only once the owner sets a retention period.
  const [accountDeletion, setAccountDeletion] = useState({ enabled: false, orderRecordYears: null });
  useEffect(() => {
    loadPublicSettings().then((s) => { if (s?.accountDeletion) setAccountDeletion(s.accountDeletion); });
  }, []);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  // Read-only history of every custom requirement ever submitted (i.e. actually part
  // of a placed order — not whatever's still sitting unsubmitted in the cart),
  // flattened out of every order's items. Fetched lazily, only once this section
  // is opened.
  const [reqItems, setReqItems] = useState([]);
  const [reqLoading, setReqLoading] = useState(true);

  useEffect(() => {
    if (activeSection !== 'requirements') return;
    let cancelled = false;
    setReqLoading(true);
    apiFetch('/orders')
      .then(orders => {
        if (cancelled) return;
        const flattened = orders
          .flatMap(order => (order.items || [])
            .filter(i => i.type === 'custom')
            .map(i => ({ ...i, orderDate: order.createdAt, orderStatus: order.paymentStatus, orderStatusHi: order.paymentStatusHi }))
          )
          .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));
        setReqItems(flattened);
      })
      .catch(() => { if (!cancelled) setReqItems([]); })
      .finally(() => { if (!cancelled) setReqLoading(false); });
    return () => { cancelled = true; };
  }, [activeSection]);

  // Active device sessions — see backend Session model. Fetched lazily, same
  // pattern as reqItems above, refetched after any revoke so the list stays
  // accurate without a full page reload.
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingSessionId, setRevokingSessionId] = useState(null);
  const [revokeConfirmSessionId, setRevokeConfirmSessionId] = useState(null);

  const fetchSessions = () => {
    setSessionsLoading(true);
    return apiFetch('/auth/sessions')
      .then(setSessions)
      .catch(() => setSessions([]))
      .finally(() => setSessionsLoading(false));
  };

  useEffect(() => {
    if (activeSection !== 'sessions') return;
    fetchSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  const handleRevokeSession = async (sessionId) => {
    setRevokingSessionId(sessionId);
    try {
      await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      await fetchSessions();
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleSaveProfile = async () => {
    const fields = ['name', 'email', 'country', 'stateCode', 'city', 'pincode', 'gstNumber'];
    const newTouched = {}, newErrors = {};
    fields.forEach(f => {
      newTouched[f] = true;
      newErrors[f] = validators[f] ? validators[f](profile[f]) : '';
    });
    setTouched(p => ({ ...p, ...newTouched }));
    setErrors(p => ({ ...p, ...newErrors }));
    if (fields.some(f => newErrors[f])) return;

    try {
      const res = await apiFetch('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profile.name.trim(),
          companyName: profile.businessName,
          businessType: profile.businessType,
          email: profile.email,
          gstNumber: profile.gstNumber,
          address: {
            addressLine: profile.addressLine,
            village: profile.village,
            district: profile.district,
            country: profile.country,
            stateCode: profile.stateCode,
            city: profile.city,
            pincode: profile.pincode
          }
        })
      });
      if (updateUser) updateUser(res);
      setSaved(true);
      setTimeout(() => { setSaved(false); setActiveSection(null); }, 1500);
    } catch (err) {
      console.error(err);
      alert('Failed to save profile');
    }
  };

  // Auto-saves on toggle, no separate "Save" button — same immediate-persist
  // UX as any other settings toggle. Updates local state right away
  // (optimistic) and reverts it if the save fails, so the switch never shows
  // "on" when it silently didn't persist.
  const handleToggleNotification = async (key, value) => {
    const next = { ...notifications, [key]: value };
    setNotifications(next);
    try {
      const res = await apiFetch('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ notificationPrefs: next })
      });
      if (updateUser) updateUser(res);
    } catch (err) {
      console.error(err);
      setNotifications(notifications);
      alert('Failed to save notification setting.');
    }
  };

  const handleChangePw = async (e) => {
    e.preventDefault();
    if (passwords.newPw !== passwords.confirm) {
      alert('Passwords do not match');
      return;
    }
    if (!isStrongPassword(passwords.newPw)) {
      alert(PASSWORD_POLICY_MESSAGE);
      return;
    }
    try {
      await apiFetch('/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword: passwords.current, newPassword: passwords.newPw })
      });
      setSaved(true);
      setTimeout(() => { setSaved(false); setActiveSection(null); setPasswords({ current: '', newPw: '', confirm: '' }); }, 1500);
    } catch (err) {
      alert(err.message || ('Failed to change password'));
    }
  };

  if (saved) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', textAlign: 'center' }}>
        <CheckCircle2 size={64} color="#16a34a" style={{ marginBottom: '16px' }} />
        <h2>{t('Saved!')}</h2>
      </div>
    );
  }

  // Expanded sections
  if (activeSection === 'profile') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {t('Back')}</button>
          <h2>{t('Edit Profile')}</h2>
        </div>
        <Input
          label={t('Full Name')}
          required
          maxLength={100}
          value={profile.name}
          onChange={e => setField('name', e.target.value)}
          onBlur={() => blurField('name')}
          error={errors.name} touched={touched.name}
        />
        <Input type="tel" label={t('Mobile Number')} value={profile.mobile} onChange={() => {}} disabled />
        <Input label={t('Business / Shop Name')} value={profile.businessName} onChange={e => setProfile(p => ({...p, businessName: e.target.value}))} />
        <Select
          label={t('Type of Business')}
          value={profile.businessType}
          onChange={e => setProfile(p => ({ ...p, businessType: e.target.value }))}
          options={BUSINESS_TYPES.map(t => ({ value: t, label: t }))}
          placeholder={t('Select type of business')}
        />
        <Input
          label={t('GSTIN')}
          placeholder={t('Optional — for GST-inclusive invoices')}
          maxLength={15}
          value={profile.gstNumber}
          onChange={e => setField('gstNumber', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15))}
          onBlur={() => blurField('gstNumber')}
          error={errors.gstNumber} touched={touched.gstNumber}
        />
        <Input
          label={t('Email')}
          required
          value={profile.email}
          onChange={e => setField('email', e.target.value)}
          onBlur={() => blurField('email')}
          error={errors.email} touched={touched.email}
        />
        <Input
          label={t('Full Address')}
          multiline
          placeholder={t('House no., street, landmark...')}
          value={profile.addressLine}
          onChange={e => setProfile(p => ({...p, addressLine: e.target.value}))}
        />

        <Input
          label={t('PIN Code')}
          required
          note={'(fills district & state below)'}
          value={profile.pincode}
          onChange={e => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
            setField('pincode', digits);
            setPincodeStatus({ loading: false, message: '' });
            if (digits.length === 6) lookupPincode(digits);
          }}
          onBlur={() => blurField('pincode')}
          error={errors.pincode} touched={touched.pincode}
        />
        {(pincodeStatus.loading || pincodeStatus.message) && (
          <p style={{ margin: '-10px 0 16px', fontSize: '0.8rem', fontWeight: '500', color: pincodeStatus.loading ? 'var(--text-muted)' : 'var(--primary-color)' }}>
            {pincodeStatus.loading ? (t('Looking up PIN code...')) : pincodeStatus.message}
          </p>
        )}

        <Select
          label={t('Country')}
          required
          value={profile.country}
          onChange={e => {
            const val = e.target.value;
            setProfile(p => ({ ...p, country: val, stateCode: '', city: '' }));
            if (touched.country) setErrors(p => ({ ...p, country: makeProfileValidators(val).country(val) }));
          }}
          onBlur={() => blurField('country')}
          options={allCountries.map(c => ({ value: c.isoCode, label: `${c.flag} ${c.name}` }))}
          placeholder={t('Select country')}
          error={errors.country} touched={touched.country}
        />
        <Select
          label={t('State')}
          required
          value={profile.stateCode}
          onChange={e => {
            const val = e.target.value;
            setProfile(p => ({ ...p, stateCode: val, city: '' }));
            if (touched.stateCode) setErrors(p => ({ ...p, stateCode: validators.stateCode(val) }));
          }}
          onBlur={() => blurField('stateCode')}
          options={stateOptions}
          placeholder={t('Select state')}
          error={errors.stateCode} touched={touched.stateCode}
        />
        <Select
          label={t('City')}
          required
          disabled={!profile.stateCode}
          value={profile.city}
          onChange={e => setField('city', e.target.value)}
          onBlur={() => blurField('city')}
          options={cityOptions}
          placeholder={profile.stateCode ? ('Select city') : ('Select state first')}
          error={errors.city} touched={touched.city}
        />
        <Input label={t('District')} value={profile.district} onChange={e => setProfile(p => ({...p, district: e.target.value}))} />
        <Input label={t('Village / Locality')} value={profile.village} onChange={e => setProfile(p => ({...p, village: e.target.value}))} />
        <Button size="lg" className="w-full" onClick={handleSaveProfile}>{t('Save Changes')}</Button>
      </div>
    );
  }

  if (activeSection === 'password') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {t('Back')}</button>
          <h2>{t('Change Password')}</h2>
        </div>
        <form onSubmit={handleChangePw}>
          <Input
            type={showPw.current ? 'text' : 'password'}
            label={t('Current Password')}
            value={passwords.current}
            onChange={e => setPasswords(p => ({...p, current: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.current} onClick={() => setShowPw(p => ({...p, current: !p.current}))} label={t('Toggle current password visibility')} />}
          />
          <Input
            type={showPw.newPw ? 'text' : 'password'}
            label={t('New Password')}
            value={passwords.newPw}
            onChange={e => setPasswords(p => ({...p, newPw: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.newPw} onClick={() => setShowPw(p => ({...p, newPw: !p.newPw}))} label={t('Toggle new password visibility')} />}
          />
          <PasswordStrengthMeter password={passwords.newPw} />
          <Input
            type={showPw.confirm ? 'text' : 'password'}
            label={t('Confirm New Password')}
            value={passwords.confirm}
            onChange={e => setPasswords(p => ({...p, confirm: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.confirm} onClick={() => setShowPw(p => ({...p, confirm: !p.confirm}))} label={t('Toggle confirm password visibility')} />}
          />
          <div style={{ marginTop: '8px' }}>
            <Button size="lg" className="w-full" type="submit">{t('Update Password')}</Button>
          </div>
        </form>
      </div>
    );
  }

  if (activeSection === 'requirements') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '900px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {t('Back')}</button>
          <h2>{t('My Submitted Requirements')}</h2>
        </div>
        <RequirementsSection items={reqItems} loading={reqLoading} />
      </div>
    );
  }

  if (activeSection === 'appearance') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '820px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {t('Back')}</button>
          <h2>{t('Appearance')}</h2>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>
          {`Choose from ${THEMES.length} colour themes. It applies instantly and is remembered on this device.`}
        </p>
        <div role="radiogroup" aria-label={t('Colour theme')}>
          {THEME_GROUPS.map((group) => (
            <section key={group} className="mb-6">
              <h3 style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', margin: '0 0 10px' }}>{group}</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {THEMES.filter((t) => (t.group || 'Professional') === group).map((t) => {
            const selected = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(applyTheme(t.id))}
                className={`text-left rounded-xl border bg-white p-3 transition-shadow hover:shadow-md focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'border-primary ring-2 ring-primary' : 'border-slate-200'}`}
              >
                {/* Mini preview drawn from the theme's own colours, not the active theme's */}
                <div className="rounded-lg p-3 mb-3 border border-black/5" style={{ backgroundColor: t.colors.background }}>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="h-6 w-16 rounded-md" style={{ backgroundColor: t.colors.primary }} />
                    <span className="h-6 w-10 rounded-md" style={{ backgroundColor: t.colors.cta }} />
                    <span className="h-6 w-6 rounded-md" style={{ backgroundColor: t.colors.tint, border: `1px solid ${t.colors.soft}` }} />
                  </div>
                  <div className="h-2 rounded bg-black/10 mb-1.5 w-11/12" />
                  <div className="h-2 rounded bg-black/10 w-7/12" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">{t.label}</span>
                  {selected && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      <Check size={14} />{t('Active')}
                    </span>
                  )}
                </div>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', lineHeight: 1.4 }}>{t.description}</p>
              </button>
            );
          })}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  if (activeSection === 'sessions') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {t('Back')}</button>
          <h2>{t('Active Sessions')}</h2>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>
          {t('Devices currently signed in to your account. Log out any you don\'t recognize.')}
        </p>
        {sessionsLoading ? (
          <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>
            {t('Loading...')}
          </p>
        ) : (
          <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            {sessions.map((s) => (
              <div key={s.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                padding: '14px 20px', borderBottom: '1px solid var(--border-color)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <Smartphone size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '500', fontSize: '0.9rem' }}>
                      {describeUserAgent(s.userAgent)}
                      {s.isCurrent && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', fontWeight: '700', color: '#16a34a', backgroundColor: '#f0fdf4', padding: '2px 8px', borderRadius: '999px' }}>
                          <ShieldCheck size={12} /> {t('This device')}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {t('Last active')} {formatIST(s.lastActiveAt)}
                      {s.ip ? ` · ${s.ip}` : ''}
                    </div>
                  </div>
                </div>
                {!s.isCurrent && (
                  <button
                    onClick={() => setRevokeConfirmSessionId(s.id)}
                    disabled={revokingSessionId === s.id}
                    style={{ fontSize: '0.85rem', fontWeight: '600', color: '#dc2626', backgroundColor: 'transparent', flexShrink: 0 }}
                  >
                    {revokingSessionId === s.id ? (t('Logging out...')) : (t('Log out'))}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={!!revokeConfirmSessionId}
          message={t('Log out this device? It will need to sign in again.')}
          confirmLabel={t('Log Out Device')}
          cancelLabel={t('Cancel')}
          onCancel={() => setRevokeConfirmSessionId(null)}
          onConfirm={() => {
            const id = revokeConfirmSessionId;
            setRevokeConfirmSessionId(null);
            handleRevokeSession(id);
          }}
        />
      </div>
    );
  }

  // Main Settings View
  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto', paddingBottom: '64px' }}>
      {/* Avatar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '24px' }}>
        <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ color: 'white', fontSize: '1.5rem', fontWeight: '700' }}>{profile.name[0]}</span>
        </div>
        <div>
          <h2 style={{ margin: '0 0 2px' }}>{profile.name}</h2>
          <p style={{ margin: '0', fontSize: '0.875rem' }}>{profile.businessName}</p>
          <p style={{ margin: '2px 0 0', fontSize: '0.8rem' }}>{profile.mobile}</p>
        </div>
      </div>

      {/* Account */}
      <Section title={t('Account')}>
        <RowItem icon={User} label={t('Edit Profile')} value={profile.name} onClick={() => setActiveSection('profile')} />
        <RowItem icon={Lock} label={t('Change Password')} onClick={() => setActiveSection('password')} />
        <RowItem icon={ClipboardList} label={t('My Submitted Requirements')} onClick={() => setActiveSection('requirements')} />
        <RowItem icon={Smartphone} label={t('Active Sessions')} onClick={() => setActiveSection('sessions')} />
        <RowItem icon={Palette} label={t('Appearance')} value={THEMES.find(t => t.id === theme)?.label} onClick={() => setActiveSection('appearance')} />
      </Section>

      {/* Notifications */}
      <Section title={t('Notifications')}>
        {[
          { key: 'orderUpdates', labelEn: 'Order Updates' },
          { key: 'paymentAlerts', labelEn: 'Payment Alerts' },
          { key: 'smsAlerts', labelEn: 'SMS Notifications' },
        ].map(item => (
          <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Bell size={18} color="var(--text-muted)" />
              <span style={{ fontWeight: '500', fontSize: '0.95rem' }}>{t(item.labelEn)}</span>
            </div>
            <Toggle checked={notifications[item.key]} onChange={v => handleToggleNotification(item.key, v)} />
          </div>
        ))}
        <BrowserNotificationsRow />
      </Section>

      {/* Danger Zone */}
      <Section title={t('Account Actions')}>
        <RowItem label={t('Log Out')} onClick={() => setLogoutConfirmOpen(true)} />
        <RowItem label={t('Delete Account')} onClick={() => setDeleteConfirmOpen(true)} danger />
      </Section>

      <ConfirmDialog
        open={logoutConfirmOpen}
        message={t('Are you sure you want to log out?')}
        confirmLabel={t('Log Out')}
        cancelLabel={t('Cancel')}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          logout();
          navigate('/auth');
        }}
      />

      {accountDeletion.enabled && (
        <DeleteAccountDialog
          open={deleteConfirmOpen}
          years={accountDeletion.orderRecordYears}
          onClose={() => setDeleteConfirmOpen(false)}
          onDeleted={() => { setDeleteConfirmOpen(false); logout(); navigate('/auth'); }}
        />
      )}
      <ConfirmDialog
        open={deleteConfirmOpen && !accountDeletion.enabled}
        message={t('Accounts are deleted by our team so your order and GST invoice records stay intact. Continue to the Help page to request deletion.')}
        confirmLabel={t('Go to Help')}
        cancelLabel={t('Cancel')}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          navigate('/help');
        }}
      />

      {/* App version */}
      <p style={{ textAlign: 'center', fontSize: '0.75rem', marginTop: '24px' }}>
        CircumUniverse v1.0.0 &nbsp;|&nbsp; {t('Built for sellers everywhere')}
      </p>
    </div>
  );
}
