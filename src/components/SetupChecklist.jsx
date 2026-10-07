import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Circle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import Card from './ui/Card';

// First steps for a new workspace. Worked out by the server from real data;
// hidden once everything is done, and when it cannot load.
export default function SetupChecklist() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch('/workspaces/current/checklist').then(setData).catch(() => setData(null));
  }, []);

  if (!data || data.completed === data.total) return null;

  return (
    <Card variant="panel" className="p-5 mb-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-slate-900 m-0">Get started</h3>
        <span className="text-xs font-semibold text-slate-500">{data.completed} of {data.total} done</span>
      </div>
      <ul className="list-none p-0 m-0 flex flex-col gap-1">
        {data.steps.map((step) => (
          <li key={step.key}>
            <button
              type="button"
              onClick={() => navigate(step.path)}
              className="w-full flex items-center gap-3 text-left text-sm py-1.5 bg-transparent border-0 cursor-pointer"
            >
              {step.done
                ? <Check className="h-4 w-4 text-green-600 shrink-0" aria-label="Done" />
                : <Circle className="h-4 w-4 text-slate-300 shrink-0" aria-label="To do" />}
              <span className={step.done ? 'text-slate-400 line-through' : 'text-slate-800 font-semibold'}>{step.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
