import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { normalizeNationalNumber, isValidMobileNumber, mobilePlaceholder, mobileErrorMessage } from '../lib/phoneValidation';
import { Country } from 'country-state-city';
import { Eye, EyeOff } from 'lucide-react';
import Card from '../components/ui/Card';
import BrandMotif from '../components/ui/BrandMotif';
import AuthChatbot from '../components/AuthChatbot';
import PasswordStrengthMeter from '../components/ui/PasswordStrengthMeter';
import { MessageCircle, FileText } from 'lucide-react';
import { useLang } from '../lib/i18n';

// Same list Checkout.jsx already uses for the shipping mobile field.
const allCountries = Country.getAllCountries();

export default function Auth() {
  const { t } = useLang();
  const [mode, setMode] = useState('chat'); // chat, form — user's format preference for this visit
  const [view, setView] = useState('LOGIN'); // LOGIN, REGISTER, VERIFY_EMAIL, FORGOT_PASSWORD, RESET_PASSWORD
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState('IN');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [isBusiness, setIsBusiness] = useState(false);
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const { login, verifyLoginOtp, register, verifyEmail, resendCode, forgotPassword, resetPassword, user } = useAuth();
  const [resendIn, setResendIn] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  // If user is logged in but not verified, force verify view
  useEffect(() => {
    if (user && !user.isVerified) {
      setView('VERIFY_EMAIL');
    } else if (user && user.isVerified) {
      // Admin landed on the same customer Home page as everyone else — nothing
      // summarized pending work (issue #80), and the dashboard existed but was
      // only reachable by typing the URL.
      // A guest sent here from the catalogue (e.g. to add to cart) goes back
      // to what they were looking at (issue #106).
      const from = location.state?.from;
      const back = from?.pathname && from.pathname !== '/auth' ? `${from.pathname}${from.search || ''}` : null;
      // A platform operator with no business of their own lands on the platform console.
      if (user.platformAdmin && !user.workspace) navigate('/platform');
      else navigate(user.role === 'admin' ? '/admin' : (back || '/'));
    }
  }, [user, navigate, location.state]);

  // Counts the wait down once a second; the button comes back at zero.
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // A code was just sent when the user lands on one of these views, so the first wait starts now.
  useEffect(() => {
    if (['LOGIN_2FA', 'VERIFY_EMAIL', 'RESET_PASSWORD'].includes(view)) setResendIn(30);
  }, [view]);

  const handleResend = async () => {
    if (resendIn > 0) return;
    setError('');
    const purpose = view === 'LOGIN_2FA' ? 'admin-login' : view === 'RESET_PASSWORD' ? 'reset' : 'verify';
    const res = await resendCode(user?.email || email, purpose);
    if (res.success) {
      setSuccess('If a code was due, we sent it again. Check your email.');
      setResendIn(res.cooldownSeconds);
    } else {
      setError(res.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return; // Prevent double submit
    setError('');
    setSuccess('');
    setLoading(true);
    
    if (view === 'LOGIN') {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        setLoading(false);
        return setError('Email is required.');
      }
      const res = await login(cleanEmail, password);
      if (!res.success) {
        setError(res.message);
      } else if (res.requiresTwoFactor) {
        setEmail(res.email);
        setOtp('');
        setView('LOGIN_2FA');
      }
    } else if (view === 'LOGIN_2FA') {
      if (otp.length !== 4) {
        setLoading(false);
        return setError('OTP must be exactly 4 digits.');
      }
      const res = await verifyLoginOtp(email, otp);
      if (!res.success) {
        setError(res.message);
      }
      // The useEffect handles navigation on success (user becomes non-null).
    } else if (view === 'REGISTER') {
      const cleanName = name.trim();
      const cleanEmail = email.trim();
      const cleanPhone = phone.trim();
      
      if (!cleanName || cleanName.length > 100) {
        setLoading(false);
        return setError('Please enter a valid name (up to 100 characters).');
      }
      if (!isValidMobileNumber(cleanPhone, phoneCountry)) {
        setLoading(false);
        setPhoneTouched(true);
        return setError(mobileErrorMessage(phoneCountry, allCountries.find(c => c.isoCode === phoneCountry)?.name));
      }
      if (!isStrongPassword(password)) {
        setLoading(false);
        return setError(PASSWORD_POLICY_MESSAGE);
      }
      if (password !== confirmPassword) {
        setLoading(false);
        return setError('Passwords do not match.');
      }

      const res = await register({ name: cleanName, email: cleanEmail, phone: cleanPhone, phoneCountry, password, accountType: isBusiness ? 'business' : 'customer' });
      if (!res.success) {
        setError(res.message);
      } else {
        setView('VERIFY_EMAIL');
      }
    } else if (view === 'VERIFY_EMAIL') {
      if (otp.length !== 4) {
        setLoading(false);
        return setError('OTP must be exactly 4 digits.');
      }
      const res = await verifyEmail(otp);
      if (res.success) {
        setSuccess('Email verified successfully.');
        // The useEffect will handle the navigation to '/'
      } else {
        setError(res.message);
      }
    } else if (view === 'FORGOT_PASSWORD') {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        setLoading(false);
        return setError('Email is required.');
      }
      const res = await forgotPassword(cleanEmail);
      if (res.success) {
        setSuccess(res.message);
        setView('RESET_PASSWORD');
      } else {
        setError(res.message);
      }
    } else if (view === 'RESET_PASSWORD') {
      const cleanEmail = email.trim();
      if (otp.length !== 4) {
        setLoading(false);
        return setError('OTP must be exactly 4 digits.');
      }
      if (!isStrongPassword(password)) {
        setLoading(false);
        return setError(PASSWORD_POLICY_MESSAGE);
      }
      if (password !== confirmPassword) {
        setLoading(false);
        return setError('Passwords do not match.');
      }
      
      const res = await resetPassword(cleanEmail, otp, password);
      if (res.success) {
        setSuccess('Password updated successfully.');
        setTimeout(() => {
          setView('LOGIN');
          setPassword('');
          setConfirmPassword('');
          setOtp('');
          setSuccess('');
          setLoading(false);
        }, 1500);
        return; // Don't setLoading(false) yet to prevent interaction during success delay
      } else {
        setError(res.message);
      }
    }
    
    setLoading(false);
  };

  return (
    // Split-screen within the normal page-container width (no viewport-breakout
    // CSS hack — that's harder to get right without visual verification, and a
    // small centered card is still much better filled by two content columns
    // than left floating alone in the middle of a wide, mostly-empty page).
    // min-height + flex-centering (not a fixed 100vh) so it never clips on short
    // windows — it just grows past the min-height if content needs more room.
    // App.jsx's .auth-backdrop fills the space around it so the gap reads as an
    // intentional backdrop rather than empty page.
    <div className="flex items-center justify-center md:min-h-[70vh]">
    <div className="grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden shadow-xs border border-gray-100 my-6 md:my-10 w-full">

      {/* Branding panel — hidden on mobile, where there's no spare width to fill.
          Content is top-anchored (not vertically centered) so it always renders
          immediately regardless of window height, instead of depending on
          100vh math that can leave a blank gap on short windows. */}
      <div className="hidden md:flex flex-col bg-linear-to-br from-primary to-primary-glow text-white px-12 lg:px-20 py-16 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-white opacity-5 rounded-full blur-3xl -translate-y-1/3 translate-x-1/4 pointer-events-none" />
        {/* The panel's lower half is otherwise empty (content above is
            top-anchored) — a low-opacity brand motif fills that whitespace
            instead of leaving it as flat gradient. */}
        <BrandMotif className="absolute -bottom-8 -right-8 w-72 h-72 text-white/10 pointer-events-none" strokeWidth={2.5} />
        <div className="relative z-10 max-w-md">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-white/15 border border-white/20 rounded-lg flex items-center justify-center font-black text-sm tracking-tighter">
              CU
            </div>
            <span className="font-extrabold text-lg tracking-tight">CircumUniverse</span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold leading-tight lg:leading-10 mb-4">
            {t('India\'s premier B2B sourcing platform')}
          </h1>
          <p className="text-white/70 text-base leading-relaxed mb-10">
            {t('For local shopkeepers and small businesses — order now or schedule for later.')}
          </p>
          <ul className="flex flex-col gap-4">
            {['Direct from manufacturers', 'Rural & semi-urban delivery', 'Order Now or for Later'].map(item => (
              <li key={item} className="flex items-center gap-3 text-white/85 font-medium">
                <span className="w-5 h-5 rounded-full bg-white/15 flex items-center justify-center text-xs shrink-0">✓</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Form panel — same top-anchored reasoning as the branding panel above */}
      <div className="flex justify-center bg-gray-50 px-4 py-10">
        <div className="w-full max-w-md">

          {/* Brand mark — shown here too since the panel above is hidden on mobile */}
          <div className="flex items-center justify-center gap-2 mb-6 md:hidden">
            <div className="w-9 h-9 bg-primary rounded-lg flex items-center justify-center font-black text-sm text-white tracking-tighter shadow-xs">
              CU
            </div>
            <span className="text-gray-900 font-extrabold text-lg tracking-tight">CircumUniverse</span>
          </div>

        <Card className="p-8 border-gray-100">

          <div className="flex justify-center gap-1 mb-6 bg-gray-100 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-sm font-semibold transition-colors ${
                mode === 'chat' ? 'bg-white text-primary shadow-xs' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <MessageCircle className="h-4 w-4" /> {t('Chat')}
            </button>
            <button
              type="button"
              onClick={() => setMode('form')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-sm font-semibold transition-colors ${
                mode === 'form' ? 'bg-white text-primary shadow-xs' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <FileText className="h-4 w-4" /> {t('Form')}
            </button>
          </div>

          {mode === 'chat' ? (
            <AuthChatbot />
          ) : (
          <>
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900">
              {view === 'LOGIN' && t('Welcome back')}
              {view === 'LOGIN_2FA' && t('Verify it\'s you')}
              {view === 'REGISTER' && t('Create Account')}
              {view === 'VERIFY_EMAIL' && t('Verify your email')}
              {view === 'FORGOT_PASSWORD' && t('Reset your password')}
              {view === 'RESET_PASSWORD' && t('Create New Password')}
            </h2>
            <p className="text-gray-500 mt-2">
              {view === 'LOGIN' && t('Sign in to your account')}
              {view === 'LOGIN_2FA' && `We sent a login code to ${email}`}
              {view === 'REGISTER' && t('Register to start ordering')}
              {view === 'VERIFY_EMAIL' && `We sent a verification code to ${user?.email || email}`}
              {view === 'FORGOT_PASSWORD' && t('Enter your email to receive a verification code')}
              {view === 'RESET_PASSWORD' && t('Enter the verification code sent to your email.')}
            </p>
          </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm text-center font-medium border border-red-100">
            {error}
          </div>
        )}
        
        {success && (
          <div className="bg-green-50 text-green-600 p-3 rounded-lg mb-6 text-sm text-center font-medium border border-green-100">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {(view === 'REGISTER') && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-gray-700 mb-1">{t('Full Name')}</label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all"
                placeholder={t('Enter your name')}
              />
            </div>
          )}

          {(view === 'REGISTER') && (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={isBusiness}
                onChange={e => setIsBusiness(e.target.checked)}
                className="mt-1"
              />
              <span>{t('I am setting up my own business on CircumUniverse')}</span>
            </label>
          )}

          {(view === 'REGISTER') && (() => {
            const phoneValid = phone ? isValidMobileNumber(phone, phoneCountry) : null;
            const phoneCountryObj = allCountries.find(c => c.isoCode === phoneCountry);
            const placeholderExample = mobilePlaceholder(phoneCountry);
            return (
              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-gray-700 mb-1">{t('Mobile Number')}</label>
                <div className={`flex rounded-lg overflow-hidden bg-white focus-within:ring-2 transition-all border ${
                  phoneTouched && phone && !phoneValid ? 'border-red-400 focus-within:ring-red-200' : 'border-gray-300 focus-within:ring-primary focus-within:border-transparent'
                }`}>
                  <select
                    aria-label={t('Country code')}
                    value={phoneCountry}
                    onChange={e => { setPhoneCountry(e.target.value); setPhoneTouched(true); }}
                    className="px-2 py-3 bg-gray-50 border-r border-gray-200 text-sm font-semibold text-gray-700 outline-hidden shrink-0 max-w-[110px]"
                  >
                    {allCountries.map(c => (
                      <option key={c.isoCode} value={c.isoCode}>
                        {c.flag} +{c.phonecode}
                      </option>
                    ))}
                  </select>
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={20}
                    value={phone}
                    onChange={e => setPhone(normalizeNationalNumber(e.target.value, phoneCountry))}
                    onBlur={() => setPhoneTouched(true)}
                    className="flex-1 min-w-0 px-4 py-3 border-none outline-hidden text-gray-900 placeholder:text-gray-400"
                    placeholder={placeholderExample ? `e.g. ${placeholderExample}` : 'Mobile number'}
                  />
                </div>
                {phoneTouched && phone && !phoneValid && (
                  <p className="text-xs text-red-500 mt-1">{mobileErrorMessage(phoneCountry, phoneCountryObj?.name)}</p>
                )}
                {phoneTouched && phone && phoneValid && (
                  <p className="text-xs text-green-600 mt-1">{t('✓ Valid mobile number')}</p>
                )}
              </div>
            );
          })()}

          {(view === 'LOGIN' || view === 'REGISTER' || view === 'FORGOT_PASSWORD') && (
            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-gray-700 mb-1">{t('Email')}</label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all"
                placeholder={t('user@example.com')}
              />
            </div>
          )}

          {(view === 'VERIFY_EMAIL' || view === 'RESET_PASSWORD' || view === 'LOGIN_2FA') && (
            <div>
              <label htmlFor="auth-otp" className="block text-sm font-medium text-gray-700 mb-1">{t('Verification Code (OTP)')}</label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                required
                maxLength="4"
                value={otp}
                onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all text-center tracking-[0.5em] font-bold text-lg"
                placeholder="_ _ _ _"
              />
              <p className="text-xs text-gray-400 mt-2 text-center">{t('Check your email for the code — it expires in 10 minutes.')}</p>
              <div className="text-center mt-1">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendIn > 0}
                  className="text-sm font-semibold text-primary disabled:text-gray-400 disabled:cursor-not-allowed bg-transparent border-0 cursor-pointer"
                >
                  {resendIn > 0 ? t('Resend code in {n}s', { n: resendIn }) : t('Resend code')}
                </button>
              </div>
            </div>
          )}

          {(view === 'LOGIN' || view === 'REGISTER' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-gray-700 mb-1">
                {view === 'RESET_PASSWORD' ? t('New Password') : t('Password')}
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-11 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {(view === 'REGISTER' || view === 'RESET_PASSWORD') && (
                <PasswordStrengthMeter password={password} />
              )}
            </div>
          )}

          {(view === 'REGISTER' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-confirm" className="block text-sm font-medium text-gray-700 mb-1">{t('Confirm Password')}</label>
              <div className="relative">
                <input
                  id="auth-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-11 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(v => !v)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showConfirmPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-600"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {view === 'LOGIN' && (
            <div className="flex justify-end">
              <button 
                type="button" 
                onClick={() => { setView('FORGOT_PASSWORD'); setError(''); setSuccess(''); }}
                className="text-sm font-medium text-primary hover:underline"
              >
                {t('Forgot Password?')}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full text-cta-foreground py-3.5 rounded-lg font-bold text-lg transition-colors shadow-xs mt-4 flex items-center justify-center ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-cta hover:bg-cta-hover'}`}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {t('Processing...')}
              </span>
            ) : (
              <>
                {view === 'LOGIN' && t('Sign In')}
                {view === 'LOGIN_2FA' && t('Verify')}
                {view === 'REGISTER' && t('Register')}
                {view === 'VERIFY_EMAIL' && t('Verify Email')}
                {view === 'FORGOT_PASSWORD' && t('Send Code')}
                {view === 'RESET_PASSWORD' && t('Update Password')}
              </>
            )}
          </button>
        </form>

        <div className="mt-8 text-center pt-6 border-t border-gray-100">
          {(view === 'LOGIN' || view === 'FORGOT_PASSWORD' || view === 'RESET_PASSWORD') ? (
            <p className="text-gray-600">
              {t('Don\'t have an account?')}{' '}
              <button
                onClick={() => { setView('REGISTER'); setError(''); setSuccess(''); }}
                className="text-primary font-bold hover:underline"
              >
                {t('Register')}
              </button>
            </p>
          ) : (view === 'REGISTER') ? (
            <p className="text-gray-600">
              {t('Already have an account?')}{' '}
              <button
                onClick={() => { setView('LOGIN'); setError(''); setSuccess(''); }}
                className="text-primary font-bold hover:underline"
              >
                {t('Sign In')}
              </button>
            </p>
          ) : null}
          {(view === 'LOGIN' || view === 'REGISTER') && (
            <p className="mt-4 mb-0">
              <Link to="/catalogue" className="text-sm font-semibold text-slate-600 hover:text-primary hover:underline">
                {t('Just browsing? View the catalogue')}
              </Link>
            </p>
          )}
        </div>
        </>
        )}
        </Card>
        </div>
      </div>
    </div>
    </div>
  );
}
