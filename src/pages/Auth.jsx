import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { Eye, EyeOff } from 'lucide-react';
import Card from '../components/ui/Card';
import SignupChatbot from '../components/SignupChatbot';

export default function Auth() {
  const [view, setView] = useState('LOGIN'); // LOGIN, REGISTER, VERIFY_EMAIL, FORGOT_PASSWORD, RESET_PASSWORD
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const { login, verifyEmail, forgotPassword, resetPassword, user } = useAuth();
  const navigate = useNavigate();

  // If user is logged in but not verified, force verify view
  useEffect(() => {
    // REGISTER is excluded from both branches below: the signup chatbot owns
    // its own verification step and onboarding messages, and calls
    // navigate('/') itself once onboarding is done. Without excluding it
    // here, register() setting an unverified `user` would immediately yank
    // the view to the old static VERIFY_EMAIL form mid-chat, and verifyEmail()
    // then flipping isVerified would immediately navigate away before the
    // onboarding tips ever showed.
    if (user && !user.isVerified && view !== 'REGISTER') {
      setView('VERIFY_EMAIL');
    } else if (user && user.isVerified && view !== 'REGISTER') {
      navigate('/');
    }
  }, [user, navigate]);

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
    <div className="grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden shadow-sm border border-gray-100 my-6 md:my-10 w-full">

      {/* Branding panel — hidden on mobile, where there's no spare width to fill.
          Content is top-anchored (not vertically centered) so it always renders
          immediately regardless of window height, instead of depending on
          100vh math that can leave a blank gap on short windows. */}
      <div className="hidden md:flex flex-col bg-gradient-to-br from-[#0B5ED7] to-[#083B8A] text-white px-12 lg:px-20 py-16 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-white opacity-5 rounded-full blur-3xl -translate-y-1/3 translate-x-1/4 pointer-events-none" />
        <div className="relative z-10 max-w-md">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-white/15 border border-white/20 rounded-lg flex items-center justify-center font-black text-sm tracking-tighter">
              SNE
            </div>
            <span className="font-extrabold text-lg tracking-tight">Platform</span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold leading-tight mb-4">
            India's premier B2B sourcing platform
          </h1>
          <p className="text-white/70 text-base leading-relaxed mb-10">
            For local shopkeepers and small businesses — order now or schedule for later.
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
            <div className="w-9 h-9 bg-[#0B5ED7] rounded-lg flex items-center justify-center font-black text-sm text-white tracking-tighter shadow-sm">
              SNE
            </div>
            <span className="text-gray-900 font-extrabold text-lg tracking-tight">Platform</span>
          </div>

        <Card className="p-8 border-gray-100">

        {view === 'REGISTER' ? (
          <SignupChatbot onSwitchToLogin={() => { setView('LOGIN'); setError(''); setSuccess(''); }} />
        ) : (
        <>
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900">
              {view === 'LOGIN' && 'Welcome back'}
              {view === 'VERIFY_EMAIL' && 'Verify your email'}
              {view === 'FORGOT_PASSWORD' && 'Reset your password'}
              {view === 'RESET_PASSWORD' && 'Create New Password'}
            </h2>
            <p className="text-gray-500 mt-2">
              {view === 'LOGIN' && 'Sign in to your account'}
              {view === 'VERIFY_EMAIL' && `We sent a verification code to ${user?.email || email}`}
              {view === 'FORGOT_PASSWORD' && 'Enter your email to receive a verification code'}
              {view === 'RESET_PASSWORD' && 'Enter the verification code sent to your email.'}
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

          {(view === 'LOGIN' || view === 'FORGOT_PASSWORD') && (
            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
                placeholder="user@example.com"
              />
            </div>
          )}

          {(view === 'VERIFY_EMAIL' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-otp" className="block text-sm font-medium text-gray-700 mb-1">Verification Code (OTP)</label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                required
                maxLength="4"
                value={otp}
                onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all text-center tracking-[0.5em] font-bold text-lg"
                placeholder="_ _ _ _"
              />
              <p className="text-xs text-gray-400 mt-2 text-center">Development OTP is 0000</p>
            </div>
          )}

          {(view === 'LOGIN' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-gray-700 mb-1">
                {view === 'RESET_PASSWORD' ? 'New Password' : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-11 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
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
              {view === 'RESET_PASSWORD' && (
                <p className="text-xs text-gray-400 mt-1.5">
                  8+ characters, with uppercase, lowercase, a number, and a special character.
                </p>
              )}
            </div>
          )}

          {view === 'RESET_PASSWORD' && (
            <div>
              <label htmlFor="auth-confirm" className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
              <div className="relative">
                <input
                  id="auth-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-11 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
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
                className="text-sm font-medium text-[#0B5ED7] hover:underline"
              >
                Forgot Password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full text-white py-3.5 rounded-lg font-bold text-lg transition-colors shadow-sm mt-4 flex items-center justify-center ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#0B5ED7] hover:bg-[#083B8A]'}`}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Processing...
              </span>
            ) : (
              <>
                {view === 'LOGIN' && 'Sign In'}
                {view === 'VERIFY_EMAIL' && 'Verify Email'}
                {view === 'FORGOT_PASSWORD' && 'Send Code'}
                {view === 'RESET_PASSWORD' && 'Update Password'}
              </>
            )}
          </button>
        </form>

        <div className="mt-8 text-center pt-6 border-t border-gray-100">
          <p className="text-gray-600">
            Don't have an account?{' '}
            <button
              onClick={() => { setView('REGISTER'); setError(''); setSuccess(''); }}
              className="text-[#0B5ED7] font-bold hover:underline"
            >
              Register
            </button>
          </p>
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
