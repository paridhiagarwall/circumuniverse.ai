import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { apiFetch } from '../lib/api';
import ProductCard from '../components/ui/ProductCard';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { useLang } from '../lib/i18n';

// Issue #101: save-for-later, separate from the cart.
export default function Wishlist() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/wishlist')
      .then(setItems)
      .catch((err) => setError(err.message || 'Failed to load your wishlist.'))
      .finally(() => setLoading(false));
  }, []);

  const remove = async (productId) => {
    try {
      await apiFetch(`/wishlist/${productId}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.productId !== productId));
    } catch (err) {
      setError(err.message || 'Failed to remove.');
    }
  };

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <SectionHeader icon={Heart} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={t('Wishlist')} />
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {loading ? (
        <p className="text-slate-500 text-center py-12">{t('Loading...')}</p>
      ) : items.length === 0 ? (
        <EmptyState icon={Heart} size="sm" title={t('Nothing saved yet')} subtitle={t('Tap the heart on a product to save it for later.')} />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {items.map((i) => (
            <div key={i.id} className="flex flex-col gap-2">
              <ProductCard product={i.product} onClick={() => navigate(`/product/${i.productId}`)} />
              <Button variant="outline" onClick={() => remove(i.productId)}>{t('Remove')}</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
