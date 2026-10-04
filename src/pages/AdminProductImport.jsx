import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileUp } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getISTDateString } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import { Button } from '../components/ui/Button';

// Issue #86: bulk product import (CSV/Excel). Every file is validated by the
// server first (dry run); nothing is written until the admin confirms.
const COLUMNS = ['nameEn', 'nameHi', 'categoryName', 'subcategoryName', 'price', 'mrp', 'sku', 'brand', 'detailsEn', 'detailsHi', 'inStock'];
const ALIASES = { name: 'nameEn', category: 'categoryName', subcategory: 'subcategoryName', details: 'detailsEn', instock: 'inStock' };

const normalizeKey = (key) => {
  const k = String(key).trim();
  const lower = k.toLowerCase();
  return COLUMNS.find((c) => c.toLowerCase() === lower) || ALIASES[lower] || null;
};

export default function AdminProductImport() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setCheck(null); setDone(null); setBusy(true);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const parsed = raw.map((r) => Object.fromEntries(
        Object.entries(r).map(([k, v]) => [normalizeKey(k), v]).filter(([k]) => k)
      ));
      if (parsed.length === 0) throw new Error('The file has no rows.');
      setRows(parsed);
      setFileName(file.name);
      setCheck(await apiFetch('/products/bulk', { method: 'POST', body: JSON.stringify({ rows: parsed, dryRun: true }) }));
    } catch (err) {
      setError(err.message || 'Could not read that file.');
      setRows([]);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true); setError('');
    try {
      setDone(await apiFetch('/products/bulk', { method: 'POST', body: JSON.stringify({ rows }) }));
      setCheck(null); setRows([]);
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet([COLUMNS, ['Brake Pad', 'ब्रेक पैड', 'Brakes', 'Pads', 500, 600, 'BP-1', 'Acme', 'Front brake pad', '', 'yes']]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    XLSX.writeFile(wb, `product-import-template-${getISTDateString()}.xlsx`);
  };

  const invalid = check?.results.filter((r) => !r.ok) || [];

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={FileUp} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Import Products'} />
      </div>

      <Card variant="panel" className="p-5 mb-4">
        <p className="text-sm text-slate-600 mt-0 mb-3">
          Upload a CSV or Excel file (max 500 rows). Category and subcategory must already exist and are matched by English name.
          The nameHi column must be the English name written in Hindi letters, not translated (Brake Pad becomes ब्रेक पैड).
          Nothing is saved until you confirm.
        </p>
        <div className="flex items-center gap-4 flex-wrap">
          <input type="file" accept=".csv,.xlsx,.xls" aria-label="Product file" onChange={onFile} disabled={busy} className="text-sm" />
          <button onClick={downloadTemplate} className="text-xs font-bold text-primary">Download template</button>
        </div>
        {busy && <p className="text-xs text-slate-500 mt-3 m-0">Working...</p>}
        {error && <p className="text-red-600 text-sm mt-3 m-0">{error}</p>}
      </Card>

      {check && (
        <Card variant="panel" className="p-5">
          <p className="text-sm font-semibold text-slate-800 mt-0 mb-3">
            {fileName}: {check.valid} ready to import, {check.invalid} with problems
          </p>
          {invalid.length > 0 && (
            <ul className="text-xs text-red-700 mb-4 pl-4 max-h-48 overflow-auto">
              {invalid.map((r) => <li key={r.row}>Row {r.row}: {r.errors.join('; ')}</li>)}
            </ul>
          )}
          <Button onClick={confirm} disabled={busy || check.valid === 0}>
            Import {check.valid} product{check.valid === 1 ? '' : 's'}{check.invalid > 0 ? ' (skip the rest)' : ''}
          </Button>
        </Card>
      )}

      {done && (
        <Card variant="panel" className="p-5">
          <p className="text-sm font-semibold text-slate-800 m-0">Imported {done.imported} product{done.imported === 1 ? '' : 's'}{done.invalid > 0 ? `; skipped ${done.invalid}` : ''}.</p>
        </Card>
      )}
    </div>
  );
}
