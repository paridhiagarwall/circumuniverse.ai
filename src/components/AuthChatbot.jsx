import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { isValidMobileNumber, mobilePlaceholder, mobileErrorMessage } from '../lib/phoneValidation';
import { Bot, User, Send, Eye, EyeOff } from 'lucide-react';
import { useLang } from '../lib/i18n';

// Scripted, rule-based flow (no LLM calls) — same shape as the earlier
// SignupChatbot.jsx (PR #63, reverted in PR #64 because it fully replaced the
// form with no way back). This version only ever renders when the user has
// explicitly switched to chat mode in Auth.jsx, which always keeps the form
// one click away, and it covers both login and signup instead of signup only.

// Chat mode only supports Indian mobile numbers — collecting a country picker
// conversationally adds a lot of back-and-forth for a rare case. Anyone
// outside India is pointed at the form toggle instead of dead-ending here.
const PHONE_COUNTRY = 'IN';

const STEPS = {
  INTENT: 'INTENT',
  LOGIN_EMAIL: 'LOGIN_EMAIL',
  LOGIN_PASSWORD: 'LOGIN_PASSWORD',
  LOGIN_2FA: 'LOGIN_2FA',
  REG_NAME: 'REG_NAME',
  REG_PHONE: 'REG_PHONE',
  REG_EMAIL: 'REG_EMAIL',
  REG_PASSWORD: 'REG_PASSWORD',
  REG_CONFIRM: 'REG_CONFIRM',
  VERIFY_OTP: 'VERIFY_OTP',
  FORGOT_EMAIL: 'FORGOT_EMAIL',
  RESET_OTP: 'RESET_OTP',
  RESET_PASSWORD: 'RESET_PASSWORD',
  RESET_CONFIRM: 'RESET_CONFIRM',
  DONE: 'DONE',
};

let msgId = 0;
const nextId = () => ++msgId;

