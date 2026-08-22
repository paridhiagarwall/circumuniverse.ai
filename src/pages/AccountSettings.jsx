import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { User, Lock, Bell, Globe, ChevronRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';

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

export default function AccountSettings() {
  const { lang, t } = useLang();
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  
  const [activeSection, setActiveSection] = useState(null);
  const [showPw, setShowPw] = useState({ current: false, newPw: false, confirm: false });
  const [saved, setSaved] = useState(false);

  const [profile, setProfile] = useState({
    name: '', mobile: '', businessName: '', email: '', gstNumber: '', village: '', district: '', state: '', pincode: ''
  });

  useEffect(() => {
    if (user) {
      setProfile(p => ({
        ...p,
        name: user.name || '',
        mobile: user.phone || '',
        businessName: user.companyName || '',
        email: user.email || '',
        gstNumber: user.gstNumber || '',
        village: user.address?.village || '',
        district: user.address?.district || '',
        pincode: user.address?.pincode || ''
      }));
    }
  }, [user]);

  const [passwords, setPasswords] = useState({ current: '', newPw: '', confirm: '' });
  const [notifications, setNotifications] = useState({ orderUpdates: true, paymentAlerts: true, promotions: false, smsAlerts: true });

  const handleSaveProfile = async () => {
    try {
      const res = await apiFetch('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profile.name,
          companyName: profile.businessName,
          email: profile.email,
          gstNumber: profile.gstNumber,
          address: {
            village: profile.village,
            district: profile.district,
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
  
  const handleChangePw = async (e) => {
    e.preventDefault();
    if (passwords.newPw !== passwords.confirm) {
      alert(lang === 'en' ? 'Passwords do not match' : 'पासवर्ड मेल नहीं खाते');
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
      alert(err.message || (lang === 'en' ? 'Failed to change password' : 'पासवर्ड बदलने में विफल'));
    }
  };

  if (saved) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', textAlign: 'center' }}>
        <CheckCircle2 size={64} color="#16a34a" style={{ marginBottom: '16px' }} />
        <h2>{lang === 'en' ? 'Saved!' : 'सहेजा गया!'}</h2>
      </div>
    );
  }

  // Expanded sections
  if (activeSection === 'profile') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {lang === 'en' ? 'Back' : 'वापस'}</button>
          <h2>{lang === 'en' ? 'Edit Profile' : 'प्रोफाइल संपादित करें'}</h2>
        </div>
        <Input label={lang === 'en' ? 'Full Name' : 'पूरा नाम'} value={profile.name} onChange={e => setProfile(p => ({...p, name: e.target.value}))} />
        <Input type="tel" label={lang === 'en' ? 'Mobile Number' : 'मोबाइल नंबर'} value={profile.mobile} onChange={() => {}} disabled />
        <Input label={lang === 'en' ? 'Business / Shop Name' : 'व्यापार / दुकान का नाम'} value={profile.businessName} onChange={e => setProfile(p => ({...p, businessName: e.target.value}))} />
        <Input label={lang === 'en' ? 'Email (Optional)' : 'ईमेल (वैकल्पिक)'} value={profile.email} onChange={e => setProfile(p => ({...p, email: e.target.value}))} />
        <Input label={lang === 'en' ? 'Village / Locality' : 'गांव / मोहल्ला'} value={profile.village} onChange={e => setProfile(p => ({...p, village: e.target.value}))} />
        <Input label={lang === 'en' ? 'District' : 'ज़िला'} value={profile.district} onChange={e => setProfile(p => ({...p, district: e.target.value}))} />
        <Input label={lang === 'en' ? 'PIN Code' : 'पिन कोड'} value={profile.pincode} onChange={e => setProfile(p => ({...p, pincode: e.target.value}))} />
        <Button fullWidth size="lg" onClick={handleSaveProfile}>{lang === 'en' ? 'Save Changes' : 'परिवर्तन सहेजें'}</Button>
      </div>
    );
  }

  if (activeSection === 'password') {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button onClick={() => setActiveSection(null)} style={{ fontWeight: '600', color: 'var(--text-muted)' }}>← {lang === 'en' ? 'Back' : 'वापस'}</button>
          <h2>{lang === 'en' ? 'Change Password' : 'पासवर्ड बदलें'}</h2>
        </div>
        <form onSubmit={handleChangePw}>
          <Input
            type={showPw.current ? 'text' : 'password'}
            label={lang === 'en' ? 'Current Password' : 'वर्तमान पासवर्ड'}
            value={passwords.current}
            onChange={e => setPasswords(p => ({...p, current: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.current} onClick={() => setShowPw(p => ({...p, current: !p.current}))} label={lang === 'en' ? 'Toggle current password visibility' : 'वर्तमान पासवर्ड दृश्यता टॉगल करें'} />}
          />
          <Input
            type={showPw.newPw ? 'text' : 'password'}
            label={lang === 'en' ? 'New Password' : 'नया पासवर्ड'}
            value={passwords.newPw}
            onChange={e => setPasswords(p => ({...p, newPw: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.newPw} onClick={() => setShowPw(p => ({...p, newPw: !p.newPw}))} label={lang === 'en' ? 'Toggle new password visibility' : 'नया पासवर्ड दृश्यता टॉगल करें'} />}
          />
          <Input
            type={showPw.confirm ? 'text' : 'password'}
            label={lang === 'en' ? 'Confirm New Password' : 'नया पासवर्ड दोहराएं'}
            value={passwords.confirm}
            onChange={e => setPasswords(p => ({...p, confirm: e.target.value}))}
            required
            endAdornment={<EyeToggle shown={showPw.confirm} onClick={() => setShowPw(p => ({...p, confirm: !p.confirm}))} label={lang === 'en' ? 'Toggle confirm password visibility' : 'पुष्टि पासवर्ड दृश्यता टॉगल करें'} />}
          />
          <div style={{ marginTop: '8px' }}>
            <Button fullWidth size="lg" type="submit">{lang === 'en' ? 'Update Password' : 'पासवर्ड अपडेट करें'}</Button>
          </div>
        </form>
        <div style={{ textAlign: 'center', marginTop: '20px' }}>
          <button style={{ color: 'var(--primary-color)', fontWeight: '600', fontSize: '0.875rem' }}>
            {lang === 'en' ? 'Forgot Password? Reset via OTP' : 'पासवर्ड भूल गए? OTP से रीसेट करें'}
          </button>
        </div>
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

      {/* Language */}
      <Section title={lang === 'en' ? 'Language / भाषा' : 'Language / भाषा'}>
        <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Globe size={18} color="var(--text-muted)" />
            <span style={{ fontWeight: '500' }}>{lang === 'en' ? 'App Language' : 'ऐप भाषा'}</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {/* Hindi temporarily disabled — see LangContext.jsx */}
            <span style={{
              padding: '6px 16px', borderRadius: '999px', fontWeight: '700', fontSize: '0.875rem',
              backgroundColor: 'var(--primary-color)', color: 'white', border: '1.5px solid var(--primary-color)'
            }}>
              English
            </span>
          </div>
        </div>
      </Section>

      {/* Account */}
      <Section title={lang === 'en' ? 'Account' : 'खाता'}>
        <RowItem icon={User} label={lang === 'en' ? 'Edit Profile' : 'प्रोफाइल संपादित करें'} value={profile.name} onClick={() => setActiveSection('profile')} />
        <RowItem icon={Lock} label={lang === 'en' ? 'Change Password' : 'पासवर्ड बदलें'} onClick={() => setActiveSection('password')} />
        <RowItem icon={Lock} label={lang === 'en' ? 'Reset Password (via OTP)' : 'पासवर्ड रीसेट (OTP से)'} onClick={() => {}} />
      </Section>

      {/* Notifications */}
      <Section title={lang === 'en' ? 'Notifications' : 'सूचनाएं'}>
        {[
          { key: 'orderUpdates', labelEn: 'Order Updates', labelHi: 'ऑर्डर अपडेट' },
          { key: 'paymentAlerts', labelEn: 'Payment Alerts', labelHi: 'भुगतान अलर्ट' },
          { key: 'smsAlerts', labelEn: 'SMS Notifications', labelHi: 'SMS सूचनाएं' },
          { key: 'promotions', labelEn: 'Offers & Promotions', labelHi: 'ऑफर और प्रमोशन' },
        ].map(item => (
          <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Bell size={18} color="var(--text-muted)" />
              <span style={{ fontWeight: '500', fontSize: '0.95rem' }}>{lang === 'en' ? item.labelEn : item.labelHi}</span>
            </div>
            <Toggle checked={notifications[item.key]} onChange={v => setNotifications(n => ({...n, [item.key]: v}))} />
          </div>
        ))}
      </Section>

      {/* Danger Zone */}
      <Section title={lang === 'en' ? 'Account Actions' : 'खाता क्रियाएं'}>
        <RowItem label={lang === 'en' ? 'Log Out' : 'लॉग आउट'} onClick={() => { logout(); navigate('/auth'); }} />
        <RowItem label={lang === 'en' ? 'Delete Account' : 'खाता हटाएं'} onClick={() => {
          if (window.confirm(lang === 'en' ? 'Are you sure you want to delete your account? This cannot be undone.' : 'क्या आप वाकई अपना खाता हटाना चाहते हैं? यह पूर्ववत नहीं किया जा सकता।')) {
            alert(lang === 'en' ? 'Please contact support to delete your account.' : 'अपना खाता हटाने के लिए कृपया सहायता से संपर्क करें।');
          }
        }} danger />
      </Section>

      {/* App version */}
      <p style={{ textAlign: 'center', fontSize: '0.75rem', marginTop: '24px' }}>
        SNE Platform v1.0.0 &nbsp;|&nbsp; {lang === 'en' ? 'Made for rural India' : 'ग्रामीण भारत के लिए'}
      </p>
    </div>
  );
}
