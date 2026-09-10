import { ArrowRight } from 'lucide-react';
import { Button } from './Button';

// Shared "Title [+ optional icon]" / "action →" row — the same header shape
// (title, optional icon-in-circle, optional trailing action link) was
// independently hand-rolled per page (Home x2, PopularProducts, and
// Analytics' own now-removed local copy) with slightly different spacing
// each time. One component, one look, wherever a section needs this.
export default function SectionHeader({
  lang, titleEn, titleHi, title,
  icon: Icon, iconFill = false, iconBgClass = 'bg-amber-100', iconColorClass = 'text-amber-600',
  action, onAction
}) {
  const resolvedTitle = title ?? (lang === 'en' ? titleEn : titleHi);
  return (
    <div className="flex justify-between items-center mb-4">
      <div className="flex items-center gap-2">
        {Icon && (
          <div className={`w-8 h-8 rounded-full ${iconBgClass} flex items-center justify-center ${iconColorClass}`}>
            <Icon size={16} strokeWidth={2.5} fill={iconFill ? 'currentColor' : 'none'} />
          </div>
        )}
        <h2 className="text-lg md:text-xl font-bold text-slate-900">{resolvedTitle}</h2>
      </div>
      {action && (
        <Button variant="link" onClick={onAction} className="font-semibold text-[#0B5ED7] p-0 h-auto">
          {action} <ArrowRight className="h-4 w-4 ml-1" />
        </Button>
      )}
    </div>
  );
}
