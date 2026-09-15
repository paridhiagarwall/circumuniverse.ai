import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { isValidMobileNumber, mobilePlaceholder, mobileErrorMessage } from '../lib/phoneValidation';
import { Bot, User, Send, Eye, EyeOff } from 'lucide-react';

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
      bot(`Welcome back! We sent a verification code to ${user.email}. What's the 4-digit code?`);
      setStep(STEPS.VERIFY_OTP);
    } else if (user && user.isVerified) {
      navigate('/');
    } else {
      bot("Hi! I'm the SNE Platform assistant. Are you signing in or creating a new account?");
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
    say(choice === 'login' ? 'Sign in' : 'Create an account');
    if (choice === 'login') {
      bot("Sure — what's your email address?");
      setStep(STEPS.LOGIN_EMAIL);
    } else {
      bot("Great, let's get you set up. What's your full name?");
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
      bot('And your password?');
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
        bot(`${res.message} Try your password again, or type "forgot password".`);
        return;
      }
      if (res.requiresTwoFactor) {
        bot(`This account needs a second step — we sent a login code to ${res.email}. What's the code?`);
        setStep(STEPS.LOGIN_2FA);
        return;
      }
      bot("You're in! Redirecting you now...");
      setStep(STEPS.DONE);
      return;
    }

    if (step === STEPS.LOGIN_2FA) {
      const code = value.replace(/\D/g, '');
      if (code.length !== 4) {
        bot('The code is exactly 4 digits.');
        return;
      }
      say(code);
      setInput('');
      setLoading(true);
      const res = await verifyLoginOtp(pendingEmail, code);
      setLoading(false);
      if (!res.success) {
        bot(`${res.message} Try the code again.`);
        return;
      }
      bot("You're in! Redirecting you now...");
      setStep(STEPS.DONE);
      return;
    }

    if (step === STEPS.REG_NAME) {
      if (!value || value.length > 100) {
        bot('Please enter a valid name (up to 100 characters).');
        return;
      }
      say(value);
      setPendingName(value);
      setInput('');
      bot(`Thanks ${value}! What's your 10-digit Indian mobile number?`);
      setStep(STEPS.REG_PHONE);
      return;
    }

    if (step === STEPS.REG_PHONE) {
      const digits = value.replace(/\D/g, '');
      if (!isValidMobileNumber(digits, PHONE_COUNTRY)) {
        bot(`${mobileErrorMessage(PHONE_COUNTRY, 'India')} Outside India? Switch to Form above instead.`);
        return;
      }
      say(digits);
      setPendingPhone(digits);
      setInput('');
      bot("Got it. What's your email address?");
      setStep(STEPS.REG_EMAIL);
      return;
    }

    if (step === STEPS.REG_EMAIL) {
      say(value);
      setPendingEmail(value);
      setInput('');
      bot(`Now pick a password. ${PASSWORD_POLICY_MESSAGE}`);
      setStep(STEPS.REG_PASSWORD);
      return;
    }

    if (step === STEPS.REG_PASSWORD) {
      if (!isStrongPassword(value)) {
        bot(PASSWORD_POLICY_MESSAGE);
        return;
      }
      say('•'.repeat(value.length));
      setPendingPassword(value);
      setInput('');
      bot('Type it again to confirm.');
      setStep(STEPS.REG_CONFIRM);
      return;
    }

    if (step === STEPS.REG_CONFIRM) {
      say('•'.repeat(value.length));
      setInput('');
      if (value !== pendingPassword) {
        bot("Those don't match. Please type your password again.");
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
          bot(`${res.message} What's a different mobile number?`);
          setStep(STEPS.REG_PHONE);
        } else {
          bot(`${res.message} What's a different email address?`);
          setStep(STEPS.REG_EMAIL);
        }
        return;
      }
      bot(`Account created! We sent a 4-digit verification code to ${pendingEmail}. What's the code?`);
      setStep(STEPS.VERIFY_OTP);
      return;
    }

    if (step === STEPS.VERIFY_OTP) {
      const otp = value.replace(/\D/g, '');
      if (otp.length !== 4) {
        bot('The code is exactly 4 digits.');
        return;
      }
      say(otp);
      setInput('');
      setLoading(true);
      const res = await verifyEmail(otp);
      setLoading(false);
      if (!res.success) {
        bot(`${res.message} Try the code again.`);
        return;
      }
      bot('Email verified! Redirecting you now...');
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
        bot(`${res.message} Try that email again.`);
        return;
      }
      bot(`${res.message} What's the 4-digit code?`);
      setStep(STEPS.RESET_OTP);
      return;
    }

    if (step === STEPS.RESET_OTP) {
      const otp = value.replace(/\D/g, '');
      if (otp.length !== 4) {
        bot('The code is exactly 4 digits.');
        return;
      }
      say(otp);
      setPendingOtp(otp);
      setInput('');
      bot(`Now choose a new password. ${PASSWORD_POLICY_MESSAGE}`);
      setStep(STEPS.RESET_PASSWORD);
      return;
    }

    if (step === STEPS.RESET_PASSWORD) {
      if (!isStrongPassword(value)) {
        bot(PASSWORD_POLICY_MESSAGE);
        return;
      }
      say('•'.repeat(value.length));
      setInput('');
      setPendingPassword(value);
      bot('Type it again to confirm.');
      setStep(STEPS.RESET_CONFIRM);
      return;
    }

    if (step === STEPS.RESET_CONFIRM) {
      say('•'.repeat(value.length));
      setInput('');
      if (value !== pendingPassword) {
        bot("Those don't match. Please type your new password again.");
        setStep(STEPS.RESET_PASSWORD);
        return;
      }
      setLoading(true);
      const res = await resetPassword(pendingEmail, pendingOtp, pendingPassword);
      setLoading(false);
      if (!res.success) {
        bot(`${res.message} Let's start over — what's the code?`);
        setStep(STEPS.RESET_OTP);
        return;
      }
      bot('Password updated! You can sign in now — what\'s your password?');
      setStep(STEPS.LOGIN_PASSWORD);
      return;
    }
  };

  const startForgotPassword = () => {
    say('Forgot password');
    bot(pendingEmail ? `Sending a code to ${pendingEmail}...` : "What's your email address?");
    setInput('');
    if (pendingEmail) {
      setLoading(true);
      forgotPassword(pendingEmail).then((res) => {
        setLoading(false);
        if (!res.success) {
          bot(`${res.message} What's your email address?`);
          setStep(STEPS.FORGOT_EMAIL);
          return;
        }
        bot(`${res.message} What's the 4-digit code?`);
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
    if (step === STEPS.REG_PHONE) return mobilePlaceholder(PHONE_COUNTRY) ? `e.g. ${mobilePlaceholder(PHONE_COUNTRY)}` : 'Mobile number';
    if (isOtpStep) return '4-digit code';
    if (isPasswordStep) return '••••••••';
    if (step === STEPS.REG_NAME) return 'Your full name';
    return 'Type a message...';
  };

  return (
    <div className="flex flex-col h-[520px] bg-white rounded-xl border border-gray-100">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((m) => (
          <div key={m.id} className={`flex items-end gap-2 ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.from === 'bot' && (
              <div className="w-7 h-7 rounded-full bg-[#0B5ED7] text-white flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                m.from === 'user'
                  ? 'bg-[#0B5ED7] text-white rounded-br-sm'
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
            <div className="w-7 h-7 rounded-full bg-[#0B5ED7] text-white flex items-center justify-center shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <div className="bg-gray-100 text-gray-500 px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm">Typing...</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-100 p-3">
        {step === STEPS.INTENT ? (
          <div className="flex gap-2">
            <button
              onClick={() => chooseIntent('login')}
              className="flex-1 py-2.5 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] font-semibold hover:bg-blue-50 transition-colors"
            >
              Sign In
            </button>
            <button
              onClick={() => chooseIntent('register')}
              className="flex-1 py-2.5 rounded-lg bg-[#0B5ED7] text-white font-semibold hover:bg-[#083B8A] transition-colors"
            >
              Create Account
            </button>
          </div>
        ) : step === STEPS.DONE ? (
          <div className="text-center text-sm text-gray-400 py-2">Redirecting...</div>
        ) : (
          <>
            {step === STEPS.LOGIN_PASSWORD && (
              <button
                type="button"
                onClick={startForgotPassword}
                className="text-xs font-medium text-[#0B5ED7] hover:underline mb-2"
              >
                Forgot password?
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
                  className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all disabled:bg-gray-50"
                />
                {isPasswordStep && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
              </div>
              <button
                onClick={submitInput}
                disabled={loading || !input.trim()}
                aria-label="Send"
                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg bg-[#0B5ED7] text-white disabled:bg-gray-300 hover:bg-[#083B8A] transition-colors"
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
