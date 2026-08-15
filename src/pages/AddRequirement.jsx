import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { Button } from '../components/ui/Button';
import { Upload, CheckCircle2, Image as ImageIcon, FileText } from 'lucide-react';

export default function AddRequirement() {
  const { lang, t } = useLang();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!desc.trim()) return;
    
    addToCart({
      id: 'custom-' + Date.now(),
      type: 'custom',
      name: desc,
      qty: parseInt(qty) || 1,
      price: 0
    });
    
    setSubmitted(true);
    setTimeout(() => {
      navigate('/cart');
    }, 1500);
  };

  if (submitted) {
    return (
      <div className="animate-in fade-in flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-[#F0FDF4] rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 className="w-12 h-12 text-[#16A34A]" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          {lang === 'en' ? 'Added successfully!' : 'सफलतापूर्वक जुड़ गया!'}
        </h2>
        <p className="text-slate-500">
          {lang === 'en' ? 'Redirecting to your requirement list...' : 'आपकी सूची पर ले जा रहे हैं...'}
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
        <div className="bg-white border-2 border-dashed border-slate-300 hover:border-[#0B5ED7] transition-colors rounded-2xl p-8 text-center cursor-pointer group">
          <div className="w-16 h-16 bg-slate-50 group-hover:bg-[#EFF6FF] rounded-full flex items-center justify-center mx-auto mb-4 transition-colors">
            <ImageIcon className="w-8 h-8 text-slate-400 group-hover:text-[#0B5ED7]" />
          </div>
          <h3 className="text-lg font-bold text-slate-700 mb-1">
            {lang === 'en' ? 'Upload Product Photo' : 'उत्पाद की फोटो अपलोड करें'}
          </h3>
          <p className="text-sm text-slate-500">
            {lang === 'en' ? 'Tap to browse or take a picture' : 'तस्वीर लेने या चुनने के लिए टैप करें'}
          </p>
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

        <Button type="submit" className="w-full h-14 text-lg font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md">
          {t('submitRequirement')}
        </Button>
      </form>
    </div>
  );
}