export default function AuthChatbot() {
  const { t } = useLang();
  const { login, verifyLoginOtp, register, verifyEmail, forgotPassword, resetPassword, user } = useAuth();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [step, setStep] = useState(STEPS.INTENT);
  const [input, setInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [pendingName, setPendingName] = useState('');
  const [pendingPhone, setPendingPhone] = useState('');
  const [pendingPassword, setPendingPassword] = useState('');
  const [pendingOtp, setPendingOtp] = useState('');
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const bot = (text) => setMessages((m) => [...m, { id: nextId(), from: 'bot', text }]);
  const say = (text) => setMessages((m) => [...m, { id: nextId(), from: 'user', text }]);

  // Greet once. If an unverified account is already mid-session (e.g. they
  // registered, left, came back), skip straight to the OTP step like Auth.jsx's
  // form does, instead of re-asking intent.
  useEffect(() => {
    if (user && !user.isVerified) {
      setPendingEmail(user.email || '');
      bot(t('Welcome back! We sent a verification code to {email}. What\'s the 4-digit code?', { email: user.email }));
      setStep(STEPS.VERIFY_OTP);
    } else if (user && user.isVerified) {
      navigate('/');
    } else {
      bot(t('Hi! I\'m the CircumUniverse assistant. Are you signing in or creating a new account?'));
      setStep(STEPS.INTENT);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  const chooseIntent = (choice) => {
    say(choice === 'login' ? t('Sign in') : t('Create an account'));
    if (choice === 'login') {
      bot(t('Sure — what\'s your email address?'));
      setStep(STEPS.LOGIN_EMAIL);
    } else {
      bot(t('Great, let\'s get you set up. What\'s your full name?'));
      setStep(STEPS.REG_NAME);
    }
  };

  const submitInput = async () => {
    const value = input.trim();
    if (!value || loading) return;

    if (step === STEPS.LOGIN_EMAIL) {
      say(value);
      setPendingEmail(value);
      setInput('');
      bot(t('And your password?'));
      setStep(STEPS.LOGIN_PASSWORD);
      return;
    }

    if (step === STEPS.LOGIN_PASSWORD) {
      say('•'.repeat(value.length));
      setInput('');
      setLoading(true);
      const res = await login(pendingEmail, value);
      setLoading(false);
      if (!res.success) {
        bot(t('{message} Try your password again, or type "forgot password".', { message: res.message }));
        return;
      }
      if (res.requiresTwoFactor) {
        bot(t('This account needs a second step — we sent a login code to {email}. What\'s the code?', { email: res.email }));
        setStep(STEPS.LOGIN_2FA);
        return;
      }
      bot(t('You\'re in! Redirecting you now...'));
      setStep(STEPS.DONE);
      return;
    }

    if (step === STEPS.LOGIN_2FA) {
      const code = value.replace(/\D/g, '');
      if (code.length !== 4) {
        bot(t('The code is exactly 4 digits.'));
        return;
      }
      say(code);
      setInput('');
      setLoading(true);
      const res = await verifyLoginOtp(pendingEmail, code);
      setLoading(false);
      if (!res.success) {
        bot(t('{message} Try the code again.', { message: res.message }));
        return;
      }
      bot(t('You\'re in! Redirecting you now...'));
      setStep(STEPS.DONE);
      return;
    }

    if (step === STEPS.REG_NAME) {
      if (!value || value.length > 100) {
        bot(t('Please enter a valid name (up to 100 characters).'));
        return;
      }
      say(value);
      setPendingName(value);
      setInput('');
      bot(t('Thanks {name}! What\'s your 10-digit Indian mobile number?', { name: value }));
      setStep(STEPS.REG_PHONE);
      return;
    }

    if (step === STEPS.REG_PHONE) {
      const digits = value.replace(/\D/g, '');
      if (!isValidMobileNumber(digits, PHONE_COUNTRY)) {
        bot(t('{error} Outside India? Switch to Form above instead.', { error: mobileErrorMessage(PHONE_COUNTRY, 'India') }));
        return;
      }
      say(digits);
      setPendingPhone(digits);
      setInput('');
      bot(t('Got it. What\'s your email address?'));
      setStep(STEPS.REG_EMAIL);
      return;
    }

    if (step === STEPS.REG_EMAIL) {
      say(value);
      setPendingEmail(value);
      setInput('');
      bot(t('Now pick a password. {policy}', { policy: t(PASSWORD_POLICY_MESSAGE) }));
      setStep(STEPS.REG_PASSWORD);
      return;
    }

    if (step === STEPS.REG_PASSWORD) {
      if (!isStrongPassword(value)) {
        bot(t(PASSWORD_POLICY_MESSAGE));
        return;
      }
      say('•'.repeat(value.length));
      setPendingPassword(value);
      setInput('');
      bot(t('Type it again to confirm.'));
      setStep(STEPS.REG_CONFIRM);
      return;
    }

    if (step === STEPS.REG_CONFIRM) {
      say('•'.repeat(value.length));
      setInput('');
      if (value !== pendingPassword) {
        bot(t('Those don\'t match. Please type your password again.'));
        setStep(STEPS.REG_PASSWORD);
        return;
      }
      setLoading(true);
      const res = await register({
        name: pendingName,
        email: pendingEmail,
        phone: pendingPhone,
        phoneCountry: PHONE_COUNTRY,
        password: pendingPassword,
      });
      setLoading(false);
      if (!res.success) {
        // Backend flags whichever field collided — route back to that
        // specific step instead of always re-asking for email, which
        // leaves a phone-number collision unfixable in a loop.
        if (/mobile number/i.test(res.message)) {
          bot(t('{message} What\'s a different mobile number?', { message: res.message }));
          setStep(STEPS.REG_PHONE);
        } else {
          bot(t('{message} What\'s a different email address?', { message: res.message }));
          setStep(STEPS.REG_EMAIL);
        }
        return;
      }
      bot(t('Account created! We sent a 4-digit verification code to {email}. What\'s the code?', { email: pendingEmail }));
      setStep(STEPS.VERIFY_OTP);
      return;
    }

    if (step === STEPS.VERIFY_OTP) {
      const otp = value.replace(/\D/g, '');
      if (otp.length !== 4) {
        bot(t('The code is exactly 4 digits.'));
        return;
      }
      say(otp);
      setInput('');
      setLoading(true);
      const res = await verifyEmail(otp);
      setLoading(false);
      if (!res.success) {
        bot(t('{message} Try the code again.', { message: res.message }));
        return;
      }
      bot(t('Email verified! Redirecting you now...'));
      setStep(STEPS.DONE);
      return;
    }

    if (step === STEPS.FORGOT_EMAIL) {
      say(value);
      setPendingEmail(value);
      setInput('');
      setLoading(true);
      const res = await forgotPassword(value);
      setLoading(false);
      if (!res.success) {
        bot(t('{message} Try that email again.', { message: res.message }));
        return;
      }
      bot(t('{message} What\'s the 4-digit code?', { message: res.message }));
      setStep(STEPS.RESET_OTP);
      return;
    }

    if (step === STEPS.RESET_OTP) {
      const otp = value.replace(/\D/g, '');
      if (otp.length !== 4) {
        bot(t('The code is exactly 4 digits.'));
        return;
      }
      say(otp);
      setPendingOtp(otp);
      setInput('');
      bot(t('Now choose a new password. {policy}', { policy: t(PASSWORD_POLICY_MESSAGE) }));
      setStep(STEPS.RESET_PASSWORD);
      return;
    }

    if (step === STEPS.RESET_PASSWORD) {
      if (!isStrongPassword(value)) {
        bot(t(PASSWORD_POLICY_MESSAGE));
        return;
      }
      say('•'.repeat(value.length));
      setInput('');
      setPendingPassword(value);
      bot(t('Type it again to confirm.'));
      setStep(STEPS.RESET_CONFIRM);
      return;
    }

    if (step === STEPS.RESET_CONFIRM) {
      say('•'.repeat(value.length));
      setInput('');
      if (value !== pendingPassword) {
        bot(t('Those don\'t match. Please type your new password again.'));
        setStep(STEPS.RESET_PASSWORD);
        return;
      }
      setLoading(true);
      const res = await resetPassword(pendingEmail, pendingOtp, pendingPassword);
      setLoading(false);
      if (!res.success) {
        bot(t('{message} Let\'s start over — what\'s the code?', { message: res.message }));
        setStep(STEPS.RESET_OTP);
        return;
      }
      bot(t('Password updated! You can sign in now — what\'s your password?'));
      setStep(STEPS.LOGIN_PASSWORD);
      return;
    }
  };

  const startForgotPassword = () => {
    say(t('Forgot password'));
    bot(pendingEmail ? t('Sending a code to {email}...', { email: pendingEmail }) : t("What's your email address?"));
    setInput('');
    if (pendingEmail) {
      setLoading(true);
      forgotPassword(pendingEmail).then((res) => {
        setLoading(false);
        if (!res.success) {
          bot(t('{message} What\'s your email address?', { message: res.message }));
          setStep(STEPS.FORGOT_EMAIL);
          return;
        }
        bot(t('{message} What\'s the 4-digit code?', { message: res.message }));
        setStep(STEPS.RESET_OTP);
      });
    } else {
      setStep(STEPS.FORGOT_EMAIL);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitInput();
    }
  };

  const isPasswordStep = [
    STEPS.LOGIN_PASSWORD,
    STEPS.REG_PASSWORD,
    STEPS.REG_CONFIRM,
    STEPS.RESET_PASSWORD,
    STEPS.RESET_CONFIRM,
  ].includes(step);
  const isOtpStep = [STEPS.VERIFY_OTP, STEPS.RESET_OTP, STEPS.LOGIN_2FA].includes(step);
  const placeholderFor = () => {
    if (step === STEPS.LOGIN_EMAIL || step === STEPS.REG_EMAIL || step === STEPS.FORGOT_EMAIL) return 'user@example.com';
    if (step === STEPS.REG_PHONE) return mobilePlaceholder(PHONE_COUNTRY) ? `${t('e.g.')} ${mobilePlaceholder(PHONE_COUNTRY)}` : t('Mobile number');
    if (isOtpStep) return t('4-digit code');
    if (isPasswordStep) return '••••••••';
    if (step === STEPS.REG_NAME) return t('Your full name');
    return t('Type a message...');
  };

  return (
    <div className="flex flex-col h-[520px] bg-white rounded-xl border border-gray-100">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((m) => (
          <div key={m.id} className={`flex items-end gap-2 ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.from === 'bot' && (
              <div className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                m.from === 'user'
                  ? 'bg-primary text-white rounded-br-sm'
                  : 'bg-gray-100 text-gray-800 rounded-bl-sm'
              }`}
            >
              {m.text}
            </div>
            {m.from === 'user' && (
              <div className="w-7 h-7 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center shrink-0">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 justify-start">
            <div className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <div className="bg-gray-100 text-gray-500 px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm">{t('Typing...')}</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-100 p-3">
        {step === STEPS.INTENT ? (
          <div className="flex gap-2">
            <button
              onClick={() => chooseIntent('login')}
              className="flex-1 py-2.5 rounded-lg border border-primary text-primary font-semibold hover:bg-primary-tint transition-colors"
            >
              {t('Sign In')}
            </button>
            <button
              onClick={() => chooseIntent('register')}
              className="flex-1 py-2.5 rounded-lg bg-primary text-white font-semibold hover:bg-primary-hover transition-colors"
            >
              {t('Create Account')}
            </button>
          </div>
        ) : step === STEPS.DONE ? (
          <div className="text-center text-sm text-gray-400 py-2">{t('Redirecting...')}</div>
        ) : (
          <>
            {step === STEPS.LOGIN_PASSWORD && (
              <button
                type="button"
                onClick={startForgotPassword}
                className="text-xs font-medium text-primary hover:underline mb-2"
              >
                {t('Forgot password?')}
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  ref={inputRef}
                  type={isPasswordStep && !showPassword ? 'password' : 'text'}
                  inputMode={isOtpStep ? 'numeric' : undefined}
                  maxLength={isOtpStep ? 4 : undefined}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                  placeholder={placeholderFor()}
                  className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden transition-all disabled:bg-gray-50"
                />
                {isPasswordStep && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
              </div>
              <button
                onClick={submitInput}
                disabled={loading || !input.trim()}
                aria-label={t('Send')}
                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg bg-primary text-white disabled:bg-gray-300 hover:bg-primary-hover transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
