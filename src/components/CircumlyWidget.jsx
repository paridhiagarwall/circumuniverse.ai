import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, X, ArrowUp, Check, AlertCircle, Maximize2, Minimize2,
  Ellipsis, Mail, Volume2, Smile, ThumbsUp, ThumbsDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';

// Circumly — the LLM assistant (backend: /api/circumly). Floats on every page
// once a verified customer is signed in, and greets them with onboarding until
// their profile is complete. The server validates and saves profile details;
// this component only renders the conversation and keeps AuthContext in sync.
//
// Layout follows chatbot.com's widget. Compact: a name pill floating above a
// white card, with round controls outside it. Expanded: a large grey card with
// the controls inside, a centred agent pill, avatar + plain-text replies, and
// the recommended answers wrapped in a white card. Both share the agent card
// (thumbs rating + comment), the ⋯ menu (email transcript, sounds), the emoji
// picker, quick-reply pills, "Read" receipts and hover timestamps.

// Pages where a floating button would collide with fixed UI or print output.
const HIDDEN_ON = ['/auth', '/checkout', '/invoice'];

// Total onboarding steps the server can report as missing (see getMissingFields).
const TOTAL_STEPS = 9;

const FIELD_LABELS = {
  name: 'Name', companyName: 'Company', businessType: 'Business type', gstNumber: 'GSTIN',
  addressLine: 'Address', village: 'Village', district: 'District', country: 'Country',
  state: 'State', city: 'City', pincode: 'PIN code', notificationPrefs: 'Notifications',
};

// Keep in sync with BUSINESS_TYPES in backend/utils/profileFields.js.
const BUSINESS_TYPES = ['Garage / Workshop', 'Dealer / Retailer', 'Fleet / Transport', 'Manufacturer', 'Distributor / Wholesaler', 'Other'];

const EMOJIS = ['🙂', '😄', '😂', '😊', '😍', '😐', '😕', '😒', '😢', '😭', '🎉', '❤️', '👌', '👍', '👎', '🙏'];

// One-tap answers for the question Circumly is asking next. Derived from the
// server's ordered `missing` list, so they always match the current question.
const quickRepliesFor = (missing) => {
  if (missing === null) return [];
  if (missing.length === 0) {
    return [{ label: 'Where is my order?', primary: true }, { label: 'How do I request a quotation?' }];
  }
  switch (missing[0]) {
    case 'businessType': return BUSINESS_TYPES.map((label) => ({ label }));
    case 'gstNumber': return [{ label: "I don't have a GSTIN", primary: true }];
    case 'notificationPrefs': return [{ label: 'Keep all on', primary: true }, { label: 'Turn off SMS alerts' }];
    default: return [];
  }
};

// Panel sizing. Compact and expanded are presets; dragging the resize handle
// switches to a custom size. Anchored bottom-right, so growth is up and left.
const PRESETS = { compact: { w: 380, h: 560 }, expanded: { w: 760, h: 820 } };
const MIN_SIZE = { w: 320, h: 400 };
const DESKTOP_BREAKPOINT = 768;
const KEY_STEP = 24;
const SIZE_KEY = 'circumly_size';
const SOUND_KEY = 'circumly_sound';
const CONSENT_KEY = 'circumly_consent';

const storageKey = (userId) => `circumly_chat_${userId}`;
const autoOpenKey = (userId) => `circumly_auto_${userId}`;

// Storage can throw (private windows, blocked storage) — the widget must work
// without it, just without remembering things.
const readSession = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const writeSession = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* ignore */ } };
const readLocal = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writeLocal = (key, value) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } };

