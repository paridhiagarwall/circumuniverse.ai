import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Pencil, Trash2, Package } from 'lucide-react';
import { apiFetch, uploadProductImage } from '../lib/api';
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
  nameEn: '', nameHi: '', categoryId: '', subcategoryId: '', type: 'product',
  price: '', mrp: '', sku: '', brand: '', image: '', hsnCode: '', stockQty: '', stockThreshold: '', priceBreaks: '',
  detailsEn: '', detailsHi: '', inStock: true,
};

export default function AdminProducts() {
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
  // productId -> HSN code, kept in its own table (see backend ProductTax).
  const [hsnMap, setHsnMap] = useState({});
  // productId -> { quantity, lowStockThreshold } for tracked products (blank = untracked).
  const [stockMap, setStockMap] = useState({});
  // productId -> [{ minQty, unitPrice }] quantity price breaks (one "qty, price" per line in the form).
  const [tierMap, setTierMap] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    setUploadingImage(true);
    try {
      const { url } = await uploadProductImage(file);
      setForm(f => ({ ...f, image: url }));
    } catch (err) {
      setImageError(err.message || 'Upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };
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
    apiFetch('/admin/hsn').then(setHsnMap).catch(() => {});
    apiFetch('/admin/stock').then(setStockMap).catch(() => {});
    apiFetch('/admin/price-tiers').then(setTierMap).catch(() => {});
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
      categoryId: product.categoryId, subcategoryId: product.subcategoryId, type: product.type || 'product',
      price: product.price, mrp: product.mrp ?? '', sku: product.sku ?? '',
      brand: product.brand ?? '', image: product.image ?? '',
      detailsEn: product.detailsEn ?? '', detailsHi: product.detailsHi ?? '',
      inStock: product.inStock, hsnCode: hsnMap[product.id] ?? '',
      stockQty: stockMap[product.id]?.quantity ?? '', stockThreshold: stockMap[product.id]?.lowStockThreshold ?? '',
      priceBreaks: (tierMap[product.id] || []).map(t => `${t.minQty}, ${t.unitPrice}`).join('\n'),
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const { hsnCode, stockQty, stockThreshold, priceBreaks, ...productFields } = form;
      const payload = {
        ...productFields,
        price: Number(form.price),
        mrp: form.mrp === '' ? null : Number(form.mrp),
      };
      let savedId = editingId;
      if (editingId) {
        await apiFetch(`/products/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        const created = await apiFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
        savedId = created.id;
      }
      const breaks = priceBreaks.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [q, p] = l.split(/[,\s]+/);
        return { minQty: Number(q), unitPrice: Number(p) };
      });
      const currentBreaks = JSON.stringify(tierMap[savedId] || []);
      if (JSON.stringify(breaks) !== currentBreaks) {
        await apiFetch(`/admin/price-tiers/${savedId}`, { method: 'PUT', body: JSON.stringify({ tiers: breaks }) });
        setTierMap(m => {
          const next = { ...m };
          if (breaks.length) next[savedId] = [...breaks].sort((a, b) => a.minQty - b.minQty); else delete next[savedId];
          return next;
        });
      }
      const qtyText = String(stockQty).trim();
      const thresholdText = String(stockThreshold).trim();
      const current = stockMap[savedId];
      if ((current?.quantity ?? '') !== (qtyText === '' ? '' : Number(qtyText))
        || (current?.lowStockThreshold ?? '') !== (thresholdText === '' ? '' : Number(thresholdText))) {
        const quantity = qtyText === '' ? null : Number(qtyText);
        await apiFetch(`/admin/stock/${savedId}`, {
          method: 'PUT',
          body: JSON.stringify({ quantity, lowStockThreshold: thresholdText === '' ? null : Number(thresholdText) })
        });
        setStockMap(m => {
          const next = { ...m };
          if (quantity === null) delete next[savedId];
          else next[savedId] = { quantity, lowStockThreshold: thresholdText === '' ? null : Number(thresholdText) };
          return next;
        });
      }
      const wanted = hsnCode.trim();
      if ((hsnMap[savedId] || '') !== wanted) {
        await apiFetch(`/admin/hsn/${savedId}`, { method: 'PUT', body: JSON.stringify({ hsnCode: wanted }) });
        setHsnMap(m => {
          const next = { ...m };
          if (wanted) next[savedId] = wanted; else delete next[savedId];
          return next;
        });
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
        <ArrowLeft className="h-4 w-4 mr-1" /> {'Back to Admin'}
      </Button>

      <div className="flex items-center justify-between mb-4">
        <SectionHeader icon={Package} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary"
          title={'Products'} />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" /> {'New Product'}
        </Button>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {loading ? (
        <p className="text-slate-500 text-sm">{'Loading...'}</p>
      ) : products.length === 0 ? (
        <EmptyState icon={Package} title={'No products yet'} />
      ) : (
        <div className="space-y-2">
          {products.map(product => (
            <Card key={product.id} variant="subtle" className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  {product.nameEn}
                  {product.type === 'service' && <span className="ml-2 text-xs font-medium text-primary bg-primary/10 rounded px-1.5 py-0.5">{'Service'}</span>}
                </p>
                <p className="text-sm text-slate-500">
                  ₹{product.price} {!product.inStock && (
                    <span className="text-red-600 font-medium ml-2">
                      {product.type === 'service' ? 'Not currently offered' : 'Out of stock'}
                    </span>
                  )}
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
            {'Previous'}
          </Button>
          <span className="text-sm text-slate-500">{page} / {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => loadProducts(page + 1)}>
            {'Next'}
          </Button>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setFormOpen(false)} aria-hidden="true" />
          <Card variant="elevated" className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingId ? ('Edit Product') : ('New Product')}
            </h2>
            <form onSubmit={handleSave}>
              <Input label={'Name (English)'} required
                value={form.nameEn} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} />
              <Input label={'Name (Hindi)'} required note={'(write the English name in Hindi letters, do not translate: Brake Pad → ब्रेक पैड)'}
                value={form.nameHi} onChange={e => setForm(f => ({ ...f, nameHi: e.target.value }))} />
              <Select label={'Listing type'} required
                value={form.type} placeholder={'Select type'}
                options={[{ value: 'product', label: 'Physical product' }, { value: 'service', label: 'Service' }]}
                onChange={e => setForm(f => ({
                  ...f, type: e.target.value,
                  ...(e.target.value === 'service' ? { stockQty: '', stockThreshold: '' } : {}),
                }))} />
              <Select label={'Category'} required
                value={form.categoryId} placeholder={'Select category'}
                options={categories.map(c => ({ value: c.id, label: c.nameEn }))}
                onChange={e => setForm(f => ({ ...f, categoryId: e.target.value, subcategoryId: '' }))} />
              <Select label={'Subcategory'} required
                value={form.subcategoryId} placeholder={'Select subcategory'}
                disabled={!form.categoryId}
                options={subcategoriesFor(form.categoryId).map(s => ({ value: s.id, label: s.nameEn }))}
                onChange={e => setForm(f => ({ ...f, subcategoryId: e.target.value }))} />
              <Input label={'Price'} type="number" required
                value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
              <Input label={'MRP'} type="number"
                value={form.mrp} onChange={e => setForm(f => ({ ...f, mrp: e.target.value }))} />
              <Input label="SKU" value={form.sku} onChange={e => setForm(f => ({ ...f, sku: e.target.value }))} />
              <Input label="Price breaks" multiline value={form.priceBreaks} note="(one per line: quantity, price each; e.g. 10, 450)"
                onChange={e => setForm(f => ({ ...f, priceBreaks: e.target.value }))} />
              {form.type !== 'service' && (
                <>
                  <Input label="Stock quantity" type="number" value={form.stockQty} note="(blank = not tracked; the product is hidden at 0)"
                    onChange={e => setForm(f => ({ ...f, stockQty: e.target.value }))} />
                  <Input label="Low-stock alert at" type="number" value={form.stockThreshold} note="(optional)"
                    onChange={e => setForm(f => ({ ...f, stockThreshold: e.target.value }))} />
                </>
              )}
              <Input label="HSN code" value={form.hsnCode} note="(4, 6 or 8 digits; printed on invoices)"
                onChange={e => setForm(f => ({ ...f, hsnCode: e.target.value }))} />
              <Input label={'Brand'} value={form.brand}
                onChange={e => setForm(f => ({ ...f, brand: e.target.value }))} />
              <Input label={'Image URL'} value={form.image}
                onChange={e => setForm(f => ({ ...f, image: e.target.value }))} />
              <div className="mb-4 -mt-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Or upload a photo (JPG or PNG, max 10 MB)</label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  aria-label="Upload product photo"
                  disabled={uploadingImage}
                  onChange={handleImageUpload}
                  className="text-xs"
                />
                {uploadingImage && <p className="text-xs text-slate-500 mt-1 m-0">Uploading...</p>}
                {imageError && <p className="text-xs text-red-600 mt-1 m-0">{imageError}</p>}
                {form.image && <img src={form.image} alt="Product preview" className="mt-2 h-20 w-20 object-cover rounded-lg border border-slate-200" />}
              </div>
              <Input label={'Details (English)'} multiline
                value={form.detailsEn} onChange={e => setForm(f => ({ ...f, detailsEn: e.target.value }))} />
              <Input label={'Details (Hindi)'} multiline
                value={form.detailsHi} onChange={e => setForm(f => ({ ...f, detailsHi: e.target.value }))} />
              <label className="flex items-center gap-2 mb-4 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={form.inStock}
                  onChange={e => setForm(f => ({ ...f, inStock: e.target.checked }))} />
                {form.type === 'service' ? 'Currently offered' : 'In stock'}
              </label>

              {formError && <p className="text-sm text-red-600 mb-3">{formError}</p>}

              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  {'Cancel'}
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? ('Saving...') : ('Save')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title={'Delete product?'}
        message={`Delete "${deleteTarget?.nameEn}"? This cannot be undone.`}
        confirmLabel={'Delete'}
        cancelLabel={'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
