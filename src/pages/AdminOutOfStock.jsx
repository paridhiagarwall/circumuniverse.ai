import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, PackageX } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';

// Issue #84: every out-of-stock product in one place, oldest first (the
// longest-unavailable are the most urgent restocking decisions).
export default function AdminOutOfStock() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/out-of-stock')
      .then((d) => setProducts(d.products || []))
      .catch((err) => setError(err.message || 'Failed to load.'))
      .finally(() => setLoading(false));
    // Tracked products at or below their alert level (out-of-stock ones are already listed above).
    apiFetch('/admin/low-stock').then((d) => setLowStock((d.products || []).filter((p) => p.quantity > 0))).catch(() => {});
  }, []);

  const markInStock = async (id) => {
    setError('');
    try {
      await apiFetch(`/products/${id}`, { method: 'PUT', body: JSON.stringify({ inStock: true }) });
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err.message || 'Could not update the product.');
    }
  };

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={PackageX} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Out of Stock'} />
      </div>
      {lowStock.length > 0 && (
        <Card variant="panel" className="p-4 mb-6" data-testid="low-stock">
          <p className="font-bold text-sm text-amber-700 mt-0 mb-2">Running low ({lowStock.length})</p>
          {lowStock.map((p) => (
            <p key={p.productId} className="text-sm text-slate-700 m-0 py-1">
              {p.nameEn} <span className="text-slate-400">{p.sku ? `· ${p.sku} ` : ''}</span>
              <strong>{p.quantity} left</strong> <span className="text-slate-400">(alert at {p.lowStockThreshold})</span>
            </p>
          ))}
        </Card>
      )}
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {loading ? (
        <p className="text-slate-500 text-center py-12">Loading...</p>
      ) : products.length === 0 ? (
        <EmptyState icon={PackageX} size="sm" title={'Everything is in stock'} subtitle={'Products marked out of stock appear here.'} />
      ) : (
        <Card variant="panel" className="divide-y divide-slate-100">
          {products.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 m-0">{p.nameEn}</p>
                <p className="text-xs text-slate-500 mt-1 m-0">
                  {[p.category?.nameEn, p.brand, p.sku].filter(Boolean).join(' · ')} · out since {formatIST(p.updatedAt)}
                </p>
              </div>
              <button onClick={() => markInStock(p.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-700 hover:border-primary shrink-0">
                Mark in stock
              </button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
