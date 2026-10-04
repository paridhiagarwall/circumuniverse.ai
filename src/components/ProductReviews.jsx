import { useState, useEffect, useCallback } from 'react';
import { Star } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from './ui/Card';
import { Button } from './ui/Button';
import { useLang } from '../lib/i18n';

// Issue #102: the Product model had no rating/review concept at all.
function Stars({ value, onPick }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Star className={`h-5 w-5 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />;
        return onPick ? (
          <button key={n} type="button" onClick={() => onPick(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={n === value}>{icon}</button>
        ) : <span key={n}>{icon}</span>;
      })}
    </div>
  );
}

export default function ProductReviews({ productId }) {
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await apiFetch(`/products/${productId}/reviews`);
      setData(d);
      setRating(d.myReview?.rating || 0);
      setComment(d.myReview?.comment || '');
    } catch {
      setData(null);
    }
  }, [productId]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/products/${productId}/reviews`, { method: 'PUT', body: JSON.stringify({ rating, comment }) });
      await load();
    } catch (err) {
      setError(err.message || 'Could not save your review.');
    } finally {
      setSaving(false);
    }
  };

  if (!data) return null;

  return (
    <Card className="p-5 mb-8">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-bold text-slate-900 m-0">{t('Ratings & Reviews')}</h3>
        {data.count > 0 && (
          <span className="flex items-center gap-2 text-sm text-slate-600">
            <Stars value={Math.round(data.average)} /> {data.average} ({data.count})
          </span>
        )}
      </div>

      {data.count === 0 && <p className="text-sm text-slate-500 m-0 mb-3">{t('No reviews yet.')}</p>}

      <div className="divide-y divide-slate-100">
        {data.reviews.map((r) => (
          <div key={r.id} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <Stars value={r.rating} />
              <span className="text-xs text-slate-400">{r.author} · {formatIST(r.createdAt)}</span>
            </div>
            {r.comment && <p className="text-sm text-slate-600 mt-2 m-0">{r.comment}</p>}
          </div>
        ))}
      </div>

      {data.canReview && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-sm font-semibold text-slate-700 mb-2">{data.myReview ? t('Update your review') : t('Rate this product')}</p>
          <Stars value={rating} onPick={setRating} />
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder={t('Share your experience (optional)')}
            aria-label={t('Review comment')}
            className="w-full mt-3 text-sm border border-slate-200 rounded-lg px-3 py-2"
          />
          {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
          <Button onClick={save} disabled={saving || rating === 0} className="mt-3">
            {saving ? t('Saving...') : t('Submit review')}
          </Button>
        </div>
      )}
    </Card>
  );
}
