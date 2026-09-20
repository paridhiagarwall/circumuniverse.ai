import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Pencil, Trash2, Package } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useLang } from '../contexts/LangContext';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Input from '../components/ui/Input';
import { Button } from '../components/ui/Button';

function Select({ label, value, onChange, options, placeholder, required, disabled }) {
  return (
    <div style={{ marginBottom: '16px' }}>
      {label && (
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: 'var(--text-main)', fontSize: '0.9rem' }}>
          {label} {required && <span style={{ color: 'var(--danger-color)' }}>*</span>}
        </label>
      )}
      <select
        value={value}
        onChange={onChange}
        disabled={disabled}
        style={{
          width: '100%', padding: '12px 16px', borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)', fontSize: '1rem',
          backgroundColor: disabled ? 'var(--border-subtle, #f3f4f6)' : 'var(--surface-color)',
          cursor: disabled ? 'not-allowed' : 'pointer', outline: 'none',
        }}
      >
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

const emptyForm = {
  nameEn: '', nameHi: '', categoryId: '', subcategoryId: '',
  price: '', mrp: '', sku: '', brand: '', image: '',
  detailsEn: '', detailsHi: '', inStock: true,
};

export default function AdminProducts() {
  const { lang } = useLang();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadCategories = useCallback(async () => {
    const data = await apiFetch('/categories');
    setCategories(data);
  }, []);

  const loadProducts = useCallback(async (targetPage) => {
    setLoading(true);
    try {
      const data = await apiFetch(`/products?page=${targetPage}&pageSize=20`);
      setProducts(data.products);
      setPages(data.pages);
      setPage(data.page);
    } catch {
      setError('Failed to load products');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
    loadProducts(1);
  }, [loadCategories, loadProducts]);

  const subcategoriesFor = (categoryId) =>
    categories.find(c => c.id === categoryId)?.subcategories || [];

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (product) => {
    setEditingId(product.id);
    setForm({
      nameEn: product.nameEn, nameHi: product.nameHi,
      categoryId: product.categoryId, subcategoryId: product.subcategoryId,
      price: product.price, mrp: product.mrp ?? '', sku: product.sku ?? '',
      brand: product.brand ?? '', image: product.image ?? '',
      detailsEn: product.detailsEn ?? '', detailsHi: product.detailsHi ?? '',
      inStock: product.inStock,
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        mrp: form.mrp === '' ? null : Number(form.mrp),
      };
      if (editingId) {
        await apiFetch(`/products/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
      }
      setFormOpen(false);
      await loadProducts(page);
    } catch (err) {
      setFormError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await apiFetch(`/products/${target.id}`, { method: 'DELETE' });
      await loadProducts(page);
    } catch {
      setError('Failed to delete product');
    }
  };

  return (
    <div className="py-6">
      <Button variant="ghost" size="sm" onClick={() => navigate('/admin')} className="mb-4 -ml-2">
        <ArrowLeft className="h-4 w-4 mr-1" /> {lang === 'en' ? 'Back to Admin' : 'एडमिन पर वापस जाएँ'}
      </Button>

      <div className="flex items-center justify-between mb-4">
        <SectionHeader icon={Package} iconBgClass="bg-blue-100" iconColorClass="text-[#0B5ED7]"
          title={lang === 'en' ? 'Products' : 'प्रोडक्ट'} />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" /> {lang === 'en' ? 'New Product' : 'नया प्रोडक्ट'}
        </Button>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {loading ? (
        <p className="text-slate-500 text-sm">{lang === 'en' ? 'Loading...' : 'लोड हो रहा है...'}</p>
      ) : products.length === 0 ? (
        <EmptyState icon={Package} title={lang === 'en' ? 'No products yet' : 'अभी तक कोई प्रोडक्ट नहीं'} />
      ) : (
        <div className="space-y-2">
          {products.map(product => (
            <Card key={product.id} variant="subtle" className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{lang === 'en' ? product.nameEn : product.nameHi}</p>
                <p className="text-sm text-slate-500">
                  ₹{product.price} {!product.inStock && <span className="text-red-600 font-medium ml-2">{lang === 'en' ? 'Out of stock' : 'स्टॉक ख़त्म'}</span>}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="ghost" size="icon" onClick={() => openEdit(product)} aria-label="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50"
                  onClick={() => setDeleteTarget(product)} aria-label="Delete">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => loadProducts(page - 1)}>
            {lang === 'en' ? 'Previous' : 'पिछला'}
          </Button>
          <span className="text-sm text-slate-500">{page} / {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => loadProducts(page + 1)}>
            {lang === 'en' ? 'Next' : 'अगला'}
          </Button>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setFormOpen(false)} aria-hidden="true" />
          <Card variant="elevated" className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingId ? (lang === 'en' ? 'Edit Product' : 'प्रोडक्ट एडिट करें') : (lang === 'en' ? 'New Product' : 'नया प्रोडक्ट')}
            </h2>
            <form onSubmit={handleSave}>
              <Input label={lang === 'en' ? 'Name (English)' : 'नाम (अंग्रेज़ी)'} required
                value={form.nameEn} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} />
              <Input label={lang === 'en' ? 'Name (Hindi)' : 'नाम (हिन्दी)'} required
                value={form.nameHi} onChange={e => setForm(f => ({ ...f, nameHi: e.target.value }))} />
              <Select label={lang === 'en' ? 'Category' : 'कैटेगरी'} required
                value={form.categoryId} placeholder={lang === 'en' ? 'Select category' : 'कैटेगरी चुनें'}
                options={categories.map(c => ({ value: c.id, label: c.nameEn }))}
                onChange={e => setForm(f => ({ ...f, categoryId: e.target.value, subcategoryId: '' }))} />
              <Select label={lang === 'en' ? 'Subcategory' : 'सब-कैटेगरी'} required
                value={form.subcategoryId} placeholder={lang === 'en' ? 'Select subcategory' : 'सब-कैटेगरी चुनें'}
                disabled={!form.categoryId}
                options={subcategoriesFor(form.categoryId).map(s => ({ value: s.id, label: s.nameEn }))}
                onChange={e => setForm(f => ({ ...f, subcategoryId: e.target.value }))} />
              <Input label={lang === 'en' ? 'Price' : 'कीमत'} type="number" required
                value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
              <Input label={lang === 'en' ? 'MRP' : 'एमआरपी'} type="number"
                value={form.mrp} onChange={e => setForm(f => ({ ...f, mrp: e.target.value }))} />
              <Input label="SKU" value={form.sku} onChange={e => setForm(f => ({ ...f, sku: e.target.value }))} />
              <Input label={lang === 'en' ? 'Brand' : 'ब्रांड'} value={form.brand}
                onChange={e => setForm(f => ({ ...f, brand: e.target.value }))} />
              <Input label={lang === 'en' ? 'Image URL' : 'छवि URL'} value={form.image}
                onChange={e => setForm(f => ({ ...f, image: e.target.value }))} />
              <Input label={lang === 'en' ? 'Details (English)' : 'डिटेल्स (अंग्रेज़ी)'} multiline
                value={form.detailsEn} onChange={e => setForm(f => ({ ...f, detailsEn: e.target.value }))} />
              <Input label={lang === 'en' ? 'Details (Hindi)' : 'डिटेल्स (हिन्दी)'} multiline
                value={form.detailsHi} onChange={e => setForm(f => ({ ...f, detailsHi: e.target.value }))} />
              <label className="flex items-center gap-2 mb-4 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={form.inStock}
                  onChange={e => setForm(f => ({ ...f, inStock: e.target.checked }))} />
                {lang === 'en' ? 'In stock' : 'स्टॉक में'}
              </label>

              {formError && <p className="text-sm text-red-600 mb-3">{formError}</p>}

              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  {lang === 'en' ? 'Cancel' : 'कैंसिल करें'}
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (lang === 'en' ? 'Saving...' : 'सेव हो रहा है...') : (lang === 'en' ? 'Save' : 'सेव करें')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title={lang === 'en' ? 'Delete product?' : 'प्रोडक्ट हटाएं?'}
        message={lang === 'en'
          ? `Delete "${deleteTarget?.nameEn}"? This cannot be undone.`
          : `"${deleteTarget?.nameHi}" हटाएं? इसे अनडू नहीं किया जा सकता।`}
        confirmLabel={lang === 'en' ? 'Delete' : 'हटाएं'}
        cancelLabel={lang === 'en' ? 'Cancel' : 'कैंसिल करें'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
