import { useNavigate, useLocation } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { Button } from '../components/ui/Button';
import { CheckCircle2, Copy, ArrowRight, PackageOpen } from 'lucide-react';
import { useState } from 'react';

export default function OrderConfirmation() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [copied, setCopied] = useState(false);
  
  const orderId = location.state?.orderId || ('ORD-' + Math.floor(1000 + Math.random() * 9000));

  const handleCopy = () => {
    navigator.clipboard.writeText(orderId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="animate-in fade-in flex flex-col items-center justify-center min-h-[70vh] text-center max-w-md mx-auto px-4 pb-16">
      
      <div className="relative mb-8 mt-8">
        <div className="w-24 h-24 bg-[#F0FDF4] rounded-full flex items-center justify-center shadow-sm border border-[#BBF7D0] z-10 relative">
          <CheckCircle2 className="w-12 h-12 text-[#16A34A]" />
        </div>
        <div className="absolute inset-0 bg-[#F0FDF4] rounded-full animate-ping opacity-20"></div>
      </div>
      
      <h1 className="text-3xl font-black text-slate-900 mb-2 tracking-tight">
        {lang === 'en' ? 'Order Confirmed!' : 'ऑर्डर पक्का हो गया!'}
      </h1>
      
      <p className="text-slate-500 text-base font-medium mb-8">
        {lang === 'en' 
          ? 'Thank you! Your requirements have been submitted.' 
          : 'धन्यवाद! आपकी ज़रूरतें जमा कर दी गई हैं।'}
      </p>

      <div className="bg-white border border-slate-200 rounded-2xl w-full p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] mb-8">
        <div className="flex flex-col items-center justify-center mb-6">
          <p className="text-slate-500 font-semibold text-sm mb-2 uppercase tracking-widest">{t('orderId')}</p>
          <div className="flex items-center justify-center gap-3 bg-slate-50 py-3 px-6 rounded-xl border border-slate-200 w-full">
            <h2 className="text-2xl font-black tracking-widest text-[#083B8A] m-0">{orderId}</h2>
            <button 
              onClick={handleCopy}
              className={`p-2 rounded-lg transition-colors ${copied ? 'bg-[#16A34A] text-white' : 'bg-white text-slate-400 hover:text-[#0B5ED7] border border-slate-200 shadow-sm'}`}
            >
              {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
        
        <div className="pt-5 border-t border-dashed border-slate-200">
          <div className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 px-3 py-1 rounded-full font-bold text-xs mb-3 border border-amber-200">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            {t('paymentPending')}
          </div>
          <p className="text-slate-500 text-sm font-medium m-0 leading-relaxed">
            {lang === 'en' 
              ? 'Our agent will contact you shortly to confirm your order details and processing.' 
              : 'हमारे एजेंट जल्द ही आपसे संपर्क कर ऑर्डर और पेमेंट की पुष्टि करेंगे।'}
          </p>
        </div>
      </div>

      <div className="w-full flex flex-col gap-3">
        <Button className="w-full h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate('/orders')}>
          <PackageOpen className="w-5 h-5 mr-2" /> {lang === 'en' ? 'Track My Order' : 'मेरा ऑर्डर ट्रैक करें'}
        </Button>
        <Button variant="outline" className="w-full h-14 text-base font-bold bg-transparent border-none text-slate-500 hover:text-slate-900 hover:bg-slate-50" onClick={() => navigate('/')}>
          {lang === 'en' ? 'Back to Home' : 'होम पर वापस'} <ArrowRight className="w-5 h-5 ml-2" />
        </Button>
      </div>
    </div>
  );
}
