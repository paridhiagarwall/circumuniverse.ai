import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch, uploadRequirementFile } from '../lib/api';
import { Button } from '../components/ui/Button';
import { CheckCircle2, Image as ImageIcon, FileText, X, AlertCircle, Loader2 } from 'lucide-react';

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.heic', '.heif', '.mpo', '.pdf'];
const ACCEPT_ATTR = '.jpg,.jpeg,.png,.heic,.heif,.mpo,.pdf,image/jpeg,image/png,image/heic,image/heif,application/pdf';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const formatFileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function AddRequirement() {
  const { lang, t } = useLang();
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
      setFileError(lang === 'en'
        ? 'Unsupported file type. Allowed: JPG, JPEG, PNG, HEIC/HEIF, MPO, PDF.'
        : 'असमर्थित फ़ाइल प्रकार। मान्य प्रकार: JPG, JPEG, PNG, HEIC/HEIF, MPO, PDF।');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setFileError(lang === 'en'
        ? 'File is too large. Max size is 10 MB.'
        : 'फ़ाइल बहुत बड़ी है। अधिकतम आकार 10 MB है।');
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
      setSubmitError(err.message || (lang === 'en' ? 'Something went wrong. Please try again.' : 'कुछ गलत हो गया। कृपया पुनः प्रयास करें।'));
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
          {lang === 'en' ? 'Submitted successfully!' : 'सफलतापूर्वक जमा हो गया!'}
        </h2>
        <p className="text-slate-500">
          {lang === 'en' ? 'Taking you to your submitted requirements...' : 'आपको आपकी सबमिट की गई ज़रूरतों पर ले जा रहे हैं...'}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in max-w-2xl mx-auto pb-16">
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">
          {t('customRequirement')}
        </h1>
        <p className="text-slate-500">
          {t('tellUsWhatYouNeed')}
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
              className="bg-white border-2 border-dashed border-slate-300 hover:border-[#0B5ED7] transition-colors rounded-2xl p-8 text-center cursor-pointer group"
            >
              <div className="w-16 h-16 bg-slate-50 group-hover:bg-[#EFF6FF] rounded-full flex items-center justify-center mx-auto mb-4 transition-colors">
                <ImageIcon className="w-8 h-8 text-slate-400 group-hover:text-[#0B5ED7]" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 mb-1">
                {lang === 'en' ? 'Upload Product Photo' : 'उत्पाद की फोटो अपलोड करें'}
              </h3>
              <p className="text-sm text-slate-500 mb-1">
                {lang === 'en' ? 'Tap to browse or take a picture' : 'तस्वीर लेने या चुनने के लिए टैप करें'}
              </p>
              <p className="text-xs text-slate-400 font-medium">
                {lang === 'en' ? 'JPG, JPEG, PNG, HEIC/HEIF, MPO or PDF — up to 10 MB' : 'JPG, JPEG, PNG, HEIC/HEIF, MPO या PDF — अधिकतम 10 MB'}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-4">
              {filePreview ? (
                <img src={filePreview} alt="" className="w-16 h-16 rounded-xl object-cover border border-slate-100 shrink-0" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7 text-[#0B5ED7]" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800 text-sm truncate">{file.name}</p>
                <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
              </div>
              <button
                type="button"
                onClick={removeFile}
                aria-label={lang === 'en' ? 'Remove file' : 'फ़ाइल हटाएं'}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}

          {fileError && (
            <p className="flex items-center gap-1.5 text-sm text-red-600 font-medium px-1">
              <AlertCircle className="w-4 h-4 shrink-0" /> {fileError}
            </p>
          )}
        </div>

        {/* Input Details */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-2">
            <FileText className="w-5 h-5 text-slate-400" />
            <h3 className="font-bold text-slate-800 text-lg">
              {lang === 'en' ? 'Requirement Details' : 'ज़रूरत का विवरण'}
            </h3>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-700">
              {lang === 'en' ? 'Product Description / Name' : 'उत्पाद का नाम / विवरण'}
            </label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={lang === 'en' ? 'E.g., 200 bags of Ambuja Cement' : 'उदाहरण: 200 बोरी अंबुजा सीमेंट'}
              required
              rows={3}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7] transition-all resize-none text-slate-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-700">
              {lang === 'en' ? 'Estimated Quantity' : 'अनुमानित मात्रा'}
            </label>
            <input
              type="number"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
              min="1"
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7] transition-all text-slate-900"
            />
          </div>
        </div>

        {submitError && (
          <p className="flex items-center gap-1.5 text-sm text-red-600 font-medium px-1">
            <AlertCircle className="w-4 h-4 shrink-0" /> {submitError}
          </p>
        )}

        <Button type="submit" disabled={submitting} className="w-full h-14 text-lg font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md disabled:opacity-70">
          {submitting
            ? <span className="flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> {lang === 'en' ? 'Submitting...' : 'भेजा जा रहा है...'}</span>
            : t('submitRequirement')}
        </Button>
      </form>
    </div>
  );
}
