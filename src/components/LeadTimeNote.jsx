import { useState, useEffect } from 'react';
import { Truck } from 'lucide-react';
import { loadPublicSettings } from '../lib/publicSettings';

// Issue #113: dispatch lead time shown before the customer commits. The text is
// owner-supplied (Business Settings); blank means nothing is shown.
export default function LeadTimeNote({ className = '' }) {
  const [text, setText] = useState('');
  useEffect(() => {
    loadPublicSettings().then((s) => setText(s?.leadTime?.text || ''));
  }, []);
  if (!text) return null;
  return (
    <p className={`text-sm text-slate-600 flex items-center gap-1.5 ${className}`} data-testid="lead-time">
      <Truck className="w-4 h-4 text-slate-400 shrink-0" /> {text}
    </p>
  );
}
