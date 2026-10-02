import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';

export default function AdminSupport() {
  const navigate = useNavigate();
  const [threads, setThreads] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/support/unanswered').then((d) => setThreads(d.threads)).catch((err) => setError(err.message || 'Failed to load.'));
  }, []);

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={MessageSquare} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Support'} />
      </div>
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {threads === null && !error ? (
        <p className="text-slate-500 text-center py-12">Loading...</p>
      ) : threads && threads.length === 0 ? (
        <EmptyState icon={MessageSquare} size="sm" title={'All caught up'} subtitle={'Orders where the customer is waiting for a reply appear here.'} />
      ) : threads && (
        <Card variant="panel" className="divide-y divide-slate-100">
          {threads.map((t) => (
            <button key={t.orderId} onClick={() => navigate(`/order/${t.orderId}`)} className="w-full text-left p-4 hover:bg-slate-50">
              <p className="font-bold text-sm text-slate-900 m-0">{t.customer || 'Customer'} · {t.orderId}</p>
              <p className="text-xs text-slate-500 mt-1 m-0">&ldquo;{t.lastMessage}&rdquo; · waiting since {formatIST(t.waitingSince)}</p>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
