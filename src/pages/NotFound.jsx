import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { Button } from '../components/ui/Button';
import { Compass } from 'lucide-react';

export default function NotFound() {
  const navigate = useNavigate();
  const { lang } = useLang();

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="bg-slate-100 p-4 rounded-full mb-4">
        <Compass className="w-8 h-8 text-slate-400" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 mb-2">
        {lang === 'en' ? 'Page not found' : 'पेज नहीं मिला'}
      </h1>
      <p className="text-slate-500 text-sm font-medium mb-6 max-w-sm">
        {lang === 'en'
          ? "The page you're looking for doesn't exist or may have moved."
          : 'जो पेज आप ढूंढ रहे हैं वह मौजूद नहीं है या हटा दिया गया है।'}
      </p>
      <Button className="bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl px-6 h-11 font-bold" onClick={() => navigate('/')}>
        {lang === 'en' ? 'Go to Home' : 'होम पर जाएं'}
      </Button>
    </div>
  );
}
