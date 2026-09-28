import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sparkles, X, Send, Check, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

// Circumly — the LLM assistant (backend: /api/circumly). Floats on every page
// once a verified customer is signed in, and greets them with onboarding until
// their profile is complete. The server validates and saves profile details;
// this component only renders the conversation and keeps AuthContext in sync.

// Pages where a floating button would collide with fixed UI or print output.
const HIDDEN_ON = ['/auth', '/checkout', '/invoice'];

// Total onboarding steps the server can report as missing (see getMissingFields).
const TOTAL_STEPS = 9;

const FIELD_LABELS = {
  name: 'Name', companyName: 'Company', businessType: 'Business type', gstNumber: 'GSTIN',
  addressLine: 'Address', village: 'Village', district: 'District', country: 'Country',
  state: 'State', city: 'City', pincode: 'PIN code', notificationPrefs: 'Notifications',
};

const storageKey = (userId) => `circumly_chat_${userId}`;
const autoOpenKey = (userId) => `circumly_auto_${userId}`;

// sessionStorage can throw (private windows, blocked storage) — the widget must
// work without it, just without remembering the conversation across reloads.
const readSession = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const writeSession = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* ignore */ } };

let msgId = 0;
const nextId = () => ++msgId;

export default function CircumlyWidget() {
  const { user, updateUser } = useAuth();
  const { pathname } = useLocation();
  const userId = user?.id;

  const [enabled, setEnabled] = useState(false);
  const [missing, setMissing] = useState(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const greetedRef = useRef(false);

  // Availability + completeness, once per signed-in user.
  useEffect(() => {
    setEnabled(false);
    setMissing(null);
    setMessages([]);
    greetedRef.current = false;
    if (!userId || !user.isVerified) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const status = await apiFetch('/circumly/status');
        if (cancelled || !status.enabled) return;
        setEnabled(true);
        setMissing(status.missing);
        const stored = readSession(storageKey(userId));
        if (stored) {
          try { setMessages(JSON.parse(stored)); greetedRef.current = true; } catch { /* ignore corrupt */ }
        }
        // Nudge once per browser session, never after they closed it or finished.
        if (!status.complete && !readSession(autoOpenKey(userId))) {
          writeSession(autoOpenKey(userId), '1');
          setOpen(true);
        }
      } catch {
        // Circumly is optional — a failed status check just hides it.
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, user?.isVerified]);

  useEffect(() => {
    if (userId && messages.length) writeSession(storageKey(userId), JSON.stringify(messages.slice(-40)));
  }, [messages, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  const send = useCallback(async (text, history) => {
    setLoading(true);
    try {
      const payload = history.slice(-19).map((m) => ({ role: m.from === 'user' ? 'user' : 'assistant', content: m.text }));
      if (text) payload.push({ role: 'user', content: text });
      const res = await apiFetch('/circumly/chat', { method: 'POST', body: JSON.stringify({ messages: payload }) });
      setMessages((m) => [...m, { id: nextId(), from: 'bot', text: res.reply, saved: res.saved, rejected: res.rejected }]);
      setMissing(res.missing);
      if (res.saved?.length) updateUser(res.user);
    } catch (err) {
      setMessages((m) => [...m, { id: nextId(), from: 'bot', text: err.message || 'Something went wrong. Please try again.', error: true }]);
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  // Greet the first time the panel opens with no conversation yet.
  useEffect(() => {
    if (open && enabled && !greetedRef.current) {
      greetedRef.current = true;
      // Nothing left to collect — a canned hello saves a model call per open.
      if (missing !== null && missing.length === 0) {
        setMessages([{ id: nextId(), from: 'bot', text: `Hi ${user?.name?.split(' ')[0] || 'there'}! Your profile is complete. Ask me anything about your orders, quotations or account.` }]);
      } else {
        send(null, []);
      }
    }
  }, [open, enabled, send, missing, user?.name]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, loading]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!enabled || HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const submit = () => {
    const text = input.trim();
    if (!text || loading) return;
    const history = messages.filter((m) => !m.error);
    setMessages((m) => [...m, { id: nextId(), from: 'user', text }]);
    setInput('');
    send(text, history);
  };

  const complete = missing !== null && missing.length === 0;
  const done = missing === null ? 0 : TOTAL_STEPS - missing.length;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Chat with Circumly"
          className="fixed z-[60] bottom-[80px] right-4 md:bottom-6 md:right-6 h-12 pl-3 pr-4 rounded-full bg-[#0B5ED7] text-white shadow-lg hover:bg-[#083B8A] transition-colors flex items-center gap-2 font-semibold text-sm"
        >
          <Sparkles className="h-5 w-5" />
          Circumly
          {!complete && missing !== null && (
            <span className="ml-1 min-w-5 h-5 px-1 rounded-full bg-white text-[#0B5ED7] text-xs flex items-center justify-center" aria-label={`${missing.length} profile steps left`}>
              {missing.length}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Circumly assistant"
          className="fixed z-[60] inset-x-3 bottom-[80px] md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px] h-[70vh] max-h-[560px] flex flex-col bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
        >
          <div className="bg-[#0B5ED7] text-white px-4 py-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold leading-tight">Circumly</div>
              <div className="text-xs text-blue-100">
                {complete ? 'Profile complete' : `Setting up your profile · ${done}/${TOTAL_STEPS}`}
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Circumly" className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
          {!complete && missing !== null && (
            <div className="h-1 bg-blue-100" aria-hidden="true">
              <div className="h-1 bg-[#083B8A] transition-all" style={{ width: `${(done / TOTAL_STEPS) * 100}%` }} />
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col gap-1.5 ${m.from === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                    m.from === 'user'
                      ? 'bg-[#0B5ED7] text-white rounded-br-sm'
                      : m.error ? 'bg-red-50 text-red-700 rounded-bl-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.saved?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {m.saved.map((f) => (
                      <span key={f} className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-700 rounded-full px-2 py-0.5">
                        <Check className="h-3 w-3" />{FIELD_LABELS[f] || f} saved
                      </span>
                    ))}
                  </div>
                )}
                {m.rejected?.length > 0 && (
                  <div className="flex flex-col gap-1">
                    {m.rejected.map((r) => (
                      <span key={r.field} className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 rounded-lg px-2 py-1">
                        <AlertCircle className="h-3 w-3 shrink-0" />{FIELD_LABELS[r.field] || r.field}: {r.message}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 text-gray-500 px-3.5 py-2.5 rounded-2xl rounded-bl-sm text-sm">Circumly is typing…</div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-100 p-3">
            {complete && (
              <Link to="/account" onClick={() => setOpen(false)} className="block text-center text-xs font-medium text-[#0B5ED7] hover:underline mb-2">
                Review or edit your details in Account Settings
              </Link>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                maxLength={1000}
                disabled={loading}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                placeholder="Type your answer…"
                aria-label="Message Circumly"
                className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent outline-none disabled:bg-gray-50"
              />
              <button
                type="button"
                onClick={submit}
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg bg-[#0B5ED7] text-white disabled:bg-gray-300 hover:bg-[#083B8A] transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
