import { useState, useEffect, useCallback } from 'react';
import { MessageSquare } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from './ui/Card';
import { Button } from './ui/Button';
import { useLang } from '../lib/i18n';

// Issue #116: a question thread tied to one order (Help was a static page).
export default function OrderSupportThread({ orderId }) {
  const { t } = useLang();
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setMessages(await apiFetch(`/orders/${orderId}/messages`));
    } catch {
      setMessages([]);
    }
  }, [orderId]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    setSending(true);
    setError('');
    try {
      await apiFetch(`/orders/${orderId}/messages`, { method: 'POST', body: JSON.stringify({ body }) });
      setBody('');
      await load();
    } catch (err) {
      setError(err.message || 'Could not send your message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="p-5 md:p-6 mb-4">
      <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
        <MessageSquare className="w-5 h-5 text-slate-400" /> {t('Questions about this order')}
      </h3>
      {messages.length === 0 && <p className="text-sm text-slate-500 m-0 mb-4">{t('No messages yet. Ask us anything about this order.')}</p>}
      <div className="flex flex-col gap-3 mb-4">
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.senderRole === 'admin' ? 'bg-primary-tint self-start' : 'bg-slate-100 self-end'}`}>
            <p className="m-0 whitespace-pre-wrap wrap-break-word">{m.body}</p>
            <p className="m-0 mt-1 text-[11px] text-slate-400">{m.senderName} · {formatIST(m.createdAt)}</p>
          </div>
        ))}
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        rows={3}
        aria-label={t('Message')}
        placeholder={t('Write a message')}
        className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
      />
      {error && <p className="text-red-600 text-sm mt-2 m-0">{error}</p>}
      <Button onClick={send} disabled={sending || !body.trim()} className="mt-3">
        {sending ? t('Sending...') : t('Send')}
      </Button>
    </Card>
  );
}
