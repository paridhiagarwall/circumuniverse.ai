import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../lib/passwordRules';
import { isValidMobileNumber, mobileErrorMessage } from '../lib/phoneValidation';
import { Send, Bot } from 'lucide-react';

// Scripted, rule-based only — no LLM call. Fixed decision tree over the same
// fields/validators the static register form used, plus a small FAQ lookup
// so a question typed mid-flow doesn't get swallowed as a bad field answer.
const PHONE_COUNTRY = 'IN'; // Chat flow is free-text-only; the static Sign In
// form still offers the full country picker for the rare non-Indian signup.

const FAQ = [
  { keywords: ['password rule', 'password require', 'password policy'], answer: PASSWORD_POLICY_MESSAGE },
  { keywords: ['why phone', 'why do you need my number', 'phone number', 'mobile number'], answer: "We use your mobile number to share delivery and order updates — never for spam." },
  { keywords: ['otp', 'verification code', "didn't receive", 'did not receive', 'code not'], answer: "In this environment the verification code is always 0000. In production it's emailed to you — check spam if it doesn't arrive." },
  { keywords: ['custom requirement', 'not in catalogue', 'not in the catalogue'], answer: "Can't find a product in our catalogue? After signing up you can describe what you need — our team will send you a price quote before you pay." },
  { keywords: ['order now', 'order later', 'order for later'], answer: '"Order Now" is for immediate dispatch; "Order for Later" lets you schedule an order for a future date.' },
  { keywords: ['privacy', 'data safe', 'safe with you'], answer: "Your details are only used to run your account and deliver your orders — we don't sell or share them." },
  { keywords: ['help', 'what can you do', 'what can you ask'], answer: 'Ask me about password rules, why we need your phone number, custom requirements, or order timing — or just answer my questions to create your account.' },
];

function findFaqAnswer(text) {
  const lower = text.toLowerCase();
  const hit = FAQ.find(({ keywords }) => keywords.some((k) => lower.includes(k)));
  return hit ? hit.answer : null;
}

const ONBOARDING_MESSAGES = [
  "You're all set! A couple of things before you go:",
  'Browse categories or search on the Home page to find products — add items to your cart as you go.',
  '"Order Now" ships immediately; "Order for Later" lets you schedule a future date at checkout.',
  "Can't find something? Use \"Need Something Custom?\" on Home to describe it — our team will send you a quote to accept before you pay.",
  'Track every order, its payment status and delivery in My Orders.',
];

let msgId = 0;
const nextId = () => `m${++msgId}`;

