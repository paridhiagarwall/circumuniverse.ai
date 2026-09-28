import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Compass } from 'lucide-react';

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="bg-slate-100 p-4 rounded-full mb-4">
        <Compass className="w-8 h-8 text-slate-400" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 mb-2">
        {'Page not found'}
      </h1>
      <p className="text-slate-500 text-sm font-medium mb-6 max-w-sm">
        {"The page you're looking for doesn't exist or may have moved."}
      </p>
      <Button className="bg-primary hover:bg-primary-hover text-white rounded-xl px-6 h-11 font-bold" onClick={() => navigate('/')}>
        {'Go to Home'}
      </Button>
    </div>
  );
}
