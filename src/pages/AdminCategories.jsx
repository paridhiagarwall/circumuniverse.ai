import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Pencil, Trash2, Layers, ChevronDown, ChevronRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useLang } from '../contexts/LangContext';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Input from '../components/ui/Input';
import { Button } from '../components/ui/Button';

const emptyCategoryForm = { nameEn: '', nameHi: '', icon: '' };
const emptySubcategoryForm = { nameEn: '', nameHi: '' };

export default function AdminCategories() {
  const { lang } = useLang();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});

  const [categoryForm, setCategoryForm] = useState(null); // { editingId, values }
  const [subcategoryForm, setSubcategoryForm] = useState(null); // { categoryId, editingId, values }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'category'|'subcategory', id, label }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/categories');
      setCategories(data);
    } catch {
      setError('Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleExpanded = (id) => setExpanded(e => ({ ...e, [id]: !e[id] }));

  const openCategoryCreate = () => {
    setCategoryForm({ editingId: null, values: emptyCategoryForm });
    setFormError('');
  };
  const openCategoryEdit = (category) => {
    setCategoryForm({ editingId: category.id, values: { nameEn: category.nameEn, nameHi: category.nameHi, icon: category.icon || '' } });
    setFormError('');
  };

  const openSubcategoryCreate = (categoryId) => {
    setSubcategoryForm({ categoryId, editingId: null, values: emptySubcategoryForm });
    setFormError('');
  };
  const openSubcategoryEdit = (categoryId, subcategory) => {
    setSubcategoryForm({ categoryId, editingId: subcategory.id, values: { nameEn: subcategory.nameEn, nameHi: subcategory.nameHi } });
    setFormError('');
  };

  const handleCategorySave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const { editingId, values } = categoryForm;
      if (editingId) {
        await apiFetch(`/categories/${editingId}`, { method: 'PUT', body: JSON.stringify(values) });
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(values) });
      }
      setCategoryForm(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSubcategorySave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const { categoryId, editingId, values } = subcategoryForm;
      if (editingId) {
        await apiFetch(`/categories/subcategories/${editingId}`, { method: 'PUT', body: JSON.stringify(values) });
      } else {
        await apiFetch(`/categories/${categoryId}/subcategories`, { method: 'POST', body: JSON.stringify(values) });
      }
      setSubcategoryForm(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    setError('');
    try {
      if (target.type === 'category') {
        await apiFetch(`/categories/${target.id}`, { method: 'DELETE' });
      } else {
        await apiFetch(`/categories/subcategories/${target.id}`, { method: 'DELETE' });
      }
      await load();
    } catch (err) {
      setError(err.message || 'Failed to delete');
    }
  };

  return (
    <div className="py-6">
      <Button variant="ghost" size="sm" onClick={() => navigate('/admin')} className="mb-4 -ml-2">
        <ArrowLeft className="h-4 w-4 mr-1" /> {lang === 'en' ? 'Back to Admin' : 'एडमिन पर वापस जाएँ'}
      </Button>

      <div className="flex items-center justify-between mb-4">
        <SectionHeader icon={Layers} iconBgClass="bg-blue-100" iconColorClass="text-[#0B5ED7]"
          title={lang === 'en' ? 'Categories' : 'कैटेगरी'} />
        <Button onClick={openCategoryCreate}>
          <Plus className="h-4 w-4 mr-1" /> {lang === 'en' ? 'New Category' : 'नई कैटेगरी'}
        </Button>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {loading ? (
        <p className="text-slate-500 text-sm">{lang === 'en' ? 'Loading...' : 'लोड हो रहा है...'}</p>
      ) : categories.length === 0 ? (
        <EmptyState icon={Layers} title={lang === 'en' ? 'No categories yet' : 'अभी तक कोई कैटेगरी नहीं'} />
      ) : (
        <div className="space-y-2">
          {categories.map(category => (
            <Card key={category.id} variant="panel" className="overflow-hidden">
              <div className="p-4 flex items-center justify-between gap-4">
                <button
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  onClick={() => toggleExpanded(category.id)}
                >
                  {expanded[category.id] ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                  <span className="font-semibold text-slate-900 truncate">{lang === 'en' ? category.nameEn : category.nameHi}</span>
                  <span className="text-xs text-slate-400 shrink-0">({(category.subcategories || []).length})</span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => openSubcategoryCreate(category.id)} aria-label="Add subcategory" title={lang === 'en' ? 'Add subcategory' : 'सब-कैटेगरी जोड़ें'}>
                    <Plus className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openCategoryEdit(category)} aria-label="Edit">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50"
                    onClick={() => setDeleteTarget({ type: 'category', id: category.id, label: category.nameEn })} aria-label="Delete">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {expanded[category.id] && (category.subcategories || []).length > 0 && (
                <div className="border-t border-slate-100 divide-y divide-slate-50">
                  {category.subcategories.map(subcategory => (
                    <div key={subcategory.id} className="pl-10 pr-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-sm text-slate-700 truncate">{lang === 'en' ? subcategory.nameEn : subcategory.nameHi}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button variant="ghost" size="icon" onClick={() => openSubcategoryEdit(category.id, subcategory)} aria-label="Edit">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteTarget({ type: 'subcategory', id: subcategory.id, label: subcategory.nameEn })} aria-label="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {categoryForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCategoryForm(null)} aria-hidden="true" />
          <Card variant="elevated" className="relative w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {categoryForm.editingId ? (lang === 'en' ? 'Edit Category' : 'कैटेगरी एडिट करें') : (lang === 'en' ? 'New Category' : 'नई कैटेगरी')}
            </h2>
            <form onSubmit={handleCategorySave}>
              <Input label={lang === 'en' ? 'Name (English)' : 'नाम (अंग्रेज़ी)'} required
                value={categoryForm.values.nameEn}
                onChange={e => setCategoryForm(f => ({ ...f, values: { ...f.values, nameEn: e.target.value } }))} />
              <Input label={lang === 'en' ? 'Name (Hindi)' : 'नाम (हिन्दी)'} required
                value={categoryForm.values.nameHi}
                onChange={e => setCategoryForm(f => ({ ...f, values: { ...f.values, nameHi: e.target.value } }))} />
              <Input label={lang === 'en' ? 'Icon (optional)' : 'आइकन (वैकल्पिक)'}
                value={categoryForm.values.icon}
                onChange={e => setCategoryForm(f => ({ ...f, values: { ...f.values, icon: e.target.value } }))} />

              {formError && <p className="text-sm text-red-600 mb-3">{formError}</p>}

              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={() => setCategoryForm(null)}>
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

      {subcategoryForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSubcategoryForm(null)} aria-hidden="true" />
          <Card variant="elevated" className="relative w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {subcategoryForm.editingId ? (lang === 'en' ? 'Edit Subcategory' : 'उपकैटेगरी एडिट करें') : (lang === 'en' ? 'New Subcategory' : 'नई सब-कैटेगरी')}
            </h2>
            <form onSubmit={handleSubcategorySave}>
              <Input label={lang === 'en' ? 'Name (English)' : 'नाम (अंग्रेज़ी)'} required
                value={subcategoryForm.values.nameEn}
                onChange={e => setSubcategoryForm(f => ({ ...f, values: { ...f.values, nameEn: e.target.value } }))} />
              <Input label={lang === 'en' ? 'Name (Hindi)' : 'नाम (हिन्दी)'} required
                value={subcategoryForm.values.nameHi}
                onChange={e => setSubcategoryForm(f => ({ ...f, values: { ...f.values, nameHi: e.target.value } }))} />

              {formError && <p className="text-sm text-red-600 mb-3">{formError}</p>}

              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={() => setSubcategoryForm(null)}>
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
        title={deleteTarget?.type === 'category'
          ? (lang === 'en' ? 'Delete category?' : 'कैटेगरी हटाएं?')
          : (lang === 'en' ? 'Delete subcategory?' : 'उपकैटेगरी हटाएं?')}
        message={lang === 'en'
          ? `Delete "${deleteTarget?.label}"? This cannot be undone.`
          : `"${deleteTarget?.label}" हटाएं? इसे अनडू नहीं किया जा सकता।`}
        confirmLabel={lang === 'en' ? 'Delete' : 'हटाएं'}
        cancelLabel={lang === 'en' ? 'Cancel' : 'कैंसिल करें'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
