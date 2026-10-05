import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../lib/i18n';

export default function ProtectedRoute({ children }) {
  const { t } = useLang();
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-500 text-sm font-medium">{t('Loading...')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // A verified business account that has not set up its workspace yet.
  if (user.isVerified && !user.workspace && location.pathname !== '/workspace/new') {
    return <Navigate to="/workspace/new" replace />;
  }

  return children;
}
