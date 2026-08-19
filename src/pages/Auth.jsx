import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LangContext';

export default function Auth() {
  const [view, setView] = useState('LOGIN'); // LOGIN, REGISTER, VERIFY_EMAIL, FORGOT_PASSWORD, RESET_PASSWORD
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const { login, register, verifyEmail, forgotPassword, resetPassword, user } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  // If user is logged in but not verified, force verify view
  useEffect(() => {
    if (user && !user.isVerified) {
      setView('VERIFY_EMAIL');
    } else if (user && user.isVerified) {
      navigate('/');
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (view === 'LOGIN') {
      const res = await login(email, password);
      if (!res.success) {
        setError(res.message);
      }
    } else if (view === 'REGISTER') {
      if (password !== confirmPassword) {
        return setError('Passwords do not match.');
      }
      const res = await register({ name, email, phone, password });
      if (!res.success) {
        setError(res.message);
      } else {
        setView('VERIFY_EMAIL');
      }
    } else if (view === 'VERIFY_EMAIL') {
      const res = await verifyEmail(otp);
      if (res.success) {
        setSuccess('Email verified successfully.');
        // The useEffect will handle the navigation to '/'
      } else {
        setError(res.message);
      }
    } else if (view === 'FORGOT_PASSWORD') {
      const res = await forgotPassword(email);
      if (res.success) {
        setSuccess(res.message);
        setView('RESET_PASSWORD');
      } else {
        setError(res.message);
      }
    } else if (view === 'RESET_PASSWORD') {
      if (password !== confirmPassword) {
        return setError('Passwords do not match.');
      }
      const res = await resetPassword(email, otp, password);
      if (res.success) {
        setSuccess('Password updated successfully.');
        setTimeout(() => {
          setView('LOGIN');
          setPassword('');
          setConfirmPassword('');
          setOtp('');
          setSuccess('');
        }, 1500);
      } else {
        setError(res.message);
      }
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md bg-white p-8 rounded-xl shadow-sm border border-gray-100">
        
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-gray-900">
            {view === 'LOGIN' && 'Welcome back'}
            {view === 'REGISTER' && 'Create Account'}
            {view === 'VERIFY_EMAIL' && 'Verify your email'}
            {view === 'FORGOT_PASSWORD' && 'Reset your password'}
            {view === 'RESET_PASSWORD' && 'Create New Password'}
          </h2>
          <p className="text-gray-500 mt-2">
            {view === 'LOGIN' && 'Sign in to your account'}
            {view === 'REGISTER' && 'Register to start ordering'}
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
          
          {(view === 'REGISTER') && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
                placeholder="Enter your name"
              />
            </div>
          )}

          {(view === 'REGISTER') && (
            <div>
              <label htmlFor="auth-phone" className="block text-sm font-medium text-gray-700 mb-1">Mobile Number</label>
              <input
                id="auth-phone"
                type="tel"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
                placeholder="e.g. 9876543210"
              />
            </div>
          )}

          {(view === 'LOGIN' || view === 'REGISTER' || view === 'FORGOT_PASSWORD') && (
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
                required
                maxLength="4"
                value={otp}
                onChange={e => setOtp(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all text-center tracking-[0.5em] font-bold text-lg"
                placeholder="_ _ _ _"
              />
              <p className="text-xs text-gray-400 mt-2 text-center">Development OTP is 0000</p>
            </div>
          )}

          {(view === 'LOGIN' || view === 'REGISTER' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-gray-700 mb-1">
                {view === 'RESET_PASSWORD' ? 'New Password' : 'Password'}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
                placeholder="••••••••"
              />
            </div>
          )}

          {(view === 'REGISTER' || view === 'RESET_PASSWORD') && (
            <div>
              <label htmlFor="auth-confirm" className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
              <input
                id="auth-confirm"
                type="password"
                required
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all"
                placeholder="••••••••"
              />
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
            className="w-full bg-[#0B5ED7] text-white py-3.5 rounded-lg font-bold text-lg hover:bg-[#083B8A] transition-colors shadow-sm mt-4"
          >
            {view === 'LOGIN' && 'Sign In'}
            {view === 'REGISTER' && 'Register'}
            {view === 'VERIFY_EMAIL' && 'Verify Email'}
            {view === 'FORGOT_PASSWORD' && 'Send Code'}
            {view === 'RESET_PASSWORD' && 'Update Password'}
          </button>
        </form>

        <div className="mt-8 text-center pt-6 border-t border-gray-100">
          {(view === 'LOGIN' || view === 'FORGOT_PASSWORD' || view === 'RESET_PASSWORD') ? (
            <p className="text-gray-600">
              Don't have an account?{' '}
              <button
                onClick={() => { setView('REGISTER'); setError(''); setSuccess(''); }}
                className="text-[#0B5ED7] font-bold hover:underline"
              >
                Register
              </button>
            </p>
          ) : (view === 'REGISTER') ? (
            <p className="text-gray-600">
              Already have an account?{' '}
              <button
                onClick={() => { setView('LOGIN'); setError(''); setSuccess(''); }}
                className="text-[#0B5ED7] font-bold hover:underline"
              >
                Sign In
              </button>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
