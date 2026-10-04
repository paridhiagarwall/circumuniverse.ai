import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, uploadRequirementFile } from '../lib/api';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import { CheckCircle2, Image as ImageIcon, FileText, X, AlertCircle, Loader2 } from 'lucide-react';
import { useLang } from '../lib/i18n';

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.heic', '.heif', '.mpo', '.pdf'];
const ACCEPT_ATTR = '.jpg,.jpeg,.png,.heic,.heif,.mpo,.pdf,image/jpeg,image/png,image/heic,image/heif,application/pdf';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const formatFileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function AddRequirement() {
  const { t } = useLang();
  const navigate = useNavigate();

  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef(null);

  // Object URLs are only for the in-form image preview — must be released
  // whenever swapped out or the component unmounts, or they leak.
  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);

  const handleFileSelect = (e) => {
    const selected = e.target.files?.[0];
    e.target.value = ''; // lets picking the same file again re-trigger onChange after a Remove
    if (!selected) return;

    const ext = '.' + (selected.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setFileError('Unsupported file type. Allowed: JPG, JPEG, PNG, HEIC/HEIF, MPO, PDF.');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setFileError('File is too large. Max size is 10 MB.');
      return;
    }

    setFileError('');
    setFile(selected);
    setFilePreview(selected.type.startsWith('image/') ? URL.createObjectURL(selected) : null);
  };

  const removeFile = () => {
    setFile(null);
    setFilePreview(null);
    setFileError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!desc.trim() || submitting) return;

    setSubmitError('');
    setSubmitting(true);
    try {
      let attachmentUrl;
      if (file) {
        const result = await uploadRequirementFile(file);
        attachmentUrl = result.url;
      }

      // A requirement is a request for something not in the catalogue, not a
      // real order — it skips the cart and Checkout entirely (no product to
      // price, ship, or pay for yet). This hits the order API directly with
      // just the one custom item; the backend already treats shippingAddress
      // and paymentMethod as optional for a request like this.
      await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType: 'now',
          items: [{ type: 'custom', nameEn: desc, nameHi: desc, qty: parseInt(qty) || 1, attachmentUrl }],
          idempotencyKey: crypto.randomUUID()
        })
      });

      setSubmitted(true);
      setTimeout(() => {
        // Not /orders: a pure-suggestion order is intentionally filtered out of
        // My Orders for the submitting customer (see MyOrders.jsx) — landing
        // there would show "No Orders Yet" right after a success message.
        // Go straight into Profile > My Submitted Requirements, where it's
        // actually visible, instead of the main settings list. A query param,
        // not router state — state doesn't survive a refresh, and this page
        // should still be showing the right section if the user refreshes
        // right after landing here.
        navigate('/account?section=requirements');
      }, 1500);
    } catch (err) {
      setSubmitError(err.message || ('Something went wrong. Please try again.'));
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="animate-in fade-in flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-[#F0FDF4] rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 className="w-12 h-12 text-[#16A34A]" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          {t('Submitted successfully!')}
        </h2>
        <p className="text-slate-500">
          {t('Taking you to your submitted requirements...')}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in max-w-2xl mx-auto pb-16">
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">
          {t('Submit Your Suggestion')}
        </h1>
        <p className="text-slate-500">
          {t('Tell us what you need')}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Upload Block */}
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            onChange={handleFileSelect}
            className="hidden"
          />

          {!file ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="bg-white border-2 border-dashed border-slate-300 hover:border-primary transition-colors rounded-2xl p-8 text-center cursor-pointer group"
            >
              <div className="w-16 h-16 bg-slate-50 group-hover:bg-primary-tint rounded-full flex items-center justify-center mx-auto mb-4 transition-colors">
                <ImageIcon className="w-8 h-8 text-slate-400 group-hover:text-primary" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 mb-1">
                {t('Upload Product Photo')}
              </h3>
              <p className="text-sm text-slate-500 mb-1">
                {t('Tap to browse or take a picture')}
              </p>
              <p className="text-xs text-slate-400 font-medium">
                {t('JPG, JPEG, PNG, HEIC/HEIF, MPO or PDF — up to 10 MB')}
              </p>
            </div>
          ) : (
            <Card variant="subtle" className="rounded-2xl p-4 flex items-center gap-4">
              {filePreview ? (
                <img src={filePreview} alt="" className="w-16 h-16 rounded-xl object-cover border border-slate-100 shrink-0" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-primary-tint flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7 text-primary" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800 text-sm truncate">{file.name}</p>
                <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
              </div>
              <button
                type="button"
                onClick={removeFile}
                aria-label={t('Remove file')}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </Card>
          )}

          {fileError && (
            <p className="flex items-center gap-1.5 text-sm text-red-600 font-medium px-1">
              <AlertCircle className="w-4 h-4 shrink-0" /> {fileError}
            </p>
          )}
        </div>

        {/* Input Details */}
        <Card className="p-5 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
            <FileText className="w-5 h-5 text-slate-400" />
            <h3 className="font-bold text-slate-800 text-lg">
              {t('Requirement Details')}
            </h3>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-700">
              {t('Product Description / Name')}
            </label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={t('E.g., 200 bags of Ambuja Cement')}
              required
              rows={3}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none text-slate-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-700">
              {t('Estimated Quantity')}
            </label>
            <input
              type="number"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
              min="1"
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-slate-900"
            />
          </div>
        </Card>

        {submitError && (
          <p className="flex items-center gap-1.5 text-sm text-red-600 font-medium px-1">
            <AlertCircle className="w-4 h-4 shrink-0" /> {submitError}
          </p>
        )}

        <Button type="submit" disabled={submitting} className="w-full h-14 text-lg font-bold bg-cta hover:bg-cta-hover text-cta-foreground rounded-xl shadow-md disabled:opacity-70">
          {submitting
            ? <span className="flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> {t('Submitting...')}</span>
            : t('Submit Your Suggestion')}
        </Button>
      </form>
    </div>
  );
}