const readSize = () => {
  try {
    const s = JSON.parse(readLocal(SIZE_KEY));
    if (s && ['compact', 'expanded', 'custom'].includes(s.mode) && Number.isFinite(s.w) && Number.isFinite(s.h)) return s;
  } catch { /* ignore */ }
  return { mode: 'compact', w: PRESETS.compact.w, h: PRESETS.compact.h };
};

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const formatTime = (at) => (at ? new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

// Short two-note chime for new replies, synthesised so there is no audio file
// to ship. Browsers may refuse to start audio before any user gesture — the
// customer has always clicked or typed by the time a reply arrives.
const playChime = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.setValueAtTime(880, t + 0.09);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
    osc.onended = () => ctx.close();
  } catch { /* sound is optional */ }
};

let msgId = 0;
const nextId = () => ++msgId;

function Avatar({ size = 32, online = false, className = '' }) {
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      <div className="w-full h-full rounded-full bg-black text-yellow-300 flex items-center justify-center">
        <Sparkles style={{ width: size * 0.5, height: size * 0.5 }} />
      </div>
      {online && <span className="absolute top-0 right-0 w-3 h-3 rounded-full bg-green-600 border-2 border-white" aria-hidden="true" />}
    </div>
  );
}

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
  const [size, setSize] = useState(readSize);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [popover, setPopover] = useState(null); // 'menu' | 'agent' | 'emoji' | null
  const [soundOn, setSoundOn] = useState(() => readLocal(SOUND_KEY) !== 'off');
  const [consentDismissed, setConsentDismissed] = useState(() => readLocal(CONSENT_KEY) === '1');
  const [rating, setRating] = useState(null); // { value, id, stage: 'comment' | 'done' }
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef(null);
  const lastMsgRef = useRef(null);
  const inputRef = useRef(null);
  const greetedRef = useRef(false);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => { writeLocal(SIZE_KEY, JSON.stringify(size)); }, [size]);

  const addSystem = useCallback((text) => {
    setMessages((m) => [...m, { id: nextId(), from: 'system', text, at: Date.now() }]);
  }, []);

  // Availability + completeness, once per signed-in user.
  useEffect(() => {
    setEnabled(false);
    setMissing(null);
    setMessages([]);
    setRating(null);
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

  // A new bot reply scrolls to its top so the question is always visible (the
  // panel can be short on phones); everything else follows the bottom.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!loading && last?.from === 'bot' && lastMsgRef.current) {
      lastMsgRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open, size]);

  const send = useCallback(async (text, history) => {
    setLoading(true);
    try {
      // 19 history + the new message = the 20 turns the server keeps.
      const payload = history.slice(-19).map((m) => ({ role: m.from === 'user' ? 'user' : 'assistant', content: m.text }));
      if (text) payload.push({ role: 'user', content: text });
      const res = await apiFetch('/circumly/chat', { method: 'POST', body: JSON.stringify({ messages: payload }) });
      setMessages((m) => [...m, { id: nextId(), from: 'bot', text: res.reply, saved: res.saved, rejected: res.rejected, at: Date.now() }]);
      setMissing(res.missing);
      if (res.saved?.length) updateUser(res.user);
      if (soundOn) playChime();
    } catch (err) {
      setMessages((m) => [...m, { id: nextId(), from: 'bot', text: err.message || 'Something went wrong. Please try again.', error: true, at: Date.now() }]);
    } finally {
      setLoading(false);
    }
  }, [updateUser, soundOn]);

  // Greet the first time the panel opens with no conversation yet.
  useEffect(() => {
    if (open && enabled && !greetedRef.current) {
      greetedRef.current = true;
      // Nothing left to collect — a canned hello saves a model call per open.
      if (missing !== null && missing.length === 0) {
        setMessages([{ id: nextId(), from: 'bot', text: `Hi ${user?.name?.split(' ')[0] || 'there'}! Your profile is complete. Ask me anything about your orders, quotations or account.`, at: Date.now() }]);
      } else {
        send(null, []);
      }
    }
  }, [open, enabled, send, missing, user?.name]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, loading]);

  // Escape closes an open popover first, then the panel.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (popover) setPopover(null);
      else setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, popover]);

  // Click outside a popover (and its toggle) closes it.
  useEffect(() => {
    if (!popover) return undefined;
    const onDown = (e) => { if (!e.target.closest('[data-circumly-popover]')) setPopover(null); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [popover]);

  if (!enabled || HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  // Effective panel size for this viewport. On phones the panel always spans
  // the screen width above the bottom nav; only the height varies.
  const isDesktop = viewport.w >= DESKTOP_BREAKPOINT;
  // Height leaves room for the site header (64px + margin) above the pill row
  // (~52px), plus the bottom offset (24px desktop, 80px above the mobile nav).
  const maxW = isDesktop ? viewport.w - 48 : viewport.w - 32;
  const maxH = isDesktop ? viewport.h - 148 : viewport.h - 204;
  const target = size.mode === 'custom' ? size : PRESETS[size.mode];
  const width = isDesktop ? clamp(target.w, Math.min(MIN_SIZE.w, maxW), maxW) : maxW;
  const height = clamp(
    isDesktop || size.mode !== 'compact' ? target.h : Math.min(target.h, viewport.h * 0.7),
    Math.min(MIN_SIZE.h, maxH),
    maxH,
  );
  const expanded = size.mode === 'expanded';

  const toggleExpanded = () => setSize(expanded
    ? { mode: 'compact', ...PRESETS.compact }
    : { mode: 'expanded', ...PRESETS.expanded });

  const startResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const move = (ev) => setSize({
      mode: 'custom',
      w: clamp(width + startX - ev.clientX, MIN_SIZE.w, maxW),
      h: clamp(height + startY - ev.clientY, MIN_SIZE.h, maxH),
    });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Keyboard equivalent of dragging: left/up grow the panel, right/down shrink it.
  const resizeWithKeys = (e) => {
    const delta = { ArrowLeft: [KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowRight: [-KEY_STEP, 0], ArrowDown: [0, -KEY_STEP] }[e.key];
    if (!delta) return;
    e.preventDefault();
    setSize({
      mode: 'custom',
      w: clamp(width + delta[0], MIN_SIZE.w, maxW),
      h: clamp(height + delta[1], MIN_SIZE.h, maxH),
    });
  };

  const chatTurns = messages.filter((m) => (m.from === 'user' || m.from === 'bot') && !m.error);

  const sendText = (raw) => {
    const text = raw.trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { id: nextId(), from: 'user', text, at: Date.now() }]);
    setInput('');
    setPopover(null);
    send(text, chatTurns);
  };

  const togglePopover = (name) => setPopover((p) => (p === name ? null : name));

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    writeLocal(SOUND_KEY, next ? 'on' : 'off');
  };

  const dismissConsent = () => {
    setConsentDismissed(true);
    writeLocal(CONSENT_KEY, '1');
  };

  const emailTranscript = async () => {
    if (busy || chatTurns.length === 0) return;
    setBusy(true);
    setPopover(null);
    try {
      const res = await apiFetch('/circumly/transcript', {
        method: 'POST',
        body: JSON.stringify({ messages: chatTurns.slice(-100).map((m) => ({ from: m.from, text: m.text })) }),
      });
      addSystem(res.message);
    } catch (err) {
      addSystem(err.message || "We couldn't send the transcript. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const rate = async (value) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch('/circumly/feedback', { method: 'POST', body: JSON.stringify({ rating: value }) });
      setRating({ value, id: res.id, stage: 'comment' });
      addSystem(`You rated Circumly as ${value}.`);
    } catch {
      addSystem("We couldn't save your rating. Please try again.");
      setPopover(null);
    } finally {
      setBusy(false);
    }
  };

  const submitComment = async () => {
    const text = comment.trim();
    if (!text || busy || !rating?.id) return;
    setBusy(true);
    try {
      await apiFetch(`/circumly/feedback/${rating.id}`, { method: 'PATCH', body: JSON.stringify({ comment: text }) });
      addSystem(`You left the following comment: ${text}`);
      setRating((r) => ({ ...r, stage: 'done' }));
      setComment('');
      setPopover(null);
    } catch {
      addSystem("We couldn't save your comment. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const complete = missing !== null && missing.length === 0;
  const done = missing === null ? 0 : TOTAL_STEPS - missing.length;
  const lastIndex = messages.length - 1;
  const lastMessage = messages[lastIndex];
  const quickReplies = !loading && lastMessage?.from === 'bot' && !lastMessage.error ? quickRepliesFor(missing) : [];
  const lastUserIndex = messages.reduce((acc, m, i) => (m.from === 'user' ? i : acc), -1);
  const chipClass = (q) => `px-4 py-2 rounded-full text-sm font-semibold text-white transition-colors ${
    q.primary ? 'bg-primary hover:bg-primary-hover' : 'bg-gray-900 hover:bg-black'
  }`;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Chat with Circumly"
        className="fixed z-60 bottom-[80px] right-4 md:bottom-6 md:right-6 w-14 h-14 rounded-full bg-primary text-white shadow-lg hover:bg-primary-hover transition-colors flex items-center justify-center"
      >
        <Sparkles className="h-6 w-6" />
        {!complete && missing !== null && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-xs font-semibold flex items-center justify-center" aria-label={`${missing.length} profile steps left`}>
            {missing.length}
          </span>
        )}
      </button>
    );
  }

  const roundButton = 'w-9 h-9 rounded-full bg-gray-200/90 text-gray-700 hover:bg-gray-300 transition-colors flex items-center justify-center shadow-xs';

  const agentPill = (
    <button
      type="button"
      data-circumly-popover
      onClick={() => togglePopover('agent')}
      aria-label="About Circumly"
      aria-expanded={popover === 'agent'}
      className="flex items-center gap-2 bg-white rounded-full pl-1.5 pr-4 py-1.5 shadow-md border border-gray-100 min-w-0 hover:shadow-lg transition-shadow"
    >
      <Avatar size={32} online />
      <span className="font-semibold text-sm text-gray-900">Circumly</span>
      <span className="text-xs text-gray-500 truncate">{complete ? 'Profile complete' : `${done}/${TOTAL_STEPS}`}</span>
    </button>
  );

  const expandButton = (
    <button
      type="button"
      onClick={toggleExpanded}
      aria-label={expanded ? 'Shrink chat window' : 'Expand chat window'}
      aria-pressed={expanded}
      className={roundButton}
    >
      {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
    </button>
  );

  const menuButton = (
    <button
      type="button"
      data-circumly-popover
      onClick={() => togglePopover('menu')}
      aria-label="More options"
      aria-haspopup="menu"
      aria-expanded={popover === 'menu'}
      className={roundButton}
    >
      <Ellipsis className="h-4 w-4" />
    </button>
  );

  const closeButton = (
    <button type="button" onClick={() => setOpen(false)} aria-label="Close Circumly" className={roundButton}>
      <X className="h-4 w-4" />
    </button>
  );

  const menuPopover = popover === 'menu' && (
    <div role="menu" data-circumly-popover className="absolute right-0 top-11 z-30 w-60 bg-white rounded-2xl shadow-xl border border-gray-100 p-2">
      <button
        type="button"
        role="menuitem"
        onClick={emailTranscript}
        disabled={busy || chatTurns.length === 0}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-900 hover:bg-gray-50 disabled:opacity-50 disabled:hover:bg-transparent"
      >
        <Mail className="h-4 w-4" /> Send transcript
      </button>
      <div className="flex items-center justify-between px-3 py-2.5 text-sm text-gray-900">
        <span className="flex items-center gap-3"><Volume2 className="h-4 w-4" /> Sounds</span>
        <button
          type="button"
          role="switch"
          aria-checked={soundOn}
          aria-label="Sounds"
          onClick={toggleSound}
          className={`w-11 h-6 rounded-full transition-colors relative ${soundOn ? 'bg-green-600' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all ${soundOn ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>
    </div>
  );

  const agentPopover = (position) => popover === 'agent' && (
    <div data-circumly-popover className={`absolute ${position} top-12 z-30 w-72 bg-white rounded-3xl shadow-xl border border-gray-100 p-5 text-center`}>
      {rating?.stage === 'comment' ? (
        <>
          <div className={`w-14 h-14 mx-auto rounded-full text-white flex items-center justify-center ${rating.value === 'good' ? 'bg-green-600' : 'bg-red-500'}`}>
            {rating.value === 'good' ? <ThumbsUp className="h-6 w-6" /> : <ThumbsDown className="h-6 w-6" />}
          </div>
          <p className="text-sm text-gray-700 mt-3 mb-3">Thank you for the rating! You can also leave a comment:</p>
          <div className="relative">
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={500}
              rows={3}
              aria-label="Comment"
              className="w-full resize-none rounded-2xl border border-gray-300 p-3 pr-12 text-sm outline-hidden focus:border-gray-900"
            />
            <button
              type="button"
              onClick={submitComment}
              disabled={busy || !comment.trim()}
              aria-label="Send comment"
              className="absolute right-2 bottom-2 w-8 h-8 rounded-full bg-primary text-white disabled:bg-gray-200 disabled:text-gray-500 flex items-center justify-center"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <div className="flex justify-between mt-3 text-xs">
            <button type="button" onClick={() => setRating((r) => ({ ...r, stage: 'pick' }))} className="text-gray-500 hover:text-gray-900 hover:underline">
              Change rating
            </button>
            <button type="button" onClick={() => { setRating((r) => ({ ...r, stage: 'done' })); setComment(''); setPopover(null); }} className="text-gray-500 hover:text-gray-900 hover:underline">
              Skip
            </button>
          </div>
        </>
      ) : (
        <>
          <Avatar size={56} online className="mx-auto" />
          <div className="font-semibold text-gray-900 mt-2">Circumly</div>
          <div className="text-sm text-gray-500">AI assistant</div>
          <div className="flex justify-center gap-6 mt-4">
            <button type="button" onClick={() => rate('good')} disabled={busy} aria-label="Good answers" aria-pressed={rating?.value === 'good'} className="p-2 rounded-full text-gray-900 hover:bg-gray-100 disabled:opacity-50">
              <ThumbsUp className={`h-6 w-6 ${rating?.value === 'good' ? 'fill-current' : ''}`} />
            </button>
            <button type="button" onClick={() => rate('bad')} disabled={busy} aria-label="Poor answers" aria-pressed={rating?.value === 'bad'} className="p-2 rounded-full text-gray-900 hover:bg-gray-100 disabled:opacity-50">
              <ThumbsDown className={`h-6 w-6 ${rating?.value === 'bad' ? 'fill-current' : ''}`} />
            </button>
          </div>
          {rating?.stage === 'done' && <p className="text-sm text-gray-600 mt-3">Thanks for your feedback!</p>}
        </>
      )}
    </div>
  );

  const renderMessage = (m, i) => {
    if (m.from === 'system') {
      return <p key={m.id} className="text-center text-sm text-gray-500 px-4">{m.text}</p>;
    }

    if (m.from === 'user') {
      const read = i === lastUserIndex && messages.slice(i + 1).some((x) => x.from === 'bot');
      return (
        <div key={m.id} className="flex flex-col items-end gap-1">
          <div className={`${expanded ? 'max-w-[70%]' : 'max-w-[88%]'} px-4 py-3 rounded-2xl rounded-br-md bg-primary text-white text-[15px] leading-relaxed whitespace-pre-wrap`}>
            {m.text}
          </div>
          {read && <span className="text-xs text-gray-500 pr-1">Read</span>}
        </div>
      );
    }

    const chips = (
      <div className="flex flex-wrap gap-2 pt-2">
        {quickReplies.map((q) => (
          <button key={q.label} type="button" onClick={() => sendText(q.label)} className={chipClass(q)}>{q.label}</button>
        ))}
      </div>
    );
    const withChips = expanded && i === lastIndex && quickReplies.length > 0;
    const feedbackChips = (
      <>
        {m.saved?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {m.saved.map((f) => (
              <span key={f} className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-700 rounded-full px-2 py-0.5">
                <Check className="h-3 w-3" />{FIELD_LABELS[f] || f} saved
              </span>
            ))}
          </div>
        )}
        {m.rejected?.length > 0 && (
          <div className="flex flex-col gap-1 mt-1.5">
            {m.rejected.map((r) => (
              <span key={r.field} className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 rounded-lg px-2 py-1">
                <AlertCircle className="h-3 w-3 shrink-0" />{FIELD_LABELS[r.field] || r.field}: {r.message}
              </span>
            ))}
          </div>
        )}
      </>
    );
    const timestamp = (
      <span className={`pointer-events-none absolute -top-5 ${expanded ? 'left-11' : 'left-0'} z-10 whitespace-nowrap rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] text-gray-600 shadow-xs opacity-0 transition-opacity group-hover:opacity-100`}>
        Circumly {formatTime(m.at)}
      </span>
    );

    if (m.error) {
      return (
        <div key={m.id} ref={i === lastIndex ? lastMsgRef : undefined} className="group relative flex">
          {timestamp}
          <div className="max-w-[88%] px-4 py-3 rounded-2xl rounded-bl-md bg-red-50 text-red-700 text-[15px] leading-relaxed">{m.text}</div>
        </div>
      );
    }

    if (!expanded) {
      return (
        <div key={m.id} ref={i === lastIndex ? lastMsgRef : undefined} className="group relative flex flex-col items-start">
          {timestamp}
          <div className="max-w-[88%] px-4 py-3 rounded-2xl rounded-bl-md bg-gray-100 text-gray-900 text-[15px] leading-relaxed whitespace-pre-wrap">{m.text}</div>
          {feedbackChips}
        </div>
      );
    }

    return (
      <div key={m.id} ref={i === lastIndex ? lastMsgRef : undefined} className="group relative flex items-start gap-3">
        {timestamp}
        <Avatar size={32} className="mt-1.5" />
        <div className="min-w-0 max-w-[80%]">
          {withChips ? (
            <div className="rounded-3xl bg-white p-2 shadow-xs">
              <div className="rounded-2xl bg-gray-100 px-4 py-3 text-[15px] leading-relaxed text-gray-900 whitespace-pre-wrap">{m.text}</div>
              <div className="px-1 pb-1">{chips}</div>
            </div>
          ) : (
            <p className="py-1.5 text-[15px] leading-7 text-gray-900 whitespace-pre-wrap">{m.text}</p>
          )}
          {feedbackChips}
        </div>
      </div>
    );
  };

  const topBar = expanded && (
    <div className="relative flex items-center justify-between gap-2 px-3 pt-3 pb-2 pl-9 shrink-0">
      {expandButton}
      <div className="absolute left-1/2 -translate-x-1/2 max-w-[55%]">{agentPill}</div>
      <div className="flex items-center gap-2">{menuButton}{closeButton}</div>
      {menuPopover}
      {agentPopover('left-1/2 -translate-x-1/2')}
    </div>
  );

  return (
    <div className="fixed z-60 right-4 bottom-[80px] md:right-6 md:bottom-6 flex flex-col items-end gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
      {!expanded && (
        <div className="relative flex items-center justify-between gap-2" style={{ width }}>
          {agentPill}
          <div className="flex items-center gap-2 shrink-0">{expandButton}{menuButton}{closeButton}</div>
          {menuPopover}
          {agentPopover('left-0')}
        </div>
      )}

      <div
        role="dialog"
        aria-label="Circumly assistant"
        style={{ width, height }}
        className={`relative flex flex-col rounded-3xl border border-gray-200 shadow-2xl overflow-hidden ${expanded ? 'bg-[#f7f7f7]' : 'bg-white'}`}
      >
        {isDesktop && (
          <div
            role="button"
            tabIndex={0}
            aria-label="Resize chat window. Drag, or use the arrow keys."
            onPointerDown={startResize}
            onKeyDown={resizeWithKeys}
            className="absolute top-0 left-0 z-20 w-6 h-6 cursor-nwse-resize rounded-br-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-primary flex items-center justify-center touch-none"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M1 9 L9 1 M1 5 L5 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
            </svg>
          </div>
        )}

        {topBar}

        {!complete && missing !== null && (
          <div className="h-1 bg-primary-tint shrink-0" aria-hidden="true">
            <div className="h-1 bg-primary transition-all" style={{ width: `${(done / TOTAL_STEPS) * 100}%` }} />
          </div>
        )}

        <div className={`flex-1 overflow-y-auto px-4 pb-3 space-y-4 ${expanded ? 'pt-3' : 'pt-6'}`} aria-live="polite">
          {messages.map(renderMessage)}
          {loading && (
            expanded ? (
              <div className="flex items-center gap-3">
                <Avatar size={32} />
                <span className="text-[15px] text-gray-500">Circumly is typing…</span>
              </div>
            ) : (
              <div className="flex justify-start">
                <div className="bg-gray-100 text-gray-500 px-4 py-3 rounded-2xl rounded-bl-md text-[15px]">Circumly is typing…</div>
              </div>
            )
          )}
          {!expanded && quickReplies.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {quickReplies.map((q) => (
                <button key={q.label} type="button" onClick={() => sendText(q.label)} className={chipClass(q)}>{q.label}</button>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="relative px-3 pb-2 pt-1 shrink-0">
          {!consentDismissed && (
            <div className="mb-2 flex items-start gap-2 rounded-3xl border border-gray-100 bg-white py-3 pl-4 pr-3 text-xs leading-snug text-gray-500 shadow-xs">
              <p className="flex-1">By chatting here, you agree that your messages and profile details are processed by our AI provider to set up your account and answer your questions.</p>
              <button type="button" onClick={dismissConsent} aria-label="Dismiss notice" className="w-7 h-7 shrink-0 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center justify-center">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {complete && (
            <Link to="/account" onClick={() => setOpen(false)} className="block text-center text-xs font-medium text-primary hover:underline mb-2">
              Review or edit your details in Account Settings
            </Link>
          )}

          {popover === 'emoji' && (
            <div role="listbox" aria-label="Emoji" data-circumly-popover className="absolute bottom-full right-3 mb-1 z-30 grid grid-cols-8 gap-1 rounded-3xl border border-gray-100 bg-white p-3 shadow-xl">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  role="option"
                  aria-label={`Insert ${emoji}`}
                  onClick={() => { setInput((v) => `${v}${emoji}`.slice(0, 1000)); setPopover(null); inputRef.current?.focus(); }}
                  className="w-9 h-9 rounded-xl text-xl hover:bg-gray-100"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 rounded-full border border-gray-200 bg-white pl-4 pr-1.5 py-1.5 focus-within:border-gray-900 focus-within:ring-1 focus-within:ring-gray-900">
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={1000}
              disabled={loading}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') sendText(input); }}
              placeholder="Write a message…"
              aria-label="Message Circumly"
              className="flex-1 min-w-0 bg-transparent text-[15px] outline-hidden placeholder:text-gray-400 disabled:opacity-60"
            />
            <button
              type="button"
              data-circumly-popover
              onClick={() => togglePopover('emoji')}
              aria-label="Add emoji"
              aria-expanded={popover === 'emoji'}
              className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full text-gray-700 hover:bg-gray-100"
            >
              <Smile className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => sendText(input)}
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-primary text-white hover:bg-primary-hover disabled:bg-gray-200 disabled:text-gray-500 transition-colors"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-gray-400">AI assistant · powered by Ollama · can make mistakes</p>
        </div>
      </div>
    </div>
  );
}