export default function SignupChatbot({ onSwitchToLogin }) {
  const [messages, setMessages] = useState([]);
  const [phase, setPhase] = useState('collecting'); // collecting | review | submitting | otp | onboarding
  const [step, setStep] = useState('name'); // name | phone | email | password | confirmPassword
  const [values, setValues] = useState({ name: '', phone: '', email: '', password: '', confirmPassword: '' });
  const [inputValue, setInputValue] = useState('');
  const [botTyping, setBotTyping] = useState(false);
  const bottomRef = useRef(null);
  const introSent = useRef(false);
  const { register, verifyEmail } = useAuth();
  const navigate = useNavigate();

  const addMessage = (from, text) => setMessages((m) => [...m, { id: nextId(), from, text }]);

  const say = (text, delay = 400) => new Promise((resolve) => {
    setBotTyping(true);
    setTimeout(() => {
      setBotTyping(false);
      addMessage('bot', text);
      resolve();
    }, delay);
  });

  useEffect(() => {
    // Guards against React StrictMode's double-invoked mount effect in dev,
    // which would otherwise queue the intro message twice.
    if (introSent.current) return;
    introSent.current = true;
    say("Hi! I'll help you create your account. What's your full name?", 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, botTyping]);

  const stepPrompt = (s) => ({
    name: "What's your full name?",
    phone: 'Thanks! What\'s your mobile number? (10 digits, we\'ll assume India +91)',
    email: "And your email address?",
    password: `Now pick a password. ${PASSWORD_POLICY_MESSAGE}`,
    confirmPassword: 'Type your password again to confirm it.',
  }[s]);

  const askReview = async () => {
    setPhase('review');
    await say(
      `Here's what I have:\nName: ${values.name}\nPhone: +91 ${values.phone}\nEmail: ${values.email}\n\nLook right?`
    );
  };

  const advanceAfter = async (field, value) => {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);
    const order = ['name', 'phone', 'email', 'password', 'confirmPassword'];
    const idx = order.indexOf(field);
    const next = order[idx + 1];
    if (!next) {
      // confirmPassword just answered — but review needs the fresh values,
      // not the (stale, pre-set) closure copy of `values`.
      setPhase('review');
      await say(
        `Here's what I have:\nName: ${nextValues.name}\nPhone: +91 ${nextValues.phone}\nEmail: ${nextValues.email}\n\nLook right?`
      );
      return;
    }
    setStep(next);
    await say(stepPrompt(next));
  };

  const handleFieldAnswer = async (text) => {
    if (step === 'name') {
      const clean = text.trim();
      if (!clean || clean.length > 100) {
        return say('Please enter a valid name (up to 100 characters).');
      }
      return advanceAfter('name', clean);
    }
    if (step === 'phone') {
      const clean = text.trim().replace(/\D/g, '');
      if (!isValidMobileNumber(clean, PHONE_COUNTRY)) {
        return say(mobileErrorMessage(PHONE_COUNTRY, 'India'));
      }
      return advanceAfter('phone', clean);
    }
    if (step === 'email') {
      const clean = text.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        return say("That doesn't look like a valid email address — try again?");
      }
      return advanceAfter('email', clean);
    }
    if (step === 'password') {
      if (!isStrongPassword(text)) {
        return say(PASSWORD_POLICY_MESSAGE);
      }
      return advanceAfter('password', text);
    }
    if (step === 'confirmPassword') {
      if (text !== values.password) {
        return say("Those passwords don't match — type your password again.");
      }
      return advanceAfter('confirmPassword', text);
    }
  };

  const submitRegister = async () => {
    setPhase('submitting');
    await say('Creating your account...', 200);
    const res = await register({
      name: values.name,
      email: values.email,
      phone: values.phone,
      phoneCountry: PHONE_COUNTRY,
      password: values.password,
    });
    if (!res.success) {
      await say(`Something went wrong: ${res.message}`);
      setPhase('review');
      return;
    }
    await say("You're registered! I've sent a 4-digit verification code to your email.");
    await say('Development code is always 0000 — enter it below.');
    setPhase('otp');
  };

  const handleOtpAnswer = async (text) => {
    const digits = text.trim().replace(/\D/g, '');
    if (digits.length !== 4) {
      return say('The code is exactly 4 digits — try again?');
    }
    setPhase('submitting');
    const res = await verifyEmail(digits);
    if (!res.success) {
      await say(res.message || "That code didn't work — try again?");
      setPhase('otp');
      return;
    }
    setPhase('onboarding');
    for (const msg of ONBOARDING_MESSAGES) {
      // eslint-disable-next-line no-await-in-loop
      await say(msg, 500);
    }
  };

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text || phase === 'submitting') return;
    addMessage('user', text);
    setInputValue('');

    if (phase === 'collecting' || phase === 'review' || phase === 'otp') {
      const faq = findFaqAnswer(text);
      if (faq) {
        await say(faq);
        if (phase === 'review') await askReview();
        else if (phase === 'collecting') await say(stepPrompt(step), 250);
        else await say('Enter the 4-digit code when you\'re ready.', 250);
        return;
      }
    }

    if (phase === 'collecting') return handleFieldAnswer(text);
    if (phase === 'otp') return handleOtpAnswer(text);
    // phase === 'review' or 'onboarding': free text outside FAQ is a no-op —
    // those phases are driven by the quick-action buttons below.
    if (phase === 'review') {
      return say('Use the buttons below to confirm, or ask me a question.');
    }
  };

  const resetFlow = async () => {
    setValues({ name: '', phone: '', email: '', password: '', confirmPassword: '' });
    setStep('name');
    setPhase('collecting');
    await say("Let's start over — what's your full name?");
  };

  const showInput = phase !== 'onboarding' && phase !== 'submitting';

  return (
    <div className="flex flex-col h-[560px] max-h-[75vh]">
      <div className="flex items-center gap-2 pb-4 mb-4 border-b border-gray-100">
        <div className="w-9 h-9 rounded-full bg-[#0B5ED7] flex items-center justify-center shrink-0">
          <Bot className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="m-0 font-bold text-gray-900 text-sm">Signup Assistant</p>
          <p className="m-0 text-xs text-gray-400">Ask a question anytime, or just answer along</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.from === 'bot' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-line ${
              m.from === 'bot'
                ? 'bg-gray-100 text-gray-800 rounded-bl-sm'
                : 'bg-[#0B5ED7] text-white rounded-br-sm'
            }`}>
              {m.text}
            </div>
          </div>
        ))}
        {botTyping && (
          <div className="flex justify-start">
            <div className="bg-gray-100 text-gray-400 px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm">
              <span className="inline-flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" />
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {phase === 'review' && (
        <div className="flex gap-2 pt-3">
          <button type="button" onClick={submitRegister}
            className="flex-1 bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold text-sm py-2.5 rounded-lg transition-colors">
            Confirm & Create Account
          </button>
          <button type="button" onClick={resetFlow}
            className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            Start Over
          </button>
        </div>
      )}

      {phase === 'onboarding' && (
        <div className="pt-3">
          <button type="button" onClick={() => navigate('/')}
            className="w-full bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold text-sm py-2.5 rounded-lg transition-colors">
            Take me to Home
          </button>
        </div>
      )}

      {showInput && (
        <div className="flex items-center gap-2 pt-3">
          <input
            type={step === 'password' || step === 'confirmPassword' ? 'password' : 'text'}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
            placeholder={phase === 'otp' ? '4-digit code, or ask a question' : 'Type your answer, or ask a question'}
            className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none transition-all text-sm"
          />
          <button type="button" onClick={handleSend} aria-label="Send"
            className="w-10 h-10 shrink-0 rounded-lg bg-[#0B5ED7] hover:bg-[#083B8A] text-white flex items-center justify-center transition-colors">
            <Send className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-4 text-center pt-4 border-t border-gray-100">
        <p className="text-gray-600 text-sm">
          Already have an account?{' '}
          <button onClick={onSwitchToLogin} className="text-[#0B5ED7] font-bold hover:underline">
            Sign In
          </button>
        </p>
      </div>
    </div>
  );
}
